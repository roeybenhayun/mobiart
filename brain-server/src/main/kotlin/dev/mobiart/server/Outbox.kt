package dev.mobiart.server

import dev.mobiart.core.Outbound
import kotlinx.coroutines.channels.Channel

/**
 * Per-connection send queue that never loses what matters to a slow phone.
 *
 * Snapshots (state, live, clock, gaze) are conflated: only the newest of each kind is kept, so a
 * phone that falls behind skips stale gaze frames but always ends up with the latest look. Events
 * are one-off, so they queue (bounded). [run] suspends on the real socket, so a slow reader slows
 * only its own outbox, never the brain or other phones.
 */
class Outbox(private val maxEvents: Int = 16) {
    private val lock = Any()
    private val latest = LinkedHashMap<String, String>()
    private val events = ArrayDeque<String>()
    private val wake = Channel<Unit>(Channel.CONFLATED)

    fun offer(message: Outbound, text: String) {
        synchronized(lock) {
            if (message is Outbound.Event) {
                events.addLast(text)
                while (events.size > maxEvents) events.removeFirst()
            } else {
                latest[kind(message)] = text
            }
        }
        wake.trySend(Unit)
    }

    /** Everything pending, snapshots first (state before the rest), then events in order. */
    fun drain(): List<String> = synchronized(lock) {
        val out = ORDER.mapNotNull { latest.remove(it) } + latest.values + events
        latest.clear()
        events.clear()
        out
    }

    /** Sends until the connection ends; [send] is the socket write and may suspend. */
    suspend fun run(send: suspend (String) -> Unit) {
        for (signal in wake) for (text in drain()) send(text)
    }

    fun close() = wake.close()

    private fun kind(m: Outbound) = when (m) {
        is Outbound.State -> "state"
        is Outbound.Live -> "live"
        is Outbound.Clock -> "clock"
        is Outbound.Gaze -> "gaze"
        is Outbound.Event -> "event"
    }

    private companion object {
        val ORDER = listOf("state", "live", "clock", "gaze")
    }
}
