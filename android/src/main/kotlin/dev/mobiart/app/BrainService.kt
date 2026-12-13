package dev.mobiart.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import dev.mobiart.server.BrainServer
import java.io.File

/**
 * Runs the brain (the same [BrainServer] as the desktop) on the bottom phone as a foreground
 * service, serves the bundled web art, and advertises itself on the LAN as `_mobiart._tcp`.
 */
class BrainService : Service() {
    private var server: BrainServer? = null
    private var nsd: NsdManager? = null
    private var registration: NsdManager.RegistrationListener? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        goForeground()
        if (server == null) {
            val web = File(filesDir, "web")
            extractAssets("web", web)
            val settings = File(filesDir, "settings.json")
            if (!settings.exists()) runCatching { assets.open("settings-default.json").use { i -> settings.outputStream().use { i.copyTo(it) } } }
            Thread {
                runCatching { BrainServer(web, settings, BRAIN_PORT).also { server = it }.start(wait = false) }
                    .onFailure { Log.e(TAG, "brain failed to start", it) }
            }.start()
            advertise()
            @Suppress("DEPRECATION")
            wifiLock = (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
                .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "mobiart:brain").apply { acquire() }
            wakeLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mobiart:brain").apply { acquire() }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        registration?.let { runCatching { nsd?.unregisterService(it) } }
        server?.stop()
        wifiLock?.release()
        wakeLock?.release()
        super.onDestroy()
    }

    private fun goForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("brain", "Brain", NotificationManager.IMPORTANCE_LOW))
        val n = Notification.Builder(this, "brain")
            .setContentTitle("MobiArt brain running")
            .setContentText("Serving the array on port $BRAIN_PORT")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, n)
    }

    private fun advertise() {
        val info = NsdServiceInfo().apply {
            serviceName = "MobiArt brain"
            serviceType = NSD_TYPE
            port = BRAIN_PORT
        }
        val listener = object : NsdManager.RegistrationListener {
            override fun onServiceRegistered(info: NsdServiceInfo) = Log.i(TAG, "advertised as ${info.serviceName}").let {}
            override fun onRegistrationFailed(info: NsdServiceInfo, code: Int) = Log.w(TAG, "advertise failed: $code").let {}
            override fun onServiceUnregistered(info: NsdServiceInfo) {}
            override fun onUnregistrationFailed(info: NsdServiceInfo, code: Int) {}
        }
        nsd = getSystemService(NsdManager::class.java)
        nsd?.registerService(info, NsdManager.PROTOCOL_DNS_SD, listener)
        registration = listener
    }

    /** Copies the bundled web art out of the APK so the server can serve it as plain files. */
    private fun extractAssets(path: String, to: File) {
        val children = assets.list(path).orEmpty()
        if (children.isEmpty()) {
            to.parentFile?.mkdirs()
            assets.open(path).use { i -> to.outputStream().use { i.copyTo(it) } }
            return
        }
        if (to.exists() && path == "web") to.deleteRecursively()
        to.mkdirs()
        for (c in children) extractAssets("$path/$c", File(to, c))
    }

    companion object {
        private const val TAG = "MobiArtBrain"

        fun start(context: Context) {
            context.startForegroundService(Intent(context, BrainService::class.java))
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, BrainService::class.java))
        }
    }
}
