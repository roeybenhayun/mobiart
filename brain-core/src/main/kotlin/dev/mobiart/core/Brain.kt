package dev.mobiart.core

import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import kotlin.math.roundToLong

/**
 * The brain's decision logic, free of any I/O. Feed it inbound messages with [onMessage],
 * call [tick] at a steady rate (~15 Hz), and broadcast whatever they return.
 *
 * [millis] is a monotonic-ish clock for tracking/timeouts; [localNow] is the wall clock the rules see.
 */
class Brain(
    settings: Settings = Settings(),
    private val millis: () -> Long = System::currentTimeMillis,
    private val localNow: () -> LocalDateTime = LocalDateTime::now,
) {
    var settings: Settings = settings
        private set

    private data class Override(val patch: LookPatch, val untilMs: Long?)
    private data class FixedTime(val time: LocalDateTime, val setAtMs: Long)

    private val fusion = GazeFusion()
    private var fixedTime: FixedTime? = null
    private var simWeather: Weather? = null
    private var liveWeather: Weather? = null
    private var forecast: Forecast? = null
    private var onThisDay: List<String> = emptyList()
    var live = LiveData()
        private set
    private var liveVersion = 0
    private var liveSentVersion = 0
    private var lastClockSecond = Long.MIN_VALUE
    private var override: Override? = null
    private var lastSeenMs = millis()
    private var tracking = false
    private var trackingLostMs = Long.MIN_VALUE / 2
    private var gazeX = 0.0
    private var gazeY = 0.0
    private var lastLook: Look? = null
    private var lastState: Outbound.State? = null
    private var connected: List<String> = emptyList()

    fun setConnected(roles: Collection<String>) {
        connected = roles.toSortedSet().toList()
    }

    fun onLiveWeather(weather: Weather) {
        liveWeather = weather
    }

    fun onForecast(f: Forecast?) {
        forecast = f
    }

    fun onOnThisDay(items: List<String>) {
        onThisDay = items
    }

    /** Apply a live-data update; the next tick broadcasts it. */
    fun onLive(update: (LiveData) -> LiveData) {
        val next = update(live)
        if (next != live) {
            live = next
            liveVersion++
        }
    }

    fun onMessage(msg: Inbound): List<Outbound> {
        val now = millis()
        when (msg) {
            is Inbound.Hello -> Unit
            is Inbound.Detections -> fusion.update(msg.position, msg.boxes, now)
            is Inbound.SetOverride -> override = Override(msg.patch, msg.durationMinutes?.let { now + it * 60_000L })
            Inbound.ReleaseOverride -> override = null
            is Inbound.UpdateSettings -> settings = msg.settings
            is Inbound.SimTime -> fixedTime = msg.localDateTime?.let { FixedTime(LocalDateTime.parse(it), now) }
            is Inbound.SimWeather -> simWeather = msg.weather
            Inbound.ResetRules -> settings = settings.copy(rules = DefaultRules.rules)
            is Inbound.PlaySound -> return listOf(Outbound.Event(msg.name))
        }
        return emptyList()
    }

    fun tick(): List<Outbound> {
        val now = millis()
        val out = mutableListOf<Outbound>()

        override?.untilMs?.let { if (now >= it) override = null }

        val wasPresent = isPresent(now)
        if (fusion.seesSomeone(now, settings.cameras)) lastSeenMs = now

        val target = fusion.compute(now, settings.cameras)
        if (target != null) {
            if (!tracking) {
                tracking = true
                gazeX = target.x
                gazeY = target.y
                if (wasPresent && now - trackingLostMs > ARRIVAL_GAP_MS) out += Outbound.Event(Events.HMM)
            }
            gazeX += (target.x - gazeX) * GAZE_SMOOTHING
            gazeY += (target.y - gazeY) * GAZE_SMOOTHING
            out += Outbound.Gaze(gazeX.round3(), gazeY.round3(), true)
        } else if (tracking) {
            tracking = false
            trackingLostMs = now
            out += Outbound.Gaze(gazeX.round3(), gazeY.round3(), false)
        }

        val state = state(now)
        if (state != lastState) out.add(0, state)
        lastState = state

        if (now / 1000 != lastClockSecond) {
            lastClockSecond = now / 1000
            out += Outbound.Clock(wallTime(now).format(CLOCK_MS))
        }

        if (liveVersion != liveSentVersion) {
            liveSentVersion = liveVersion
            out += Outbound.Live(live)
        }

        val prev = lastLook
        if (prev != null && prev != state.look) transitionEvent(prev, state.look)?.let { out += Outbound.Event(it) }
        lastLook = state.look

        return out
    }

    fun state(): Outbound.State = state(millis())

    private fun state(now: Long): Outbound.State {
        val time = wallTime(now)
        val weather = simWeather ?: liveWeather ?: Weather(WeatherConditions.UNKNOWN)
        val present = isPresent(now)
        val auto = RulesEngine.evaluate(settings.base, settings.rules, settings.dayParts, RuleInputs(time, weather, present))
        val ov = override
        return Outbound.State(
            look = ov?.let { auto.look.patch(it.patch) } ?: auto.look,
            autoLook = auto.look,
            inputs = AutoInputs(
                clock = time.format(CLOCK),
                dayOfWeek = time.dayOfWeek.short(),
                timeOfDay = TimeOfDay.of(time.hour, settings.dayParts),
                weather = weather,
                present = present,
                simulatedTime = fixedTime != null,
                simulatedWeather = simWeather != null,
            ),
            matchedRules = auto.matched,
            override = ov?.let { OverrideInfo(it.patch, it.untilMs?.let { u -> ((u - now) / 1000.0).roundToLong() }) },
            connected = connected,
            settings = settings,
            forecast = forecast,
            ticker = settings.tickerMessages + onThisDay,
        )
    }

    private fun wallTime(now: Long): LocalDateTime =
        fixedTime?.let { it.time.plusNanos((now - it.setAtMs) * 1_000_000) } ?: localNow()

    private fun isPresent(now: Long) = now - lastSeenMs < settings.sleepAfterSeconds * 1000L

    private fun transitionEvent(from: Look, to: Look): String? = when {
        to.mood == Moods.ASLEEP && from.mood != Moods.ASLEEP -> Events.YAWN
        from.mood == Moods.ASLEEP && to.mood != Moods.ASLEEP -> Events.WAKE
        from.theme != to.theme || from.scene != to.scene -> Events.WHOOSH
        else -> null
    }

    private fun Double.round3() = (this * 1000).roundToLong() / 1000.0

    companion object {
        const val GAZE_SMOOTHING = 0.35
        const val ARRIVAL_GAP_MS = 10_000L
        private val CLOCK = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
        private val CLOCK_MS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS")
    }
}
