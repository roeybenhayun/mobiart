package dev.mobiart.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.graphics.Typeface
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.ConnectivityManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.net.Inet4Address

/**
 * One screen, two faces: the setup wizard (pick a part, find the brain) and the art itself
 * (a full-screen WebView showing phone.html, or controller.html for the controller role).
 *
 * Setup can be skipped from adb: `am start -n dev.mobiart.app/.MainActivity --es role left --es brain 192.168.1.20:8080`.
 * Hold the top-left corner for 5 s to get back to setup.
 */
class MainActivity : Activity() {
    private lateinit var config: Config
    private val main = Handler(Looper.getMainLooper())
    private var discovery: Discovery? = null
    private var web: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        config = Config(this)
        // Draw behind the camera cut-out too, so the art (and the measure scene's edge line) covers
        // the whole lit screen. Without it Android leaves a black band where the camera sits.
        window.attributes = window.attributes.apply {
            layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        applyExtras()
        if (config.running && config.role != null) showArt() else showSetup()
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (applyExtras()) showArt()
    }

    /** Role/brain passed by adb; returns true if they complete a setup. */
    private fun applyExtras(): Boolean {
        val role = Role.of(intent?.getStringExtra("role")) ?: return false
        config.role = role
        intent?.getStringExtra("brain")?.let { config.brain = it }
        config.running = role.isBrain || config.brain != null
        return config.running
    }

    override fun onDestroy() {
        discovery?.stop()
        web?.destroy()
        super.onDestroy()
    }

    // ------------------------------------------------------------------ setup

    private var picked: Role? = null
    private lateinit var brainField: EditText
    private lateinit var brainStatus: TextView
    private lateinit var roleButtons: Map<Role, Button>
    private lateinit var companionBox: LinearLayout
    private lateinit var brainBox: LinearLayout

    private fun showSetup() {
        web?.destroy(); web = null
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        picked = config.role

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(32), dp(24), dp(32))
        }
        col.addView(text("MobiArt setup", 26f, bold = true))
        col.addView(text("1 · Which part is this phone?", 16f, bold = true).pad(top = 20))
        roleButtons = Role.entries.associateWith { r ->
            Button(this).apply {
                text = r.label
                isAllCaps = false
                setOnClickListener { pick(r) }
            }.also { col.addView(it, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)) }
        }

        brainBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        brainBox.addView(text("2 · This phone is the brain", 16f, bold = true).pad(top = 20))
        brainBox.addView(text("Other phones find it automatically. If they can't, type this address on them:\n${localIp() ?: "(no Wi-Fi?)"}:$BRAIN_PORT\n\nController on your own phone: http://${localIp() ?: "<ip>"}:$BRAIN_PORT/controller.html", 14f))
        brainBox.addView(Button(this).apply {
            text = "Test speaker"
            isAllCaps = false
            setOnClickListener { chime() }
        })
        col.addView(brainBox)

        companionBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        companionBox.addView(text("2 · Brain address", 16f, bold = true).pad(top = 20))
        brainStatus = text("Searching the Wi-Fi for the brain…", 14f)
        companionBox.addView(brainStatus)
        brainField = EditText(this).apply {
            hint = "192.168.1.20:$BRAIN_PORT"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setText(config.brain ?: "")
        }
        companionBox.addView(brainField)
        col.addView(companionBox)

        col.addView(Button(this).apply {
            text = "Start"
            setOnClickListener { finishSetup() }
        }.also { it.pad(top = 20) })

        setContentView(ScrollView(this).apply { addView(col) })
        showSystemBars()
        pick(picked)

        discovery?.stop()
        discovery = Discovery(this) { found ->
            brainStatus.text = "Found the brain at $found"
            if (brainField.text.isBlank() || brainField.text.toString() != found) brainField.setText(found)
        }.also { it.start() }
    }

    private fun pick(role: Role?) {
        picked = role
        roleButtons.forEach { (r, b) -> b.alpha = if (role == null || r == role) 1f else 0.45f; b.typeface = if (r == role) Typeface.DEFAULT_BOLD else Typeface.DEFAULT }
        brainBox.visibility = if (role?.isBrain == true) View.VISIBLE else View.GONE
        companionBox.visibility = if (role != null && !role.isBrain) View.VISIBLE else View.GONE
    }

    private fun finishSetup() {
        val role = picked ?: return toast("Pick a part first")
        if (!role.isBrain) {
            val addr = brainField.text.toString().trim().removePrefix("http://").trimEnd('/')
            if (addr.isEmpty()) return toast("Brain address needed")
            config.brain = if (':' in addr) addr else "$addr:$BRAIN_PORT"
        }
        config.role = role
        config.running = true
        discovery?.stop(); discovery = null
        showArt()
    }

    private fun chime() {
        val tg = ToneGenerator(AudioManager.STREAM_MUSIC, 90)
        tg.startTone(ToneGenerator.TONE_PROP_ACK, 600)
        main.postDelayed({ tg.release() }, 1000)
    }

    // ------------------------------------------------------------------ art

    @SuppressLint("SetJavaScriptEnabled")
    private fun showArt() {
        val role = config.role ?: return showSetup()
        if (role.isBrain) BrainService.start(this) else BrainService.stop(this)
        requestedOrientation = role.orientation
        if (role != Role.CONTROLLER) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        val view = web ?: WebView(this).also { web = it }
        view.setBackgroundColor(Color.BLACK)
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
        }
        view.clearCache(true)
        view.webViewClient = object : WebViewClient() {
            override fun onReceivedError(v: WebView, req: WebResourceRequest, err: WebResourceError) {
                if (req.isForMainFrame) waitForBrain()
            }

            /** The renderer was killed (low memory on small phones): rebuild instead of freezing or crashing. */
            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                android.util.Log.w("MobiArt", "renderer gone (crash=${detail.didCrash()}), rebuilding")
                if (web === v) web = null
                (v.parent as? ViewGroup)?.removeView(v)
                v.destroy()
                main.post { if (config.running) showArt() }
                return true
            }
        }
        setContentView(view)
        hideSystemBars()
        load()
        toast(role.label + if (role.isBrain) " · brain starting" else " · brain ${config.brain}")
    }

    private fun artUrl(): String {
        val role = config.role!!
        val host = if (role.isBrain) "127.0.0.1:$BRAIN_PORT" else config.brain
        return if (role == Role.CONTROLLER) "http://$host/controller.html" else "http://$host/phone.html?pos=${role.id}"
    }

    private fun load() = web?.loadUrl(artUrl())

    /** Brain not reachable (still starting, or its address changed): show a note, look again, retry. */
    private fun waitForBrain() {
        val v = web ?: return
        val note = if (config.role?.isBrain == true) "Starting the brain…" else "Waiting for the brain at ${config.brain}…"
        v.loadData("<body style='background:#000;color:#666;font:16px sans-serif;display:flex;align-items:center;justify-content:center;height:90vh'>${note}</body>", "text/html", "utf-8")
        if (config.role?.isBrain != true && discovery == null) {
            discovery = Discovery(this) { found -> config.brain = found }.also { it.start() }
        }
        main.removeCallbacksAndMessages(RETRY)
        main.postAtTime({ load() }, RETRY, android.os.SystemClock.uptimeMillis() + 3000)
    }

    // ------------------------------------------------------------------ hidden exit

    private var cornerDownAt = 0L

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (web != null) {
            val corner = ev.x < dp(80) && ev.y < dp(80)
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> if (corner) {
                    cornerDownAt = ev.eventTime
                    main.postAtTime({ toSetup() }, EXIT, android.os.SystemClock.uptimeMillis() + 5000)
                }
                MotionEvent.ACTION_MOVE -> if (!corner) main.removeCallbacksAndMessages(EXIT)
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> main.removeCallbacksAndMessages(EXIT)
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    @Deprecated("Back on the controller returns to setup; on art phones it does nothing.")
    override fun onBackPressed() {
        if (config.role == Role.CONTROLLER && web != null) toSetup()
    }

    private fun toSetup() {
        main.removeCallbacksAndMessages(RETRY)
        config.running = false
        showSetup()
    }

    // ------------------------------------------------------------------ helpers

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && web != null) hideSystemBars()
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            // Android 11–14 otherwise shrink the content by the (hidden) status bar's height, leaving a
            // black band at the top; Android 15+ is edge-to-edge already.
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        }
    }

    @Suppress("DEPRECATION")
    private fun showSystemBars() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(true)
            window.insetsController?.show(WindowInsets.Type.systemBars())
        }
        else window.decorView.systemUiVisibility = 0
    }

    private fun localIp(): String? {
        val cm = getSystemService(ConnectivityManager::class.java)
        val lp = cm.getLinkProperties(cm.activeNetwork) ?: return null
        return lp.linkAddresses.map { it.address }.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }?.hostAddress
    }

    private fun text(s: String, size: Float, bold: Boolean = false) = TextView(this).apply {
        text = s
        textSize = size
        setTextColor(Color.WHITE)
        if (bold) typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.START
    }

    private fun <T : View> T.pad(top: Int): T = apply { setPadding(paddingLeft, dp(top), paddingRight, paddingBottom) }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()

    private companion object {
        val RETRY = Any()
        val EXIT = Any()
    }
}
