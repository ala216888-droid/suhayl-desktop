package com.suhaylai.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AppOpsManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/** الشاشة الرئيسية: محادثة سهيل (نفس محادثة الكبسولة) + الإعدادات */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private val main = Handler(Looper.getMainLooper())
    private val REQ_MIC = 11
    private val REQ_SPEECH = 12

    @SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        window.statusBarColor = Color.parseColor("#06080D")
        window.navigationBarColor = Color.parseColor("#06080D")
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#06080D"))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url.toString()
                if (u.startsWith("file:///android_asset/")) return false
                if (u.startsWith("https://") || u.startsWith("http://"))
                    try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))) } catch (e: Exception) { }
                return true
            }
        }
        web.addJavascriptInterface(Bridge(), "Android")
        web.loadUrl("file:///android_asset/www/index.html")
        setContentView(web)

        if (Store.flag(this, "bubble", false)) BubbleService.start(this)
        Reminders.channel(this)
        // إذن الإشعارات (أندرويد 13+) عشان التذكير يرن
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 13)
        handleIntent(intent)
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        setIntent(i)
        handleIntent(i)
    }

    private fun handleIntent(i: Intent?) {
        if (i?.getBooleanExtra("ask_mic", false) == true) askMic()
    }

    override fun onResume() {
        super.onResume()
        js("window.onResumeApp && window.onResumeApp()")
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        js("window.onBack ? window.onBack() : 0") // الواجهة تقرر
    }

    private fun js(code: String) = main.post { try { web.evaluateJavascript(code, null) } catch (e: Exception) { } }
    private fun q(s: String) = JSONObject.quote(s)

    private fun askMic() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS), REQ_MIC)
    }

    private fun usageGranted(): Boolean {
        val ao = getSystemService(AppOpsManager::class.java)
        val m = if (android.os.Build.VERSION.SDK_INT >= 29) ao.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), packageName)
        else @Suppress("DEPRECATION") ao.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), packageName)
        return m == AppOpsManager.MODE_ALLOWED
    }

    override fun onRequestPermissionsResult(rc: Int, p: Array<out String>, r: IntArray) {
        super.onRequestPermissionsResult(rc, p, r)
        // لو الكبسولة شغالة نعيد تشغيلها عشان تاخذ صلاحية الميكروفون
        if (BubbleService.instance != null && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
            BubbleService.restart(this)
        js("window.onPerms && window.onPerms()")
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(rc: Int, res: Int, data: Intent?) {
        super.onActivityResult(rc, res, data)
        if (rc == REQ_SPEECH) {
            val t = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() ?: ""
            js("window.onHeard && window.onHeard(${q(t)})")
        }
    }

    private var rec: SpeechRecognizer? = null

    /** نسمع داخل التطبيق (أوضح من نافذة قوقل وتطلع الكلمات وأنت تتكلم) */
    private fun startListen(attempt: Int) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            askMic(); js("window.onHeard && window.onHeard('')"); return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { fallbackIntent(); return }
        try { rec?.destroy() } catch (e: Exception) { }
        rec = Voice.recognizer(this, attempt).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(p: Bundle?) { js("window.onListen && window.onListen('أسمعك… تكلم')") }
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(v: Float) {}
                override fun onBufferReceived(b: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onError(e: Int) {
                    if (attempt < 2 && Voice.retryable(e)) { main.postDelayed({ startListen(attempt + 1) }, 250); return }
                    if (attempt >= 2 && e != SpeechRecognizer.ERROR_NO_MATCH && e != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) { fallbackIntent(); return }
                    js("window.onListenErr && window.onListenErr(${q(Voice.errText(e))})")
                }
                override fun onResults(r: Bundle?) {
                    val t = r?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
                    js("window.onHeard && window.onHeard(${q(t)})")
                }
                override fun onPartialResults(r: Bundle?) {
                    val t = r?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    if (!t.isNullOrBlank()) js("window.onListen && window.onListen(${q(t)})")
                }
                override fun onEvent(t: Int, b: Bundle?) {}
            })
            startListening(Voice.intent(attempt))
        }
    }

    /** آخر حل: نافذة قوقل للصوت */
    private fun fallbackIntent() {
        try {
            @Suppress("DEPRECATION")
            startActivityForResult(Voice.intent(0).putExtra(RecognizerIntent.EXTRA_PROMPT, "تكلم مع سهيل…"), REQ_SPEECH)
        } catch (e: Exception) {
            js("window.onListenErr && window.onListenErr(${q("جوالك ما فيه خدمة الصوت — ثبّت تطبيق Google من المتجر")})")
        }
    }

    override fun onDestroy() {
        try { rec?.destroy() } catch (e: Exception) { }
        super.onDestroy()
    }

    inner class Bridge {
        @JavascriptInterface fun history(): String = Store.history(this@MainActivity).toString()
        @JavascriptInterface fun clearHistory() = Store.clearHistory(this@MainActivity)
        @JavascriptInterface fun tasks(): String = Store.tasks(this@MainActivity).toString()
        @JavascriptInterface fun toggleTask(id: String) { Store.setDone(this@MainActivity, id, null) }
        @JavascriptInterface fun delTask(id: String) = Store.delTask(this@MainActivity, id)

        @JavascriptInterface fun ask(text: String) {
            val t = text.trim().take(4000)
            if (t.isEmpty()) return
            Thread {
                val reply = try {
                    Ai.ask(this@MainActivity, t, "app") { d -> js("window.onDoing && window.onDoing(${q(d)})") }
                } catch (e: Exception) { "⚠️ " + Ai.friendly(e) }
                js("window.onAnswer && window.onAnswer(${q(reply)})")
            }.start()
        }

        @JavascriptInterface fun listen() = main.post { startListen(0) }
        @JavascriptInterface fun stopListen() = main.post { try { rec?.stopListening() } catch (e: Exception) { } }

        @JavascriptInterface fun state(): String {
            val c = this@MainActivity
            return JSONObject()
                .put("bubble", BubbleService.instance != null)
                .put("overlay", Settings.canDrawOverlays(c))
                .put("mic", checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                .put("usage", usageGranted())
                .put("hands", Hands.on())
                .put("voice", Store.flag(c, "voice", true))
                .put("hasKey", Store.key(c).isNotBlank())
                .toString()
        }

        @JavascriptInterface fun setBubble(on: Boolean) = main.post {
            val c = this@MainActivity
            if (!on) { BubbleService.stop(c); js("window.onPerms && window.onPerms()"); return@post }
            if (!Settings.canDrawOverlays(c)) {
                Store.setFlag(c, "bubble", true)
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
                return@post
            }
            askMic()
            BubbleService.start(c)
            main.postDelayed({ js("window.onPerms && window.onPerms()") }, 400)
        }

        @JavascriptInterface fun openUsage() = main.post {
            try { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) } catch (e: Exception) { }
        }
        @JavascriptInterface fun openHands() = main.post {
            try { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) } catch (e: Exception) { }
        }
        @JavascriptInterface fun openAppInfo() = main.post {
            try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) } catch (e: Exception) { }
        }
        @JavascriptInterface fun askMicPerm() = main.post { askMic() }
        @JavascriptInterface fun setVoice(on: Boolean) = Store.setFlag(this@MainActivity, "voice", on)
        @JavascriptInterface fun setKey(k: String) = Store.setKey(this@MainActivity, k)
        @JavascriptInterface fun open(url: String) = main.post {
            if (url.startsWith("https://")) try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (e: Exception) { }
        }
        @JavascriptInterface fun speak(t: String) { BubbleService.instance?.say(t) }
        @JavascriptInterface fun exit() = main.post { moveTaskToBack(true) }
        @JavascriptInterface fun version(): String = try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (e: Exception) { "" }
    }
}
