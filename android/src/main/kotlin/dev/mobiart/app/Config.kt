package dev.mobiart.app

import android.content.Context

/** The parts this APK can play. `bottom` is also the brain; `controller` is the remote control. */
enum class Role(val id: String, val label: String) {
    TOP("top", "Top · hair"),
    LEFT("left", "Left ear"),
    CENTER("center", "Center · eyes"),
    RIGHT("right", "Right ear"),
    BOTTOM("bottom", "Bottom · mouth + brain"),
    CONTROLLER("controller", "Controller");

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
