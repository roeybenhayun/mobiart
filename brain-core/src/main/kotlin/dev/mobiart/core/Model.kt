package dev.mobiart.core

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * A slot in the phone array. Left/right are as seen by a viewer standing in front of the array.
 * BOTTOM is always the brain.
 */
@Serializable
enum class Position {
    @SerialName("top") TOP,
    @SerialName("bottom") BOTTOM,
    @SerialName("left") LEFT,
    @SerialName("right") RIGHT,
    @SerialName("center") CENTER,
}

/** What the array shows: a scene (whole-array art type), a visual theme, and a mood. */
@Serializable
data class Look(val scene: String, val theme: String, val mood: String) {
    fun patch(p: LookPatch) = Look(p.scene ?: scene, p.theme ?: theme, p.mood ?: mood)
}

@Serializable
data class LookPatch(val scene: String? = null, val theme: String? = null, val mood: String? = null)

object Moods {
    const val NEUTRAL = "neutral"
    const val HAPPY = "happy"
    const val SLEEPY = "sleepy"
    const val ASLEEP = "asleep"
    const val RAINY = "rainy"
    const val COLD = "cold"
    val all = listOf(NEUTRAL, HAPPY, SLEEPY, ASLEEP, RAINY, COLD)
}

object Scenes {
    const val FACE = "face"
    const val CASUAL = "casual"
    const val WORLD = "world"
    const val NEWS = "news"
    const val SCREENSAVER = "screensaver"
    const val MEASURE = "measure" // white screen with an edge line, for measuring the holder
    val all = listOf(FACE, CASUAL, WORLD, NEWS, SCREENSAVER, MEASURE)
}

object Themes {
    val all = listOf("cartoon", "pixel", "neon", "realistic", "voxel", "stacker")
}

object WeatherConditions {
    const val UNKNOWN = "unknown"
    val all = listOf("clear", "cloudy", "fog", "rain", "snow", "storm")
}

@Serializable
data class Weather(val condition: String, val temperatureC: Double? = null)

/** Where the art lives: drives the weather, sun times, and the city shown on the casual dashboard. */
@Serializable
data class Location(val name: String, val lat: Double, val lon: Double, val countryCode: String? = null)

/**
 * Bounding box from a phone's detector, normalized 0..1 in the *mirrored* (selfie-preview) image,
 * so x grows toward the viewer's right and y grows downward.
 */
@Serializable
data class Box(val x: Double, val y: Double, val w: Double, val h: Double, val score: Double = 1.0)

/** Manual per-camera tuning; maps a camera's image coordinates into the shared room space. */
@Serializable
data class CameraCalib(
    val enabled: Boolean = true,
    val offsetX: Double = 0.0,
    val offsetY: Double = 0.0,
    val gainX: Double = 1.0,
    val gainY: Double = 0.8,
)

@Serializable
data class DayParts(
    val morningStart: Int = 6,
    val dayStart: Int = 11,
    val eveningStart: Int = 17,
    val nightStart: Int = 22,
)

@Serializable
data class Condition(
    val timeOfDay: List<String>? = null,
    val days: List<String>? = null,
    val weather: List<String>? = null,
    val present: Boolean? = null,
    val tempBelow: Double? = null,
    val tempAbove: Double? = null,
    /** Minute of the hour, inclusive. */
    val minuteFrom: Int? = null,
    /** Minute of the hour, exclusive. */
    val minuteTo: Int? = null,
)

@Serializable
data class Rule(val name: String, val condition: Condition, val then: LookPatch)

@Serializable
data class Settings(
    val base: Look = Look("face", "cartoon", Moods.NEUTRAL),
    val rules: List<Rule> = DefaultRules.rules,
    val dayParts: DayParts = DayParts(),
    val location: Location? = null,
    val sleepAfterSeconds: Int = 300,
    val defaultOverrideMinutes: Int = 60,
    val volume: Double = 0.8,
    val cameras: Map<Position, CameraCalib> = Position.entries.associateWith { CameraCalib() },
    /** Your own lines for the casual scene's ticker, shown before the built-in ones. */
    val tickerMessages: List<String> = emptyList(),
    val news: NewsSettings = NewsSettings(),
    val screensaver: ScreensaverSettings = ScreensaverSettings(),
)

/**
 * News scene. Topics: world, politics, business, technology, science, sports, health, entertainment.
 * Countries: ISO codes of Google News English editions (US, GB, IN, AU, CA, ZA, NG, IE, NZ, SG, KE, PH, IL, …).
 */
@Serializable
data class NewsSettings(
    val intervalSeconds: Int = 45,
    val topics: List<String> = listOf("world", "politics", "business", "technology", "science", "sports", "health", "entertainment"),
    val countries: List<String> = listOf("US", "GB", "IN", "AU", "CA", "ZA", "NG", "IE"),
    /** Skip headlines about deaths, wars, disasters and violence. */
    val gentle: Boolean = true,
    /** How long one full pass over every topic × country feed takes. */
    val refreshMinutes: Int = 60,
)

@Serializable
data class ScreensaverSettings(val mode: String = "aquarium")

@Serializable
data class HourForecast(val time: String, val temperatureC: Double, val precipProbability: Int, val condition: String)

@Serializable
data class DayInfo(val sunrise: String, val sunset: String, val maxC: Double? = null, val minC: Double? = null)

/** Upcoming hours plus today's sun times, from Open-Meteo. Times are ISO local date-times. */
@Serializable
data class Forecast(val hours: List<HourForecast>, val today: DayInfo? = null)

object DefaultRules {
    val rules = listOf(
        Rule("weekend is pixel", Condition(days = listOf("sat", "sun")), LookPatch(theme = "pixel")),
        Rule("evening glows", Condition(timeOfDay = listOf("evening")), LookPatch(theme = "neon")),
        Rule("night is sleepy", Condition(timeOfDay = listOf("night")), LookPatch(theme = "neon", mood = Moods.SLEEPY)),
        Rule(
            "sunny daytime",
            Condition(timeOfDay = listOf("morning", "day"), weather = listOf("clear")),
            LookPatch(mood = Moods.HAPPY),
        ),
        Rule("rain", Condition(weather = listOf("rain", "storm")), LookPatch(mood = Moods.RAINY)),
        Rule("snow", Condition(weather = listOf("snow")), LookPatch(mood = Moods.COLD)),
        Rule("cold", Condition(tempBelow = 8.0), LookPatch(mood = Moods.COLD)),
        Rule("nobody around: dashboard", Condition(present = false), LookPatch(scene = Scenes.CASUAL)),
        Rule(
            "world on the hour",
            Condition(present = false, timeOfDay = listOf("morning", "day", "evening"), minuteFrom = 0, minuteTo = 5),
            LookPatch(scene = Scenes.WORLD),
        ),
        Rule("nobody at night: sleep", Condition(present = false, timeOfDay = listOf("night")), LookPatch(mood = Moods.ASLEEP)),
    )
}
