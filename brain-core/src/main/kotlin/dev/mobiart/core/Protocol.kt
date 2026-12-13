package dev.mobiart.core

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Wire protocol: JSON over WebSocket, discriminated by "type". */
val WireJson = Json {
    classDiscriminator = "type"
    ignoreUnknownKeys = true
    encodeDefaults = true
    explicitNulls = false
}

/** Messages sent to the brain by phones, the controller and the simulator. */
@Serializable
sealed interface Inbound {
    /** First message on every connection. role: an array position, "controller" or "sim". */
    @Serializable @SerialName("hello")
    data class Hello(val role: String) : Inbound

    @Serializable @SerialName("detections")
    data class Detections(val position: Position, val boxes: List<Box>) : Inbound

    /** durationMinutes == null means "until released". */
    @Serializable @SerialName("setOverride")
    data class SetOverride(val patch: LookPatch, val durationMinutes: Int? = null) : Inbound

    @Serializable @SerialName("releaseOverride")
    data object ReleaseOverride : Inbound

    @Serializable @SerialName("updateSettings")
    data class UpdateSettings(val settings: Settings) : Inbound

    /** Simulation: fix the wall-clock used by the rules (ISO local date-time), or null for real time. */
    @Serializable @SerialName("simTime")
    data class SimTime(val localDateTime: String? = null) : Inbound

    /** Simulation: force the weather, or null to use live weather. */
    @Serializable @SerialName("simWeather")
    data class SimWeather(val weather: Weather? = null) : Inbound

    /** Put the automatic-mode rules back to the built-in defaults. */
    @Serializable @SerialName("resetRules")
    data object ResetRules : Inbound

    @Serializable @SerialName("playSound")
    data class PlaySound(val name: String) : Inbound
}

@Serializable
data class OverrideInfo(val patch: LookPatch, val remainingSeconds: Long? = null)

@Serializable
data class AutoInputs(
    val clock: String,
    val dayOfWeek: String,
    val timeOfDay: String,
    val weather: Weather,
    val present: Boolean,
    val simulatedTime: Boolean,
    val simulatedWeather: Boolean,
)

/** Messages broadcast by the brain. */
@Serializable
sealed interface Outbound {
    @Serializable @SerialName("state")
    data class State(
        val look: Look,
        val autoLook: Look,
        val inputs: AutoInputs,
        val matchedRules: List<String>,
        val override: OverrideInfo? = null,
        val connected: List<String>,
        val settings: Settings,
        val forecast: Forecast? = null,
        /** Ticker lines for the casual scene: your messages first, then "on this day" items. */
        val ticker: List<String> = emptyList(),
    ) : Outbound

    /**
     * The brain's wall clock (simulated or real), ISO local date-time with millis, sent once a second.
     * Phones derive their displayed time from it so every screen agrees and simulated time shows.
     */
    @Serializable @SerialName("clock")
    data class Clock(val localTime: String) : Outbound

    /** Live world data; sent when it changes and on connect. */
    @Serializable @SerialName("live")
    data class Live(val live: LiveData) : Outbound

    /** Gaze target for the eyes in screen space, -1..1 (x: viewer's left->right, y: up->down). */
    @Serializable @SerialName("gaze")
    data class Gaze(val x: Double, val y: Double, val tracking: Boolean) : Outbound

    /** One-shot event: drives sound effects on the brain and expressive animations everywhere. */
    @Serializable @SerialName("event")
    data class Event(val name: String) : Outbound
}

object Events {
    const val YAWN = "yawn"
    const val WAKE = "wake"
    const val HMM = "hmm"
    const val WHOOSH = "whoosh"
    val all = listOf(YAWN, WAKE, HMM, WHOOSH)
}
