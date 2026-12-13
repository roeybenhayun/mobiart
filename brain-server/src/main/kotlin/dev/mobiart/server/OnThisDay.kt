package dev.mobiart.server

import dev.mobiart.core.WireJson
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.LocalDate

/** "On this day" items from Wikipedia (Wikimedia feed API, no key), filtered to keep the ticker gentle. */
object OnThisDay {
    private const val MAX_ITEMS = 5
    private const val MAX_CHARS = 150

    fun fetch(date: LocalDate): List<String> {
        val url = "https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/selected/%02d/%02d"
            .format(date.monthValue, date.dayOfMonth)
        val body = Http.text(url)
        return parse(WireJson.parseToJsonElement(body).jsonObject)
    }

    fun parse(root: JsonObject): List<String> =
        (root["selected"]?.jsonArray ?: return emptyList())
            .mapNotNull { e ->
                val o = e.jsonObject
                val year = o["year"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                val text = o["text"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                "On this day in $year: $text".takeIf { it.length <= MAX_CHARS && Gentle.ok(text) }
            }
            .take(MAX_ITEMS)
}

/** Keeps grim topics (deaths, wars, disasters, violence) off the art's screens. */
object Gentle {
    private val grim = Regex(
        "\\b(kill\\w*|dead|death\\w*|died|dies|murder\\w*|massacre\\w*|attack\\w*|bomb\\w*|war|wars|shot|shooting|" +
            "crash\\w*|collid\\w*|disaster\\w*|earthquake\\w*|terror\\w*|execut\\w*|assassinat\\w*|genocide|injur\\w*|" +
            "victims?|hostages?|explosion\\w*|sank|invad\\w*|invasion|cleansing|nazi\\w*|rape\\w*|suicide|abuse\\w*)\\b",
        RegexOption.IGNORE_CASE,
    )

    fun ok(text: String) = !grim.containsMatchIn(text)
}
