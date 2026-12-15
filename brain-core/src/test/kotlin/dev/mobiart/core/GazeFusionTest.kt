package dev.mobiart.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class GazeFusionTest {
    private val cams = Position.entries.associateWith { CameraCalib() }
    private val c = GazeFusion.mount(Position.CENTER).first // the eye camera sits left of the face centre

    /** A person box centered at (u, v) in a camera image, with height h. */
    private fun person(u: Double, v: Double = 0.5, h: Double = 0.3) = Box(u - 0.1, v - h / 2, 0.2, h)

    @Test fun `center camera maps image position to gaze`() {
        val f = GazeFusion()
        f.update(Position.CENTER, listOf(person(0.75)), 0)
        val t = assertNotNull(f.compute(0, cams))
        assertEquals(c + 0.5, t.x, 1e-9)
        assertEquals(0.0, t.y, 1e-9)
    }

    @Test fun `ear cameras are offset by their mount position`() {
        val f = GazeFusion()
        f.update(Position.RIGHT, listOf(person(0.5)), 0)
        assertEquals(0.71, assertNotNull(f.compute(0, cams)).x, 1e-9)
    }

    @Test fun `same person seen by two cameras is merged`() {
        val f = GazeFusion()
        val x = 0.3
        f.update(Position.CENTER, listOf(person(0.5 + (x - c) / 2)), 0)
        f.update(Position.RIGHT, listOf(person(0.5 + (x - 0.71) / 2)), 0)
        f.update(Position.LEFT, listOf(person(0.1, h = 0.1)), 0) // x = -1.64 -> separate, smaller
        assertEquals(x, assertNotNull(f.compute(0, cams)).x, 1e-9)
    }

    @Test fun `sticks with the current person unless someone much closer appears`() {
        val f = GazeFusion()
        f.update(Position.CENTER, listOf(person(0.2, h = 0.3)), 0)
        val first = assertNotNull(f.compute(0, cams)).x

        f.update(Position.CENTER, listOf(person(0.2, h = 0.3), person(0.8, h = 0.4)), 100)
        assertEquals(first, assertNotNull(f.compute(100, cams)).x, 1e-9)

        f.update(Position.CENTER, listOf(person(0.2, h = 0.3), person(0.8, h = 0.6)), 200)
        assertTrue(assertNotNull(f.compute(200, cams)).x > 0)
    }

    @Test fun `holds the last target briefly, then lets go`() {
        val f = GazeFusion(staleMs = 600, holdMs = 1200)
        f.update(Position.CENTER, listOf(person(0.75)), 0)
        assertNotNull(f.compute(0, cams))
        assertNotNull(f.compute(1000, cams)) // stale but held
        assertNull(f.compute(2000, cams))
    }

    @Test fun `disabled cameras and empty frames are ignored`() {
        val f = GazeFusion()
        f.update(Position.LEFT, listOf(person(0.5)), 0)
        assertNull(f.compute(0, cams + (Position.LEFT to CameraCalib(enabled = false))))
        f.update(Position.LEFT, emptyList(), 0)
        assertNull(f.compute(0, cams))
    }

    @Test fun `calibration offset and gain apply`() {
        val f = GazeFusion()
        f.update(Position.CENTER, listOf(person(0.75)), 0)
        val c = cams + (Position.CENTER to CameraCalib(offsetX = 0.1, gainX = 0.5))
        assertEquals(this.c + 0.35, assertNotNull(f.compute(0, c)).x, 1e-9)
    }
}
