package dev.mobiart.core

import java.time.DayOfWeek
import java.time.LocalDateTime

/** Everything the automatic mode reacts to, at one instant. */
data class RuleInputs(
    val time: LocalDateTime,
    val weather: Weather,
    val present: Boolean,
)

object TimeOfDay {
    fun of(hour: Int, parts: DayParts): String = when {
        hour >= parts.nightStart || hour < parts.morningStart -> "night"
        hour >= parts.eveningStart -> "evening"
        hour >= parts.dayStart -> "day"
        else -> "morning"
    }
}

fun DayOfWeek.short(): String = name.take(3).lowercase()

object RulesEngine {
    data class Result(val look: Look, val matched: List<String>)

    /** Starts from [base] and applies every matching rule in order; later rules win per field. */
    fun evaluate(base: Look, rules: List<Rule>, parts: DayParts, inputs: RuleInputs): Result {
        var look = base
        val matched = mutableListOf<String>()
        for (rule in rules) {
            if (matches(rule.condition, parts, inputs)) {
                look = look.patch(rule.then)
                matched += rule.name
            }
        }
        return Result(look, matched)
    }

    fun matches(c: Condition, parts: DayParts, i: RuleInputs): Boolean {
        val temp = i.weather.temperatureC
        return (c.timeOfDay == null || TimeOfDay.of(i.time.hour, parts) in c.timeOfDay) &&
            (c.days == null || i.time.dayOfWeek.short() in c.days) &&
            (c.weather == null || i.weather.condition in c.weather) &&
            (c.present == null || c.present == i.present) &&
            (c.tempBelow == null || (temp != null && temp < c.tempBelow)) &&
            (c.tempAbove == null || (temp != null && temp > c.tempAbove)) &&
            (c.minuteFrom == null || i.time.minute >= c.minuteFrom) &&
            (c.minuteTo == null || i.time.minute < c.minuteTo)
    }
}

/** WMO weather interpretation codes (as returned by Open-Meteo) to our coarse conditions. */
object WmoCodes {
    fun condition(code: Int): String = when (code) {
        0, 1 -> "clear"
        2, 3 -> "cloudy"
        45, 48 -> "fog"
        in 51..67, in 80..82 -> "rain"
        in 71..77, 85, 86 -> "snow"
        in 95..99 -> "storm"
        else -> WeatherConditions.UNKNOWN
    }
}
