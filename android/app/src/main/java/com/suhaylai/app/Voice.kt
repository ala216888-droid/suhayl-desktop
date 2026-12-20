package com.suhaylai.app

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/** التعرف على الصوت: نفضّل خدمة قوقل لأنها تدعم العربي، ولو فشلت نرجع للخدمة الافتراضية */
object Voice {
    private val GOOGLE = ComponentName("com.google.android.googlequicksearchbox",
        "com.google.android.voicesearch.serviceapi.GoogleRecognitionService")

    private fun hasGoogle(c: Context): Boolean = try {
        c.packageManager.getServiceInfo(GOOGLE, 0); true
    } catch (e: Exception) { false }

    /** attempt 0 = قوقل (لو موجود) بالعربي · 1 = الافتراضي بالعربي · 2 = الافتراضي بدون تحديد لغة */
    fun recognizer(c: Context, attempt: Int): SpeechRecognizer =
        if (attempt == 0 && hasGoogle(c)) SpeechRecognizer.createSpeechRecognizer(c, GOOGLE)
        else SpeechRecognizer.createSpeechRecognizer(c)

    fun intent(attempt: Int): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, "com.suhaylai.app")
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
        if (attempt < 2) {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-SA")
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-SA")
        }
    }

    /** أخطاء تستاهل نجرب بطريقة ثانية */
    fun retryable(e: Int) = e == SpeechRecognizer.ERROR_CLIENT || e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY ||
        e == 12 /* LANGUAGE_NOT_SUPPORTED */ || e == 13 /* LANGUAGE_UNAVAILABLE */ || e == 10 /* TOO_MANY_REQUESTS */ ||
        e == 11 /* SERVER_DISCONNECTED */ || e == SpeechRecognizer.ERROR_SERVER

    fun errText(e: Int): String = when (e) {
        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "ما سمعتك 🙈 اضغط وتكلم على طول"
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "أحتاج إذن الميكروفون — افتح سهيل واسمح له"
        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "النت ضعيف، ما قدرت أسمع"
        SpeechRecognizer.ERROR_AUDIO -> "الميكروفون مشغول بتطبيق ثاني (رمز 3)"
        12, 13 -> "العربي مو منزّل في خدمة الصوت — ثبّت/حدّث تطبيق Google (رمز $e)"
        else -> "ما قدرت أسمع (رمز $e) — جرّب مرة ثانية"
    }
}
