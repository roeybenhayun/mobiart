package dev.mobiart.server

import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Minimal HTTP GET on HttpURLConnection, which exists on both the desktop JVM and Android
 * (java.net.http.HttpClient does not exist on Android). Follows redirects, sends our User-Agent.
 */
object Http {
    const val UA = "MobiArt/0.1 (home art installation)"

    fun open(url: String, headers: Map<String, String> = emptyMap(), readTimeoutMs: Int = 20_000): InputStream {
        var target = url
        repeat(5) {
            val c = URL(target).openConnection() as HttpURLConnection
            c.connectTimeout = 10_000
            c.readTimeout = readTimeoutMs
            c.instanceFollowRedirects = false
            c.setRequestProperty("User-Agent", UA)
            headers.forEach { (k, v) -> c.setRequestProperty(k, v) }
            val code = c.responseCode
            if (code in 300..399) {
                val loc = c.getHeaderField("Location") ?: error("redirect without Location from $target")
                c.disconnect()
                target = URL(URL(target), loc).toString()
                return@repeat
            }
            if (code != 200) {
                c.disconnect()
                error("HTTP $code from $target")
            }
            return c.inputStream
        }
        error("too many redirects from $url")
    }

    fun bytes(url: String, headers: Map<String, String> = emptyMap()): ByteArray = open(url, headers).use { it.readBytes() }

    fun text(url: String, headers: Map<String, String> = emptyMap()): String = bytes(url, headers).toString(Charsets.UTF_8)
}
