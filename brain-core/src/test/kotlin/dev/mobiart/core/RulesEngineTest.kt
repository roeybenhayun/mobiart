package dev.mobiart.core

import java.time.LocalDateTime
import kotlin.test.Test
import kotlin.test.assertEquals

class RulesEngineTest {
    private val base = Look("face", "cartoon", Moods.NEUTRAL)
    private val parts = DayParts()

    // 2026-12-09 is a Wednesday, 2026-12-12 a Saturday.
    private fun eval(time: String, weather: Weather = Weather("cloudy", 15.0), present: Boolean = true) =
        RulesEngine.evaluate(base, DefaultRules.rules, parts, RuleInputs(LocalDateTime.parse(time), weather, present))

    @Test fun `weekday cloudy afternoon keeps the base look`() {
        assertEquals(base, eval("2026-12-09T14:00").look)
    }

    @Test fun `weekend switches to pixel`() {
        assertEquals("pixel", eval("2026-12-12T14:00").look.theme)
    }

    @Test fun `evening glows neon and night is sleepy`() {
        assertEquals(Look("face", "neon", Moods.NEUTRAL), eval("2026-12-09T19:00").look)
        assertEquals(Look("face", "neon", Moods.SLEEPY), eval("2026-12-09T23:30").look)
        assertEquals(Look("face", "neon", Moods.SLEEPY), eval("2026-12-09T03:00").look)
    }

    @Test fun `sunny morning is happy, but not at night`() {
        assertEquals(Moods.HAPPY, eval("2026-12-09T08:00", Weather("clear", 20.0)).look.mood)
        assertEquals(Moods.SLEEPY, eval("2026-12-09T23:00", Weather("clear", 20.0)).look.mood)
    }

    @Test fun `rain and cold set the mood, later rules win`() {
        assertEquals(Moods.RAINY, eval("2026-12-09T14:00", Weather("rain", 12.0)).look.mood)
        assertEquals(Moods.COLD, eval("2026-12-09T14:00", Weather("rain", 3.0)).look.mood)
    }

    @Test fun `unknown temperature never matches temperature rules`() {
        assertEquals(Moods.NEUTRAL, eval("2026-12-09T14:00", Weather("cloudy", null)).look.mood)
    }

    @Test fun `absence by day switches to the casual dashboard`() {
        val r = eval("2026-12-12T08:20", Weather("clear", 20.0), present = false)
        assertEquals(Look(Scenes.CASUAL, "pixel", Moods.HAPPY), r.look)
        assertEquals(listOf("weekend is pixel", "sunny daytime", "nobody around: dashboard"), r.matched)
    }

    @Test fun `absence at the top of the hour shows the world scene, but not at night`() {
        assertEquals(Scenes.WORLD, eval("2026-12-09T14:03", present = false).look.scene)
        assertEquals(Scenes.CASUAL, eval("2026-12-09T14:05", present = false).look.scene)
        assertEquals(Look(Scenes.CASUAL, "neon", Moods.ASLEEP), eval("2026-12-09T23:02", present = false).look)
    }

    @Test fun `someone present always gets the face`() {
        assertEquals(Scenes.FACE, eval("2026-12-09T14:03", present = true).look.scene)
    }

    @Test fun `time of day boundaries follow day parts`() {
        assertEquals("night", TimeOfDay.of(5, parts))
        assertEquals("morning", TimeOfDay.of(6, parts))
        assertEquals("day", TimeOfDay.of(11, parts))
        assertEquals("evening", TimeOfDay.of(17, parts))
        assertEquals("night", TimeOfDay.of(22, parts))
    }

    @Test fun `wmo codes map to conditions`() {
        assertEquals("clear", WmoCodes.condition(0))
        assertEquals("rain", WmoCodes.condition(61))
        assertEquals("rain", WmoCodes.condition(81))
        assertEquals("snow", WmoCodes.condition(73))
        assertEquals("storm", WmoCodes.condition(95))
        assertEquals("fog", WmoCodes.condition(45))
    }
}
