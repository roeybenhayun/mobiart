package dev.mobiart.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** After a reboot (or an app update), resume the part this phone was playing. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val config = Config(context)
        // The controller usually lives on a personal phone: never take it over on boot.
        if (!config.running || config.role == Role.CONTROLLER) return
        if (config.role?.isBrain == true) BrainService.start(context)
        // Starting an activity from the background needs "display over other apps" on Android 10+;
        // tools/deploy.sh grants it.
        context.startActivity(Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
