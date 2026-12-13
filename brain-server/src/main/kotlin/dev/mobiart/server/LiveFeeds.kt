package dev.mobiart.server

import dev.mobiart.core.Iss
import dev.mobiart.core.PeopleInSpace
import dev.mobiart.core.Quake
import dev.mobiart.core.Quakes
import dev.mobiart.core.WikiEdits
import dev.mobiart.core.WireJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.pow

/** Open, keyless live sources for the world scene. Each has a pure `parse…` (tested) and a fetch. */
object LiveFeeds {
    private fun getJson(url: String): JsonElement = WireJson.parseToJsonElement(Http.text(url))

    private val JsonElement?.d get() = (this as? JsonPrimitive)?.doubleOrNull
    private val JsonElement?.s get() = (this as? JsonPrimitive)?.contentOrNull

    // ------------------------------------------------------------------ USGS earthquakes

    fun quakes(): Quakes = parseQuakes(getJson("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson").jsonObject)

    fun parseQuakes(root: JsonObject, mapMinMag: Double = 2.5, mapMax: Int = 80): Quakes {
        val generated = root["metadata"]?.jsonObject?.get("generated")?.jsonPrimitive?.longOrNull ?: System.currentTimeMillis()
        val all = root.getValue("features").jsonArray.mapNotNull { f ->
            val p = f.jsonObject["properties"]?.jsonObject ?: return@mapNotNull null
            val c = f.jsonObject["geometry"]?.jsonObject?.get("coordinates")?.jsonArray ?: return@mapNotNull null
            Quake(
                lat = c[1].d ?: return@mapNotNull null,
                lon = c[0].d ?: return@mapNotNull null,
                mag = p["mag"].d ?: 0.0,
                place = p["place"].s ?: "",
                timeMs = p["time"]?.jsonPrimitive?.longOrNull ?: return@mapNotNull null,
            )
        }
        return Quakes(
            lastHour = all.count { it.timeMs > generated - 3_600_000 },
            lastDay = all.size,
            biggest = all.maxByOrNull { it.mag },
            recent = all.filter { it.mag >= mapMinMag }.sortedByDescending { it.timeMs }.take(mapMax),
            updatedMs = generated,
        )
    }

    // ------------------------------------------------------------------ ISS and people in space

    fun iss(): Iss = parseIss(getJson("https://api.wheretheiss.at/v1/satellites/25544").jsonObject)

    fun parseIss(o: JsonObject) = Iss(
        lat = o.getValue("latitude").d!!,
        lon = o.getValue("longitude").d!!,
        velocityKmh = o["velocity"].d ?: 27_600.0,
        altitudeKm = o["altitude"].d ?: 420.0,
        atMs = (o["timestamp"]?.jsonPrimitive?.longOrNull ?: (System.currentTimeMillis() / 1000)) * 1000,
    )

    fun people(): PeopleInSpace =
        parsePeople(getJson("https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json").jsonObject)

    fun parsePeople(o: JsonObject): PeopleInSpace {
        val names = o["people"]?.jsonArray?.mapNotNull { it.jsonObject["name"].s } ?: emptyList()
        return PeopleInSpace(count = o["number"]?.jsonPrimitive?.intOrNull ?: names.size, names = names)
    }

    // ------------------------------------------------------------------ NOAA space weather

    fun kp(): Double? = parseKp(getJson("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"))

    /** Latest Kp from either the object-list or the older header-row table format. */
    fun parseKp(root: JsonElement): Double? {
        val rows = root.jsonArray
        val last = rows.lastOrNull() ?: return null
        return when (last) {
            is JsonObject -> last["Kp"].d
            is JsonArray -> last.getOrNull(1).s?.toDoubleOrNull()
            else -> null
        }
    }

    data class Wind(val speedKms: Double?, val density: Double?)

    fun solarWind(): Wind = parseSolarWind(getJson("https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json").jsonArray)

    /** Newest active reading that has a speed. */
    fun parseSolarWind(rows: JsonArray): Wind {
        val best = rows.map { it.jsonObject }
            .filter { it["active"]?.jsonPrimitive?.booleanOrNull == true && it["proton_speed"].d != null }
            .maxByOrNull { it["time_tag"].s ?: "" }
            ?: return Wind(null, null)
        return Wind(best["proton_speed"].d, best["proton_density"].d)
    }

    fun xrayClass(): String? = parseXray(getJson("https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json").jsonArray)

    fun parseXray(rows: JsonArray): String? {
        val latest = rows.map { it.jsonObject }
            .filter { it["energy"].s == "0.1-0.8nm" && it["flux"].d != null }
            .maxByOrNull { it["time_tag"].s ?: "" } ?: return null
        return flareClass(latest["flux"].d!!)
    }

    /** GOES 0.1–0.8 nm flux (W/m²) to a flare class like "B4.5" or "M1.2". */
    fun flareClass(flux: Double): String {
        if (flux <= 0) return "A0.0"
        val exp = floor(log10(flux)).toInt().coerceIn(-8, -4)
        val letter = "ABCMX"[exp + 8]
        val n = flux / 10.0.pow(exp)
        return "$letter${"%.1f".format(n)}"
    }

    // ------------------------------------------------------------------ Wikipedia edits (sampled stream)

    /**
     * Reads the Wikimedia recent-changes stream for [seconds] and counts human edits to articles on
     * every Wikipedia. Sampling keeps bandwidth modest (the full stream is ~1 GB/hour).
     */
    fun sampleWiki(seconds: Int): WikiEdits {
        val stream = Http.open("https://stream.wikimedia.org/v2/stream/recentchange", mapOf("Accept" to "text/event-stream"))
        val counter = WikiCounter()
        val deadline = System.currentTimeMillis() + seconds * 1000L
        stream.bufferedReader().use { r ->
            while (System.currentTimeMillis() < deadline) counter.line(r.readLine() ?: break)
        }
        return counter.result(seconds)
    }

    /** Counts stream events; separated from the network so it can be tested. */
    class WikiCounter(private val keepTitles: Int = 12) {
        private var edits = 0
        private val titles = ArrayDeque<String>()

        fun line(line: String) {
            if (!line.startsWith("data: ")) return
            val o = runCatching { WireJson.parseToJsonElement(line.substring(6)).jsonObject }.getOrNull() ?: return
            val domain = o["meta"]?.jsonObject?.get("domain").s ?: return
            if (!domain.endsWith(".wikipedia.org")) return
            if (o["type"].s !in setOf("edit", "new")) return
            if (o["namespace"]?.jsonPrimitive?.intOrNull != 0) return
            if (o["bot"]?.jsonPrimitive?.booleanOrNull == true) return
            edits++
            if (domain == "en.wikipedia.org") {
                val title = o["title"].s ?: return
                if (!Gentle.ok(title)) return
                titles.addFirst(title)
                while (titles.size > keepTitles) titles.removeLast()
            }
        }

        fun result(seconds: Int, nowMs: Long = System.currentTimeMillis()) =
            WikiEdits(perMinute = edits * 60.0 / seconds, recentTitles = titles.toList(), sampledAtMs = nowMs)
    }
}
