package dev.mobiart.server

import dev.mobiart.core.Brain
import dev.mobiart.core.Headline
import dev.mobiart.core.Inbound
import dev.mobiart.core.LiveData
import dev.mobiart.core.Location
import dev.mobiart.core.Outbound
import dev.mobiart.core.Scenes
import dev.mobiart.core.SpaceWeather
import dev.mobiart.core.Settings
import dev.mobiart.core.WireJson
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.cio.CIO
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.http.content.staticFiles
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.pingPeriod
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.slf4j.LoggerFactory
import java.io.File
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap
import kotlin.time.Duration
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds

/**
 * Hosts the [Brain]: a WebSocket hub at /ws, the web UIs as static files, a ~15 Hz tick,
 * a live-weather poller and settings persistence. The same class can later run inside the
 * Android brain phone.
 */
class BrainServer(
    private val webRoot: File,
    private val settingsFile: File,
    private val port: Int,
) {
    private val log = LoggerFactory.getLogger("brain")
    private val brainThread = Dispatchers.Default.limitedParallelism(1)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    /** A connected page: its role once it said hello, and its lossless send queue. */
    private class Peer(val outbox: Outbox = Outbox()) {
        @Volatile var role: String? = null
    }
    private val peers = ConcurrentHashMap<DefaultWebSocketServerSession, Peer>()
    private fun roles() = peers.values.mapNotNull { it.role }
    private val weatherNow = Channel<Unit>(Channel.CONFLATED)
    private val brain = Brain(loadSettings())

    fun start(wait: Boolean) {
        scope.launch { tickLoop() }
        scope.launch { weatherLoop() }
        scope.launch { onThisDayLoop() }
        liveLoop("quakes", 5.minutes) { LiveFeeds.quakes().let { q -> { l: LiveData -> l.copy(quakes = q) } } }
        liveLoop("iss", 15.seconds) { LiveFeeds.iss().let { i -> { l: LiveData -> l.copy(iss = i) } } }
        liveLoop("people in space", 6.hours) { LiveFeeds.people().let { p -> { l: LiveData -> l.copy(people = p) } } }
        liveLoop("space weather", 5.minutes) {
            val wind = runCatching { LiveFeeds.solarWind() }.getOrNull()
            val sw = SpaceWeather(
                kp = runCatching { LiveFeeds.kp() }.getOrNull(),
                solarWindKms = wind?.speedKms,
                densityPerCc = wind?.density,
                xrayClass = runCatching { LiveFeeds.xrayClass() }.getOrNull(),
                updatedMs = System.currentTimeMillis(),
            )
            ;{ l: LiveData -> l.copy(space = sw) }
        }
        scope.launch { wikiLoop() }
        scope.launch { newsLoop() }
        embeddedServer(CIO, port = port, host = "0.0.0.0") { module() }.also { server = it }.start(wait)
    }

    private var server: EmbeddedServer<*, *>? = null

    /** Stops the HTTP server and every background loop (used by the Android service). */
    fun stop() {
        server?.stop(500, 1500)
        scope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
    }

    private fun Application.module() {
        install(WebSockets) { pingPeriod = 15.seconds }
        routing {
            get("/") { call.respondRedirect("/simulator.html") }
            webSocket("/ws") { serve(this) }
            staticFiles("/", webRoot)
        }
    }

    private suspend fun serve(session: DefaultWebSocketServerSession) {
        val peer = Peer().also { peers[session] = it }
        val sender = session.launch { peer.outbox.run { session.send(Frame.Text(it)) } }
        try {
            for (frame in session.incoming) {
                if (frame !is Frame.Text) continue
                val msg = runCatching { WireJson.decodeFromString<Inbound>(frame.readText()) }
                    .onFailure { log.warn("bad message: ${it.message}") }
                    .getOrNull() ?: continue
                handle(session, msg)
            }
        } finally {
            peer.outbox.close()
            sender.cancel()
            peers.remove(session)?.role?.let { log.info("$it disconnected") }
            withContext(brainThread) { brain.setConnected(roles()) }
        }
    }

    private suspend fun handle(session: DefaultWebSocketServerSession, msg: Inbound) {
        val peer = peers[session] ?: return
        if (msg is Inbound.Hello) {
            peer.role = msg.role
            log.info("${msg.role} connected")
        }
        val (out, state) = withContext(brainThread) {
            if (msg is Inbound.Hello) brain.setConnected(roles())
            brain.onMessage(msg) to brain.state()
        }
        broadcast(out)
        when (msg) {
            is Inbound.Hello -> {
                peer.outbox.offer(state, WireJson.encodeToString<Outbound>(state))
                val live = withContext(brainThread) { Outbound.Live(brain.live) }
                peer.outbox.offer(live, WireJson.encodeToString<Outbound>(live))
            }
            is Inbound.UpdateSettings, Inbound.ResetRules -> {
                saveSettings(withContext(brainThread) { brain.settings })
                weatherNow.trySend(Unit)
            }
            else -> Unit
        }
    }

    private fun broadcast(messages: List<Outbound>) {
        for (m in messages) {
            val text = WireJson.encodeToString(m)
            for (p in peers.values) if (p.role != null) p.outbox.offer(m, text)
        }
    }

    private suspend fun tickLoop() {
        while (true) {
            broadcast(withContext(brainThread) { brain.tick() })
            delay(TICK_MS)
        }
    }

    private suspend fun weatherLoop() {
        var lastLocation: Location? = null
        while (true) {
            val location = withContext(brainThread) { brain.settings.location }
            if (location != null) {
                runCatching { OpenMeteo.fetch(location) }
                    .onSuccess { (w, f) ->
                        if (location != lastLocation) log.info("weather for ${location.name}: $w")
                        lastLocation = location
                        withContext(brainThread) {
                            brain.onLiveWeather(w)
                            brain.onForecast(f)
                        }
                    }
                    .onFailure { log.warn("weather fetch failed: ${it.message}") }
            }
            withTimeoutOrNull(15.minutes) { weatherNow.receive() }
        }
    }

    /**
     * Polls one live source forever. [fetch] runs on the IO pool and returns an update that is applied
     * on the brain thread. Failures keep the last good value and are logged once per streak.
     */
    private fun liveLoop(name: String, every: Duration, fetch: () -> (LiveData) -> LiveData) = scope.launch(Dispatchers.IO) {
        var failing = false
        while (true) {
            runCatching { fetch() }
                .onSuccess { update ->
                    withContext(brainThread) { brain.onLive(update) }
                    if (failing) log.info("$name feed recovered")
                    failing = false
                }
                .onFailure {
                    if (!failing) log.warn("$name feed failed: ${it.message}")
                    failing = true
                }
            delay(every)
        }
    }

    /**
     * Wikipedia edits come from a high-volume stream, so it is sampled: a 30 s window every 10 min,
     * and back-to-back 60 s windows while the world scene is on screen.
     */
    private suspend fun wikiLoop() = withContext(Dispatchers.IO) {
        while (true) {
            val world = withContext(brainThread) { brain.state().look.scene == Scenes.WORLD }
            runCatching { LiveFeeds.sampleWiki(if (world) 60 else 30) }
                .onSuccess { w -> withContext(brainThread) { brain.onLive { it.copy(wiki = w) } } }
                .onFailure { log.warn("wikipedia stream sample failed: ${it.message}") }
            var waited = 0
            while (waited < 600 && !withContext(brainThread) { brain.state().look.scene == Scenes.WORLD }) {
                delay(15.seconds)
                waited += 15
            }
        }
    }

    /**
     * Walks every (topic, country) feed in interleaved order: quickly on the first pass, then spread
     * over `refreshMinutes`. The pool is republished at most every 5 minutes (and during the first
     * pass) so headlines on screen don't reshuffle under the viewer.
     */
    private suspend fun newsLoop() = withContext(Dispatchers.IO) {
        val feeds = HashMap<Pair<String, String>, List<Headline>>()
        var i = 0
        var lastPublish = 0L
        var failing = false
        while (true) {
            val s = withContext(brainThread) { brain.settings.news }
            val topics = s.topics.filter { it in News.SECTIONS }
            val countries = s.countries.map { it.uppercase() }
            val n = topics.size * countries.size
            if (n == 0) {
                delay(1.minutes)
                continue
            }
            val t = i % topics.size
            val key = topics[t] to countries[(t + (i / topics.size)) % countries.size]
            i++
            runCatching { News.fetch(key.first, key.second) }
                .onSuccess {
                    feeds[key] = it
                    if (failing) log.info("news feed recovered")
                    failing = false
                }
                .onFailure {
                    if (!failing) log.warn("news fetch failed (${key.first}/${key.second}): ${it.message}")
                    failing = true
                }
            val firstPass = i <= n
            val now = System.currentTimeMillis()
            if ((firstPass && (i % topics.size == 0 || i == n)) || now - lastPublish > 5 * 60_000) {
                val pool = News.pool(feeds, topics, countries, s.gentle)
                withContext(brainThread) { brain.onLive { it.copy(news = pool) } }
                lastPublish = now
                if (i == n) log.info("news: ${pool.size} headlines from $n feeds")
            }
            delay(if (firstPass) 1_500 else maxOf(5_000L, s.refreshMinutes * 60_000L / n))
        }
    }

    private suspend fun onThisDayLoop() {
        var fetchedFor: LocalDate? = null
        while (true) {
            val today = LocalDate.now()
            if (today != fetchedFor) {
                runCatching { OnThisDay.fetch(today) }
                    .onSuccess { items ->
                        fetchedFor = today
                        withContext(brainThread) { brain.onOnThisDay(items) }
                        log.info("on this day: ${items.size} items")
                    }
                    .onFailure { log.warn("on-this-day fetch failed: ${it.message}") }
            }
            delay(30.minutes)
        }
    }

    private fun loadSettings(): Settings =
        if (settingsFile.exists()) {
            runCatching { WireJson.decodeFromString<Settings>(settingsFile.readText()) }
                .onFailure { log.warn("ignoring unreadable ${settingsFile.path}: ${it.message}") }
                .getOrDefault(Settings())
        } else {
            Settings()
        }

    private fun saveSettings(s: Settings) {
        settingsFile.parentFile?.mkdirs()
        settingsFile.writeText(PrettyJson.encodeToString(s))
    }

    companion object {
        const val TICK_MS = 66L
        private val PrettyJson = kotlinx.serialization.json.Json(WireJson) { prettyPrint = true }
    }
}
