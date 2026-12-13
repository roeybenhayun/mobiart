package dev.mobiart.core

import kotlinx.serialization.Serializable

/** Live data for the world scene, fetched by the brain from open, keyless sources. Times are epoch ms. */
@Serializable
data class LiveData(
    val quakes: Quakes? = null,
    val iss: Iss? = null,
    val people: PeopleInSpace? = null,
    val space: SpaceWeather? = null,
    val wiki: WikiEdits? = null,
    /** Headline pool for the news scene, interleaved so neighbours differ in topic and country. */
    val news: List<Headline>? = null,
)

@Serializable
data class Headline(val title: String, val source: String, val topic: String, val country: String)

@Serializable
data class Quake(val lat: Double, val lon: Double, val mag: Double, val place: String, val timeMs: Long)

/** USGS: everything in the last day, and the M2.5+ ones to draw on the map. */
@Serializable
data class Quakes(val lastHour: Int, val lastDay: Int, val biggest: Quake? = null, val recent: List<Quake>, val updatedMs: Long)

@Serializable
data class Iss(val lat: Double, val lon: Double, val velocityKmh: Double, val altitudeKm: Double, val atMs: Long)

@Serializable
data class PeopleInSpace(val count: Int, val names: List<String>)

/** NOAA SWPC: planetary Kp index, real-time solar wind, GOES X-ray flare class. */
@Serializable
data class SpaceWeather(
    val kp: Double? = null,
    val solarWindKms: Double? = null,
    val densityPerCc: Double? = null,
    val xrayClass: String? = null,
    val updatedMs: Long,
)

/** Wikimedia recent-changes stream, sampled: human article edits per minute across all Wikipedias. */
@Serializable
data class WikiEdits(val perMinute: Double, val recentTitles: List<String>, val sampledAtMs: Long)
