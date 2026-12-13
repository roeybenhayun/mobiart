package dev.mobiart.server

import dev.mobiart.core.WireJson
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class LiveFeedsTest {
    private fun json(s: String) = WireJson.parseToJsonElement(s)

    @Test fun `usgs counts the last hour and day and maps only M2_5+`() {
        val now = 1_797_069_760_000
        val q = LiveFeeds.parseQuakes(json("""
            {"metadata":{"generated":$now},"features":[
              {"properties":{"mag":1.2,"place":"near A","time":${now - 60_000}},"geometry":{"coordinates":[-117.4,37.0,6.8]}},
              {"properties":{"mag":5.1,"place":"near B","time":${now - 7_200_000}},"geometry":{"coordinates":[142.1,38.3,10.0]}},
              {"properties":{"mag":null,"place":"near C","time":${now - 100}},"geometry":{"coordinates":[10.0,45.0,1.0]}}]}
        """).jsonObject)
        assertEquals(2, q.lastHour)
        assertEquals(3, q.lastDay)
        assertEquals("near B", q.biggest?.place)
        assertEquals(listOf(5.1), q.recent.map { it.mag })
        assertEquals(38.3, q.recent.single().lat)
    }

    @Test fun `iss and people in space`() {
        val iss = LiveFeeds.parseIss(json("""{"latitude":-5.8,"longitude":-98.5,"altitude":421.9,"velocity":27566.4,"timestamp":1797069806}""").jsonObject)
        assertEquals(-98.5, iss.lon)
        assertEquals(1_797_069_806_000, iss.atMs)
        val p = LiveFeeds.parsePeople(json("""{"number":2,"people":[{"name":"A","spacecraft":"X"},{"name":"B"}]}""").jsonObject)
        assertEquals(2, p.count)
        assertEquals(listOf("A", "B"), p.names)
    }

    @Test fun `kp from both noaa formats`() {
        assertEquals(2.33, LiveFeeds.parseKp(json("""[{"time_tag":"2026-12-12T03:00:00","Kp":3.0},{"time_tag":"2026-12-12T06:00:00","Kp":2.33}]""")))
        assertEquals(4.0, LiveFeeds.parseKp(json("""[["time_tag","Kp"],["2026-12-12 06:00:00.000","4.00"]]""")))
    }

    @Test fun `solar wind uses the newest active reading with a speed`() {
        val w = LiveFeeds.parseSolarWind(json("""[
            {"time_tag":"2026-12-12T09:59:00","active":false,"proton_speed":432.8,"proton_density":0.96},
            {"time_tag":"2026-12-12T09:58:00","active":true,"proton_speed":null,"proton_density":1.0},
            {"time_tag":"2026-12-12T09:57:00","active":true,"proton_speed":410.0,"proton_density":2.5}]""").jsonArray)
        assertEquals(410.0, w.speedKms)
        assertEquals(2.5, w.density)
    }

    @Test fun `xray flux maps to flare classes`() {
        assertEquals("B4.5", LiveFeeds.flareClass(4.507e-7))
        assertEquals("M1.2", LiveFeeds.flareClass(1.2e-5))
        assertEquals("X2.0", LiveFeeds.flareClass(2.0e-4))
        assertEquals("A5.0", LiveFeeds.flareClass(5e-8))
        assertEquals("B4.5", LiveFeeds.parseXray(json("""[
            {"time_tag":"2026-12-12T09:59:00Z","flux":1e-9,"energy":"0.05-0.4nm"},
            {"time_tag":"2026-12-12T10:00:00Z","flux":4.507e-7,"energy":"0.1-0.8nm"}]""").jsonArray))
        assertNull(LiveFeeds.parseXray(json("[]").jsonArray))
    }

    @Test fun `wiki counter keeps human article edits on wikipedias`() {
        val c = LiveFeeds.WikiCounter()
        fun ev(domain: String, type: String = "edit", ns: Int = 0, bot: Boolean = false, title: String = "T") =
            """data: {"meta":{"domain":"$domain"},"type":"$type","namespace":$ns,"bot":$bot,"title":"$title"}"""
        listOf(
            ev("en.wikipedia.org", title = "Moon"),
            ev("de.wikipedia.org", title = "Mond"),
            ev("en.wikipedia.org", type = "new", title = "Comet"),
            ev("en.wikipedia.org", title = "Ethnic Cleansing (video game)"),
            ev("en.wikipedia.org", bot = true),
            ev("en.wikipedia.org", ns = 1),
            ev("www.wikidata.org"),
            ev("en.wikipedia.org", type = "log"),
            ":ok",
            "event: message",
        ).forEach(c::line)
        val r = c.result(seconds = 30, nowMs = 5)
        assertEquals(8.0, r.perMinute) // 4 counted edits in 30 s (a grim title still counts as an edit)
        assertEquals(listOf("Comet", "Moon"), r.recentTitles)
    }
}
