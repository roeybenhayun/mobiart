package dev.mobiart.server

import dev.mobiart.core.WireJson
import kotlinx.serialization.json.jsonObject
import kotlin.test.Test
import kotlin.test.assertEquals

class FeedsTest {
    @Test fun `open-meteo forecast starts at the current hour`() {
        val json = """
            {"current":{"time":"2026-12-12T10:30","temperature_2m":0.5,"weather_code":3},
             "hourly":{"time":["2026-12-12T09:00","2026-12-12T10:00","2026-12-12T11:00"],
                       "temperature_2m":[1.0,2.0,3.0],"precipitation_probability":[0,10,80],"weather_code":[0,3,61]},
             "daily":{"time":["2026-12-12"],"sunrise":["2026-12-12T08:07"],"sunset":["2026-12-12T15:52"],
                      "temperature_2m_max":[3.5],"temperature_2m_min":[-0.2]}}
        """
        val (w, f) = OpenMeteo.parse(WireJson.parseToJsonElement(json).jsonObject)
        assertEquals("cloudy", w.condition)
        assertEquals(0.5, w.temperatureC)
        assertEquals(listOf("2026-12-12T10:00", "2026-12-12T11:00"), f.hours.map { it.time })
        assertEquals("rain", f.hours[1].condition)
        assertEquals(80, f.hours[1].precipProbability)
        assertEquals("2026-12-12T15:52", f.today?.sunset)
        assertEquals(-0.2, f.today?.minC)
    }

    @Test fun `on this day keeps gentle short items`() {
        val json = """
            {"selected":[
              {"year":2012,"text":"A satellite reached orbit."},
              {"year":1988,"text":"Three trains collided near a station, killing 35 people."},
              {"year":1901,"text":"${"x".repeat(200)}"},
              {"year":1955,"text":"The hovercraft was patented."}]}
        """
        assertEquals(
            listOf("On this day in 2012: A satellite reached orbit.", "On this day in 1955: The hovercraft was patented."),
            OnThisDay.parse(WireJson.parseToJsonElement(json).jsonObject),
        )
    }
}

class NewsTest {
    @Test fun `rss items split into title and source, and DTDs are refused`() {
        val xml = """<?xml version="1.0"?><rss><channel>
            <item><title>Celtics win the NBA Cup - The Athletic</title><source url="x">The Athletic</source></item>
            <item><title>Rates held steady - Reuters</title></item>
            </channel></rss>""".toByteArray()
        val h = News.parse(xml, "sports", "US")
        assertEquals(listOf("Celtics win the NBA Cup", "Rates held steady"), h.map { it.title })
        assertEquals(listOf("The Athletic", "Reuters"), h.map { it.source })
        val evil = """<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss><item><title>&x;</title></item></rss>"""
        kotlin.test.assertFails { News.parse(evil.toByteArray(), "world", "US") }
    }

    @Test fun `pool interleaves topics and countries, dedupes and can stay gentle`() {
        fun h(t: String, topic: String, c: String) = dev.mobiart.core.Headline(t, "S", topic, c)
        val feeds = mapOf(
            ("sports" to "US") to listOf(h("Joshua beats Fury", "sports", "US"), h("Celtics win", "sports", "US")),
            ("sports" to "GB") to listOf(h("Joshua beats Fury!", "sports", "GB")),
            ("science" to "US") to listOf(h("Comet spotted", "science", "US")),
            ("science" to "GB") to listOf(h("Bomb found in garden", "science", "GB"), h("New frog species", "science", "GB")),
        )
        val pool = News.pool(feeds, listOf("sports", "science"), listOf("US", "GB"), gentle = true)
        assertEquals(listOf("Joshua beats Fury", "Comet spotted", "Celtics win", "New frog species"), pool.map { it.title })
        assertEquals(5, News.pool(feeds, listOf("sports", "science"), listOf("US", "GB"), gentle = false).size)
    }
}
