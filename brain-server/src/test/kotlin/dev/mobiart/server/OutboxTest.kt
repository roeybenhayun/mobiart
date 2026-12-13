package dev.mobiart.server

import dev.mobiart.core.Outbound
import kotlin.test.Test
import kotlin.test.assertEquals

class OutboxTest {
    private fun Outbox.put(m: Outbound, tag: String) = offer(m, tag)
    private val gaze = Outbound.Gaze(0.0, 0.0, true)
    private val clock = Outbound.Clock("t")
    private val event = Outbound.Event("yawn")

    @Test
    fun `a phone that falls behind still gets the newest state`() {
        val box = Outbox()
        // a stalled reader while the brain keeps ticking: lots of gaze/clock, one look change in between
        repeat(200) { box.put(gaze, "gaze$it"); box.put(clock, "clock$it") }
        box.put(STATE, "state-new-look")
        repeat(200) { box.put(gaze, "gazeB$it") }

        val sent = box.drain()
        assertEquals(listOf("state-new-look", "clock199", "gazeB199"), sent)
    }

    @Test
    fun `newest snapshot of each kind wins, state goes first`() {
        val box = Outbox()
        box.put(gaze, "g1")
        box.put(STATE, "s1")
        box.put(STATE, "s2")
        assertEquals(listOf("s2", "g1"), box.drain())
        assertEquals(emptyList(), box.drain())
    }

    @Test
    fun `events are kept in order, bounded`() {
        val box = Outbox(maxEvents = 3)
        (1..5).forEach { box.put(event, "e$it") }
        box.put(STATE, "s")
        assertEquals(listOf("s", "e3", "e4", "e5"), box.drain())
    }

    private companion object {
        val STATE: Outbound = dev.mobiart.core.Brain(dev.mobiart.core.Settings()).state()
    }
}
