package dev.mobiart.server

import java.io.File

/**
 * Desktop brain for local testing: `./gradlew :brain-server:run --args="--port=8080"`.
 * Options: --port=8080  --web=web  --settings=data/settings.json
 */
fun main(args: Array<String>) {
    val opts = args.mapNotNull { a -> a.removePrefix("--").split("=", limit = 2).takeIf { it.size == 2 } }
        .associate { (k, v) -> k to v }
    val port = opts["port"]?.toInt() ?: 8080
    val web = File(opts["web"] ?: "web")
    require(web.isDirectory) { "web root not found: ${web.absolutePath}" }
    println("MobiArt brain on http://localhost:$port  (simulator: /simulator.html, controller: /controller.html)")
    BrainServer(web, File(opts["settings"] ?: "data/settings.json"), port).start(wait = true)
}
