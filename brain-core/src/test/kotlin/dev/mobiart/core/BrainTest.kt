package dev.mobiart.core

import java.time.LocalDateTime
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class BrainTest {
    private var ms = 0L
    private var wall = LocalDateTime.parse("2026-12-09T14:20") // Wednesday afternoon, outside the on-the-hour world slot

    private fun brain(settings: Settings = Settings()) =
        Brain(settings, millis = { ms }, localNow = { wall }).also { it.onLiveWeather(Weather("cloudy", 15.0)) }

    private fun List<Outbound>.events() = filterIsInstance<Outbound.Event>().map { it.name }
    private fun List<Outbound>.state() = filterIsInstance<Outbound.State>().lastOrNull()
    private fun List<Outbound>.gaze() = filterIsInstance<Outbound.Gaze>().lastOrNull()

    private fun Brain.see(u: Double) =
        onMessage(Inbound.Detections(Position.CENTER, listOf(Box(u - 0.1, 0.35, 0.2, 0.3))))

    @Test fun `first tick broadcasts state, unchanged ticks are quiet`() {
        val b = brain()
        assertEquals(Look("face", "cartoon", Moods.NEUTRAL), assertNotNull(b.tick().state()).look)
        ms += 50
        assertNull(b.tick().state())
    }

    @Test fun `manual override wins until it expires`() {
        val b = brain()
        b.tick()
        b.onMessage(Inbound.SetOverride(LookPatch(theme = "realistic"), durationMinutes = 1))
        val s = assertNotNull(b.tick().state())
        assertEquals("realistic", s.look.theme)
        assertEquals("cartoon", s.autoLook.theme)
        assertEquals(60L, s.override?.remainingSeconds)

        ms += 60_000
        val out = b.tick()
        assertEquals("cartoon", assertNotNull(out.state()).look.theme)
        assertNull(out.state()?.override)
        assertEquals(listOf(Events.WHOOSH), out.events())
    }

    @Test fun `override without duration lasts until released`() {
        val b = brain()
        b.onMessage(Inbound.SetOverride(LookPatch(mood = Moods.HAPPY)))
        b.tick()
        ms += 24 * 3_600_000L
        assertEquals(Moods.HAPPY, b.state().look.mood) // a manual mood beats sleep
        b.onMessage(Inbound.ReleaseOverride)
        assertEquals(Scenes.CASUAL, assertNotNull(b.tick().state()).look.scene) // nobody seen for a day
    }

    @Test fun `by day, nobody around switches to the dashboard and someone arriving brings the face back`() {
        val b = brain(Settings(sleepAfterSeconds = 10))
        b.tick()
        ms += 10_000
        val away = b.tick()
        assertEquals(Look(Scenes.CASUAL, "cartoon", Moods.NEUTRAL), assertNotNull(away.state()).look)
        assertEquals(listOf(Events.WHOOSH), away.events())

        ms += 1_000
        b.see(0.5)
        val back = b.tick()
        assertEquals(Scenes.FACE, assertNotNull(back.state()).look.scene)
        assertEquals(listOf(Events.WHOOSH), back.events()) // the scene change, no extra "hmm"
    }

    @Test fun `at night it falls asleep after nobody is seen, yawns, and wakes when someone arrives`() {
        wall = LocalDateTime.parse("2026-12-09T23:00")
        val b = brain(Settings(sleepAfterSeconds = 10))
        b.tick()
        ms += 9_000
        assertFalse(b.tick().events().contains(Events.YAWN))
        ms += 1_000
        val sleeping = b.tick()
        assertEquals(Look(Scenes.CASUAL, "neon", Moods.ASLEEP), assertNotNull(sleeping.state()).look)
        assertEquals(listOf(Events.YAWN), sleeping.events())

        ms += 5_000
        b.see(0.5)
        val woke = b.tick()
        assertEquals(Look(Scenes.FACE, "neon", Moods.SLEEPY), assertNotNull(woke.state()).look)
        assertEquals(listOf(Events.WAKE), woke.events()) // no "hmm" on top of waking up
        assertTrue(assertNotNull(woke.gaze()).tracking)
    }

    @Test fun `clock is broadcast once a second with the simulated time`() {
        val b = brain()
        b.onMessage(Inbound.SimTime("2026-12-12T23:59:59"))
        assertEquals(listOf("2026-12-12T23:59:59.000"), b.tick().filterIsInstance<Outbound.Clock>().map { it.localTime })
        ms += 500
        assertEquals(emptyList(), b.tick().filterIsInstance<Outbound.Clock>())
        ms += 500
        assertEquals(listOf("2026-12-13T00:00:00.000"), b.tick().filterIsInstance<Outbound.Clock>().map { it.localTime })
    }

    @Test fun `ticker lists your messages before on-this-day items, and forecast is passed through`() {
        val b = brain(Settings(tickerMessages = listOf("hello from the controller")))
        b.onOnThisDay(listOf("1901: first transatlantic radio signal"))
        val f = Forecast(listOf(HourForecast("2026-12-09T15:00", 14.0, 30, "rain")), DayInfo("2026-12-09T06:30", "2026-12-09T16:40"))
        b.onForecast(f)
        val s = assertNotNull(b.tick().state())
        assertEquals(listOf("hello from the controller", "1901: first transatlantic radio signal"), s.ticker)
        assertEquals(f, s.forecast)
    }

    @Test fun `live data is broadcast once per change`() {
        val b = brain()
        b.tick()
        b.onLive { it.copy(people = PeopleInSpace(10, listOf("A"))) }
        assertEquals(10, b.tick().filterIsInstance<Outbound.Live>().single().live.people?.count)
        ms += 50
        assertEquals(emptyList(), b.tick().filterIsInstance<Outbound.Live>())
        b.onLive { it.copy(people = PeopleInSpace(10, listOf("A"))) } // same value: no broadcast
        assertEquals(emptyList(), b.tick().filterIsInstance<Outbound.Live>())
    }

    @Test fun `rules can be reset to the defaults`() {
        val b = brain(Settings(rules = emptyList()))
        b.onMessage(Inbound.ResetRules)
        assertEquals(DefaultRules.rules, b.settings.rules)
    }

    @Test fun `someone arriving while awake makes it go hmm once`() {
        val b = brain()
        b.tick()
        ms += 20_000
        b.see(0.5)
        assertEquals(listOf(Events.HMM), b.tick().events())
        ms += 50
        b.see(0.5)
        assertEquals(emptyList(), b.tick().events())
    }

    @Test fun `gaze is smoothed toward the target and released after losing the person`() {
        val b = brain()
        b.tick()
        val c = GazeFusion.mount(Position.CENTER).first // the eye camera's offset from the face centre
        b.see(0.5) // target x = c
        assertEquals(c, assertNotNull(b.tick().gaze()).x, 1e-9)
        ms += 50
        b.see(0.75) // target x = c + 0.5, smoothing moves 35% of the way
        assertEquals(c + 0.175, assertNotNull(b.tick().gaze()).x, 1e-9)

        ms += 5_000
        val lost = assertNotNull(b.tick().gaze())
        assertFalse(lost.tracking)
        ms += 50
        assertNull(b.tick().gaze())
    }

    @Test fun `simulated time and weather drive the rules`() {
        val b = brain()
        b.onMessage(Inbound.SimTime("2026-12-12T23:00"))
        b.onMessage(Inbound.SimWeather(Weather("rain", 12.0)))
        val s = assertNotNull(b.tick().state())
        assertEquals(Look("face", "neon", Moods.RAINY), s.look) // someone was seen at startup
        assertTrue(s.inputs.simulatedTime && s.inputs.simulatedWeather)
        assertEquals("sat", s.inputs.dayOfWeek)
        assertEquals("night", s.inputs.timeOfDay)

        ms += 120_000 // simulated clock keeps running
        assertEquals("2026-12-12 23:02", b.state().inputs.clock)

        b.onMessage(Inbound.SimTime(null))
        b.onMessage(Inbound.SimWeather(null))
        assertEquals(Look("face", "cartoon", Moods.NEUTRAL), b.state().look)
    }

    @Test fun `settings updates take effect`() {
        val b = brain()
        b.onMessage(Inbound.UpdateSettings(Settings(base = Look("face", "realistic", Moods.NEUTRAL), rules = emptyList())))
        assertEquals("realistic", assertNotNull(b.tick().state()).look.theme)
    }

    @Test fun `play sound is echoed as an event`() {
        assertEquals(listOf(Events.YAWN), brain().onMessage(Inbound.PlaySound(Events.YAWN)).events())
    }

    @Test fun `protocol round-trips through json with a type discriminator`() {
        val json = """{"type":"detections","position":"left","boxes":[{"x":0.1,"y":0.2,"w":0.3,"h":0.4}]}"""
        val msg = WireJson.decodeFromString<Inbound>(json)
        assertEquals(Inbound.Detections(Position.LEFT, listOf(Box(0.1, 0.2, 0.3, 0.4))), msg)

        val out: Outbound = Outbound.Gaze(0.1, -0.2, true)
        assertEquals("""{"type":"gaze","x":0.1,"y":-0.2,"tracking":true}""", WireJson.encodeToString(out))
        assertEquals(Inbound.ReleaseOverride, WireJson.decodeFromString<Inbound>("""{"type":"releaseOverride"}"""))
    }
}
