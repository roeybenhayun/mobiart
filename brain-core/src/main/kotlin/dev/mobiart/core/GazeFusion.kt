package dev.mobiart.core

import kotlin.math.abs

/** A fused target in shared room space, roughly -1..1 on both axes as seen from the eyes. */
data class GazeTarget(val x: Double, val y: Double)

/**
 * Fuses person boxes from all array cameras into a single gaze target.
 *
 * Each camera's mirrored image coordinates are mapped into room space using where the camera sits
 * in the array ([mount]) plus manual calibration. Detections of the same person from several
 * cameras are merged; the target sticks to the person it is already following unless someone
 * clearly closer (bigger box) appears.
 */
class GazeFusion(
    private val staleMs: Long = 600,
    private val holdMs: Long = 1200,
    private val switchRatio: Double = 1.6,
) {
    private data class Frame(val atMs: Long, val boxes: List<Box>)
    private data class Cluster(var x: Double, var y: Double, var size: Double, var weight: Double)

    private val latest = mutableMapOf<Position, Frame>()
    private var current: GazeTarget? = null
    private var lastSeenMs = Long.MIN_VALUE

    fun update(position: Position, boxes: List<Box>, nowMs: Long) {
        latest[position] = Frame(nowMs, boxes)
    }

    /** Returns the target, or null when nobody has been seen for longer than the hold time. */
    fun compute(nowMs: Long, cameras: Map<Position, CameraCalib>): GazeTarget? {
        val clusters = cluster(candidates(nowMs, cameras))
        if (clusters.isEmpty()) {
            if (current != null && nowMs - lastSeenMs > holdMs) current = null
            return current
        }
        val chosen = choose(clusters)
        lastSeenMs = nowMs
        return GazeTarget(chosen.x.coerceIn(-1.0, 1.0), chosen.y.coerceIn(-1.0, 1.0)).also { current = it }
    }

    /** True when at least one fresh detection exists right now (no hold). */
    fun seesSomeone(nowMs: Long, cameras: Map<Position, CameraCalib>) = candidates(nowMs, cameras).isNotEmpty()

    private fun candidates(nowMs: Long, cameras: Map<Position, CameraCalib>): List<Cluster> =
        latest.flatMap { (pos, frame) ->
            val cal = cameras[pos] ?: CameraCalib()
            if (!cal.enabled || nowMs - frame.atMs > staleMs) return@flatMap emptyList()
            val (mx, my) = mount(pos)
            frame.boxes.map { b ->
                val u = b.x + b.w / 2
                val v = b.y + b.h / 2
                Cluster(
                    x = mx + cal.offsetX + cal.gainX * (2 * u - 1),
                    y = my + cal.offsetY + cal.gainY * (2 * v - 1),
                    size = b.h,
                    weight = b.h * b.score,
                )
            }
        }

    private fun cluster(cands: List<Cluster>): List<Cluster> {
        val out = mutableListOf<Cluster>()
        for (c in cands.sortedByDescending { it.size }) {
            val home = out.firstOrNull { abs(it.x - c.x) < 0.3 && abs(it.y - c.y) < 0.4 }
            if (home == null) {
                out += c.copy()
            } else {
                val w = home.weight + c.weight
                if (w > 0) {
                    home.x = (home.x * home.weight + c.x * c.weight) / w
                    home.y = (home.y * home.weight + c.y * c.weight) / w
                }
                home.weight = w
                home.size = maxOf(home.size, c.size)
            }
        }
        return out
    }

    private fun choose(clusters: List<Cluster>): Cluster {
        val largest = clusters.maxBy { it.size }
        val cur = current ?: return largest
        val nearest = clusters.minBy { abs(it.x - cur.x) + abs(it.y - cur.y) }
        return if (largest.size > nearest.size * switchRatio) largest else nearest
    }

    companion object {
        /**
         * Where each camera sits relative to the eyes, in room units (half the wall width), from the
         * holder geometry: web/js/holder/geometry.js mountsFromHolder(). Only horizontal offsets.
         * tools/holder/test/layout.test.mjs fails if these drift from the JS values.
         */
        fun mount(pos: Position): Pair<Double, Double> = when (pos) {
            Position.CENTER -> -0.56 to 0.0
            Position.LEFT -> -0.84 to 0.0
            Position.RIGHT -> 0.71 to 0.0
            Position.TOP -> -0.34 to 0.0
            Position.BOTTOM -> -0.35 to 0.0
        }
    }
}
