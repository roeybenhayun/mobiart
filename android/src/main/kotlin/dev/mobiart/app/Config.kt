package dev.mobiart.app

import android.content.Context
import android.content.pm.ActivityInfo

/**
 * The parts this APK can play. `bottom` is also the brain; `controller` is the remote control.
 * [orientation] is how the device sits in the holder and must match `orientation` in
 * web/js/holder/params.js (the left ear is mounted upside down so its buttons face outward).
 */
enum class Role(val id: String, val label: String, val orientation: Int) {
    TOP("top", "Top · hair", ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE),
    LEFT("left", "Left ear", ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT),
    CENTER("center", "Center · eyes", ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE),
    RIGHT("right", "Right ear", ActivityInfo.SCREEN_ORIENTATION_PORTRAIT),
    BOTTOM("bottom", "Bottom · mouth + brain", ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE),
    CONTROLLER("controller", "Controller", ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);

    val isBrain get() = this == BOTTOM

    companion object {
        fun of(id: String?) = entries.firstOrNull { it.id == id }
    }
}

const val BRAIN_PORT = 8080
const val NSD_TYPE = "_mobiart._tcp."

/** What this phone remembers between launches. */
class Config(context: Context) {
    private val prefs = context.getSharedPreferences("mobiart", Context.MODE_PRIVATE)

    var role: Role?
        get() = Role.of(prefs.getString("role", null))
        set(v) = prefs.edit().putString("role", v?.id).apply()

    /** host:port of the brain, as last found or typed. */
    var brain: String?
        get() = prefs.getString("brain", null)
        set(v) = prefs.edit().putString("brain", v).apply()

    /** True once setup was completed, so a reboot goes straight to the art. */
    var running: Boolean
        get() = prefs.getBoolean("running", false)
        set(v) = prefs.edit().putBoolean("running", v).apply()
}
