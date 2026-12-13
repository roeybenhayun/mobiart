package dev.mobiart.server

import dev.mobiart.core.DayInfo
import dev.mobiart.core.Forecast
import dev.mobiart.core.HourForecast
import dev.mobiart.core.Location
import dev.mobiart.core.Weather
import dev.mobiart.core.WireJson
import dev.mobiart.core.WmoCodes
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Current weather, the next hours and today's sun times from Open-Meteo (free, no API key). */
object OpenMeteo {
    private const val HOURS = 12

    fun fetch(location: Location): Pair<Weather, Forecast> {
        val url = "https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lon}" +
            "&current=temperature_2m,weather_code" +
            "&hourly=temperature_2m,precipitation_probability,weather_code" +
            "&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min" +
            "&timezone=auto&forecast_days=2"
        val body = Http.text(url)
        return parse(WireJson.parseToJsonElement(body).jsonObject)
    }

    fun parse(root: JsonObject): Pair<Weather, Forecast> {
        val current = root.getValue("current").jsonObject
        val weather = Weather(
            condition = WmoCodes.condition(current.getValue("weather_code").jsonPrimitive.int),
            temperatureC = current.getValue("temperature_2m").jsonPrimitive.doubleOrNull,
        )

        val hourly = root.getValue("hourly").jsonObject
        val times = hourly.strings("time")
        val nowHour = current.getValue("time").jsonPrimitive.content.take(13) // yyyy-MM-ddTHH
        val start = times.indexOfFirst { it.take(13) >= nowHour }.coerceAtLeast(0)
        val temps = hourly.getValue("temperature_2m").jsonArray
        val rain = hourly.getValue("precipitation_probability").jsonArray
        val codes = hourly.getValue("weather_code").jsonArray
        val hours = (start until minOf(times.size, start + HOURS)).map { i ->
            HourForecast(
                time = times[i],
                temperatureC = temps[i].jsonPrimitive.doubleOrNull ?: 0.0,
                precipProbability = rain[i].jsonPrimitive.intOrNull ?: 0,
                condition = WmoCodes.condition(codes[i].jsonPrimitive.intOrNull ?: -1),
            )
        }

        val daily = root.getValue("daily").jsonObject
        val today = DayInfo(
            sunrise = daily.strings("sunrise").first(),
            sunset = daily.strings("sunset").first(),
            maxC = daily.getValue("temperature_2m_max").jsonArray.first().jsonPrimitive.doubleOrNull,
            minC = daily.getValue("temperature_2m_min").jsonArray.first().jsonPrimitive.doubleOrNull,
        )
        return weather to Forecast(hours, today)
    }

    private fun JsonObject.strings(key: String) = (getValue(key) as JsonArray).map { it.jsonPrimitive.content }
}
