package com.suhaylai.app

import android.Manifest
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.text.TextUtils
import android.util.TypedValue
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale

/**
 * الكبسولة العائمة: شكل أسود صغير فوق الشاشة (مثل الجزيرة) فيه وجه سهيل.
 * ضغطة = يسمعك ويرد بالصوت · ضغطتين = يفتح التطبيق على نفس المحادثة · ضغط مطوّل = تسحبه لمكان ثاني
 */
class BubbleService : Service() {

    companion object {
        var instance: BubbleService? = null
        private const val CH = "bubble"
        private const val NID = 7

        fun start(c: Context) {
            if (!Settings.canDrawOverlays(c)) return
            Store.setFlag(c, "bubble", true)
            c.startForegroundService(Intent(c, BubbleService::class.java))
        }

        /** نعيد تشغيلها (مثلاً بعد ما يسمح بالميكروفون) */
        fun restart(c: Context) {
            if (instance == null) { start(c); return }
            c.stopService(Intent(c, BubbleService::class.java))
            Handler(Looper.getMainLooper()).postDelayed({ start(c) }, 300)
        }

        fun stop(c: Context) {
            Store.setFlag(c, "bubble", false)
            c.stopService(Intent(c, BubbleService::class.java))
        }
    }

    private val main = Handler(Looper.getMainLooper())
    private lateinit var wm: WindowManager
    private lateinit var root: LinearLayout
    private lateinit var face: ImageView
    private lateinit var label: TextView
    private lateinit var lp: WindowManager.LayoutParams
    private lateinit var bg: GradientDrawable
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var rec: SpeechRecognizer? = null
    private var anim: ValueAnimator? = null
    private var busy = false
    private var listening = false
    private val collapse = Runnable { setState("idle", null) }

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics).toInt()

    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        goForeground()
        wm = getSystemService(WindowManager::class.java)
        buildView()
        tts = TextToSpeech(this) { st ->
            if (st == TextToSpeech.SUCCESS) {
                val r = tts?.setLanguage(Locale("ar")) ?: TextToSpeech.LANG_NOT_SUPPORTED
                ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) { main.postDelayed(collapse, 1500) }
                    @Deprecated("Deprecated in Java")
                    override fun onError(id: String?) { main.postDelayed(collapse, 1500) }
                })
            }
        }
    }

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        if (i?.action == "stop") { stop(this); return START_NOT_STICKY }
        return START_STICKY
    }

    override fun onDestroy() {
        instance = null
        main.removeCallbacksAndMessages(null)
        anim?.cancel()
        try { rec?.destroy() } catch (e: Exception) { }
        try { tts?.stop(); tts?.shutdown() } catch (e: Exception) { }
        try { wm.removeView(root) } catch (e: Exception) { }
        super.onDestroy()
    }

    // ===== الإشعار الدائم (أندرويد يطلبه لأي شي يشتغل فوق) =====
    private fun goForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(NotificationChannel(CH, "كبسولة سهيل", NotificationManager.IMPORTANCE_MIN))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE)
        val stopPi = PendingIntent.getService(this, 1, Intent(this, BubbleService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, CH)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("سهيل فوق ✦")
            .setContentText("اضغط الكبسولة وتكلم · ضغطتين تفتح المحادثة")
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, "إخفاء الكبسولة", stopPi).build())
            .setOngoing(true)
            .build()
        // نوع «ميكروفون» ضروري في أندرويد 11+ عشان يقدر يسمعك وأنت في تطبيق ثاني
        val mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        try {
            when {
                Build.VERSION.SDK_INT >= 34 -> startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or
                    (if (mic) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0))
                Build.VERSION.SDK_INT >= 30 && mic -> startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
                else -> startForeground(NID, n)
            }
        } catch (e: Exception) {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(NID, n)
        }
    }

    // ===== الشكل =====
    private fun buildView() {
        bg = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(40f).toFloat()
            setColor(Color.BLACK)
            setStroke(dp(1f), Color.parseColor("#552DD4BF"))
        }
        root = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            background = bg
            setPadding(dp(6f), dp(4f), dp(12f), dp(4f))
            elevation = dp(6f).toFloat()
        }
        face = ImageView(this).apply {
            try { assets.open("www/mascot/avatar.webp").use { setImageBitmap(BitmapFactory.decodeStream(it)) } } catch (e: Exception) { }
            scaleType = ImageView.ScaleType.CENTER_CROP
        }
        root.addView(face, LinearLayout.LayoutParams(dp(28f), dp(28f)))
        label = TextView(this).apply {
            setTextColor(Color.parseColor("#E6FFFA"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            text = "سهيل"
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            textDirection = View.TEXT_DIRECTION_RTL
            setPadding(dp(8f), 0, dp(2f), 0)
        }
        root.addView(label, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT))

        lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            x = Store.int(this@BubbleService, "bx", 0)
            y = Store.int(this@BubbleService, "by", dp(8f))
        }

        var dragging = false
        var downX = 0f; var downY = 0f; var sx = 0; var sy = 0
        val gd = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
            override fun onDown(e: MotionEvent): Boolean = true
            override fun onSingleTapConfirmed(e: MotionEvent): Boolean { tap(); return true }
            override fun onDoubleTap(e: MotionEvent): Boolean { openApp(); return true }
            override fun onLongPress(e: MotionEvent) { dragging = true; buzz() }
        })
        root.setOnTouchListener { _, ev ->
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> { downX = ev.rawX; downY = ev.rawY; sx = lp.x; sy = lp.y }
                MotionEvent.ACTION_MOVE -> if (dragging) {
                    lp.x = sx + (ev.rawX - downX).toInt()
                    lp.y = (sy + (ev.rawY - downY).toInt()).coerceAtLeast(0)
                    try { wm.updateViewLayout(root, lp) } catch (e: Exception) { }
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (dragging) {
                    dragging = false
                    Store.setInt(this, "bx", lp.x); Store.setInt(this, "by", lp.y)
                }
            }
            if (!dragging) gd.onTouchEvent(ev)
            true
        }
        wm.addView(root, lp)
        setState("idle", null)
    }

    /** الحالات: idle (صغيرة) · listen · think · talk · show */
    private fun setState(s: String, text: String?) {
        main.removeCallbacks(collapse)
        anim?.cancel(); face.scaleX = 1f; face.scaleY = 1f; face.rotation = 0f; face.translationY = 0f
        val maxW = (resources.displayMetrics.widthPixels * 0.86).toInt()
        when (s) {
            "idle" -> {
                label.maxLines = 1; label.text = "سهيل"; label.maxWidth = dp(120f)
                label.setTextColor(Color.parseColor("#5EEAD4"))
                bg.setStroke(dp(1f), Color.parseColor("#552DD4BF"))
                busy = false
            }
            else -> {
                label.maxLines = if (s == "talk" || s == "show") 4 else 2
                label.maxWidth = maxW - dp(60f)
                label.text = text ?: ""
                label.setTextColor(Color.parseColor("#E6FFFA"))
                bg.setStroke(dp(1.5f), Color.parseColor(if (s == "listen") "#FF5EEAD4" else "#AA2DD4BF"))
                anim = when (s) {
                    "listen" -> ValueAnimator.ofFloat(1f, 1.18f).apply {
                        duration = 420; repeatMode = ValueAnimator.REVERSE; repeatCount = ValueAnimator.INFINITE
                        addUpdateListener { v -> val f = v.animatedValue as Float; face.scaleX = f; face.scaleY = f }
                    }
                    "think" -> ValueAnimator.ofFloat(-12f, 12f).apply {
                        duration = 600; repeatMode = ValueAnimator.REVERSE; repeatCount = ValueAnimator.INFINITE
                        addUpdateListener { v -> face.rotation = v.animatedValue as Float }
                    }
                    "talk" -> ValueAnimator.ofFloat(0f, -dp(3f).toFloat()).apply {
                        duration = 260; repeatMode = ValueAnimator.REVERSE; repeatCount = ValueAnimator.INFINITE
                        addUpdateListener { v -> face.translationY = v.animatedValue as Float }
                    }
                    else -> null
                }
                anim?.start()
            }
        }
        try { wm.updateViewLayout(root, lp) } catch (e: Exception) { }
    }

    private fun buzz() {
        try { getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createOneShot(30, VibrationEffect.DEFAULT_AMPLITUDE)) } catch (e: Exception) { }
    }

    private fun openApp() {
        stopListening()
        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        setState("idle", null)
    }

    // ===== ضغطة: يسمع =====
    private fun tap() {
        if (tts?.isSpeaking == true) { tts?.stop(); setState("idle", null); return }
        if (listening) { stopListening(); setState("idle", null); return }
        if (busy) return
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            say("أحتاج إذن الميكروفون — افتح سهيل واسمح له")
            startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("ask_mic", true))
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { say("جوالك ما فيه خدمة التعرف على الصوت — ثبّت تطبيق Google من المتجر"); return }
        buzz()
        listen()
    }

    private var heardSomething = false

    private fun listen(attempt: Int = 0) {
        try { rec?.destroy() } catch (e: Exception) { }
        heardSomething = false
        rec = Voice.recognizer(this, attempt).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(p: Bundle?) { listening = true; setState("listen", "أسمعك… 🎙️") }
                override fun onBeginningOfSpeech() { heardSomething = true }
                override fun onRmsChanged(v: Float) {}
                override fun onBufferReceived(b: ByteArray?) {}
                override fun onEndOfSpeech() { setState("think", "لحظة…") }
                override fun onError(e: Int) {
                    listening = false
                    if (attempt < 2 && Voice.retryable(e)) { main.postDelayed({ listen(attempt + 1) }, 250); return }
                    setState("show", Voice.errText(e))
                    main.postDelayed(collapse, 3500)
                }
                override fun onResults(r: Bundle?) {
                    listening = false
                    val t = r?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
                    if (t.isEmpty()) { setState("show", "ما سمعتك 🙈"); main.postDelayed(collapse, 2500) } else handle(t)
                }
                override fun onPartialResults(r: Bundle?) {
                    val t = r?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    if (!t.isNullOrBlank()) setState("listen", "🎙️ $t")
                }
                override fun onEvent(t: Int, b: Bundle?) {}
            })
            setState("listen", "لحظة… 🎙️")
            startListening(Voice.intent(attempt))
        }
    }

    private fun stopListening() {
        listening = false
        try { rec?.cancel() } catch (e: Exception) { }
    }

    private fun handle(text: String) {
        busy = true
        setState("think", "يفكّر… «${text.take(40)}»")
        Thread {
            val reply = try {
                Ai.ask(this, text, "bubble") { doing -> main.post { setState("think", doing) } }
            } catch (e: Exception) { Ai.friendly(e) }
            main.post { busy = false; speakAndShow(reply) }
        }.start()
    }

    private fun speakAndShow(reply: String) {
        setState("talk", reply)
        if (Store.flag(this, "voice", true) && ttsReady) {
            tts?.speak(clean(reply), TextToSpeech.QUEUE_FLUSH, null, "r")
        } else {
            main.postDelayed(collapse, (2500 + reply.length * 55L).coerceAtMost(12000))
        }
    }

    /** كلام من التطبيق (تذكير مثلاً) */
    fun say(text: String) {
        main.post { speakAndShow(text) }
    }

    private fun clean(t: String) = t.replace(Regex("https?://\\S+"), " رابط ")
        .replace(Regex("[*_#`>|~\\[\\]()]"), " ")
        .replace(Regex("[\\p{So}\\p{Cn}]"), " ")
        .replace(Regex("\\s+"), " ").trim().take(500)
}
