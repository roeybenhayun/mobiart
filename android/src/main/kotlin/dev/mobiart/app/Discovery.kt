package dev.mobiart.app

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Handler
import android.os.Looper
import android.util.Log

/** Finds the brain on the LAN via mDNS (`_mobiart._tcp`) and reports its host:port on the main thread. */
class Discovery(context: Context, private val onFound: (String) -> Unit) {
    private val nsd = context.getSystemService(NsdManager::class.java)
    private val main = Handler(Looper.getMainLooper())
    @Suppress("DEPRECATION")
    private val multicast = (context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
        .createMulticastLock("mobiart:discovery").apply { setReferenceCounted(false) }
    private var listener: NsdManager.DiscoveryListener? = null

    fun start() {
        if (listener != null) return
        multicast.acquire()
        val l = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(type: String) {}
            override fun onDiscoveryStopped(type: String) {}
            override fun onStartDiscoveryFailed(type: String, code: Int) = Log.w(TAG, "discovery failed: $code").let {}
            override fun onStopDiscoveryFailed(type: String, code: Int) {}
            override fun onServiceLost(info: NsdServiceInfo) {}
            override fun onServiceFound(info: NsdServiceInfo) {
                @Suppress("DEPRECATION")
                nsd.resolveService(info, object : NsdManager.ResolveListener {
                    override fun onResolveFailed(info: NsdServiceInfo, code: Int) = Log.w(TAG, "resolve failed: $code").let {}
                    override fun onServiceResolved(info: NsdServiceInfo) {
                        @Suppress("DEPRECATION")
                        val host = info.host?.hostAddress ?: return
                        if (host.contains(':')) return // prefer IPv4; the IPv6 answer usually comes too
                        main.post { onFound("$host:${info.port}") }
                    }
                })
            }
        }
        listener = l
        nsd.discoverServices(NSD_TYPE, NsdManager.PROTOCOL_DNS_SD, l)
    }

    fun stop() {
        listener?.let { runCatching { nsd.stopServiceDiscovery(it) } }
        listener = null
        multicast.release()
    }

    private companion object {
        const val TAG = "MobiArtDiscovery"
    }
}
