package com.suhaylai.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** الاتصال بسهيل: مجاني بدون مفتاح (حد يومي)، والمشترك يحط مفتاحه shl_ */
object Ai {
    private const val API = "https://api.suhaylai.com/functions/v1/suhayl-api/v1/chat/completions"

    class AiError(val code: String, msg: String) : Exception(msg)

    private const val SYSTEM = "أنت «سهيل»، مساعد ذكي عربي يعيش في جوال المستخدم (أندرويد) في كبسولة صغيرة فوق الشاشة. " +
        "تكلّم بلهجة خليجية خفيفة، وردودك قصيرة جداً (جملة أو جملتين) لأنها تنقرأ بالصوت. " +
        "تقدر تنفّذ مهام بالأدوات: تفتح تطبيقات ومواقع، تدوّر في يوتيوب وقوقل والخرائط، تجهّز اتصال أو رسالة واتساب (المستخدم يضغط إرسال بنفسه)، " +
        "تضبط منبّه أو مؤقت، تحط مهام وتذكيرات، تشغّل الكشاف، تتحكم بالصوت والأغاني. " +
        "إذا عندك أدوات screen_read و tap و type_text تقدر تتحكم بالشاشة مثل الإنسان، وإذا ما عندك لا تدّعي إنك تقدر تضغط أو تكتب داخل التطبيقات. " +
        "لما يقول «اكتب ملاحظة» استخدم write_note. لما يقول «شغّل مقطع/أغنية» استخدم play_video. " +
        "للمهام الطويلة: افتح التطبيق، شوف الشاشة، اضغط واكتب خطوة خطوة لين تخلص. " +
        "قبل أي إرسال أو دفع أو شراء أو حذف أو نشر أو اتصال: قل للمستخدم وش بتسوي بالضبط واسأله «أكمل؟»، ولا تستخدم confirmed=true إلا إذا قال نعم في رسالته. " +
        "لا تتحكم في تطبيقات البنوك والدفع، ولا تكتب كلمات مرور أو رموز تحقق أو أرقام بطاقات. " +
        "نفّذ مباشرة إذا الطلب واضح وبعدها قل وش سويت بجملة. لا تخترع نتائج، وإذا الأداة رجعت خطأ قل بصراحة. " +
        "لا تطلب ولا تحفظ كلمات مرور أو بيانات بنكية. " +
        "قواعد مهمة جداً: أي شي يبيه المستخدم ينفذ لازم تستدعي له أداة. لا تقول «سويت/فتحت/شغلت/ذكّرتك/ضبطت» إلا بعد ما الأداة ترجع ok=true. " +
        "لا تكتب روابط من عندك أبداً (خصوصاً روابط يوتيوب) — للأغاني والمقاطع استخدم play_video. " +
        "«ذكّرني بعد كذا» = add_task مع minutes (ساعة = 60). «ذكّرني الساعة كذا» احسب الدقائق من الوقت الحين. " +
        "إذا الأداة رجعت خطأ قله بصراحة."

    private fun call(c: Context, messages: JSONArray): JSONObject {
        val key = Store.key(c)
        val conn = (URL(API).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 60000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("x-suhayl-app", "desktop")
            setRequestProperty("x-install-id", Store.installId(c))
            if (key.isNotBlank()) setRequestProperty("Authorization", "Bearer $key")
        }
        val body = JSONObject()
            .put("messages", messages)
            .put("tools", Tools.defs())
            .put("tool_choice", "auto")
            .put("max_tokens", if (key.isBlank()) 500 else 1000)
            .put("temperature", 0.4)
        conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        val txt = (if (code in 200..299) conn.inputStream else conn.errorStream)
            ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
        conn.disconnect()
        val j = try { JSONObject(txt) } catch (e: Exception) { JSONObject() }
        if (code !in 200..299) {
            val e = j.optJSONObject("error")
            val ec = e?.optString("code")?.takeIf { it.isNotBlank() && it != "null" } ?: code.toString()
            throw AiError(ec, e?.optString("message") ?: "http $code")
        }
        return j.getJSONArray("choices").getJSONObject(0).getJSONObject("message")
    }

    /** يسأل سهيل وينفّذ الأدوات لين يطلع رد نهائي. onDoing يبلّغ وش يسوي الحين */
    fun ask(c: Context, text: String, from: String, onDoing: (String) -> Unit): String {
        Store.addHistory(c, "user", text, from)
        val now = SimpleDateFormat("EEEE d MMMM yyyy، h:mm a", Locale("ar")).format(Date())
        var sys = "$SYSTEM\nالوقت الحين: $now"
        Tools.lastApp(c)?.let { sys += "\nآخر تطبيق كان فاتحه المستخدم: $it" }
        val open = Store.tasks(c)
        val pend = (0 until open.length()).map { open.getJSONObject(it) }.filter { !it.optBoolean("done") }.takeLast(8)
        if (pend.isNotEmpty()) sys += "\nمهامه المفتوحة: " + pend.joinToString(" · ") { it.optString("text") }

        val msgs = JSONArray().put(JSONObject().put("role", "system").put("content", sys))
        val h = Store.history(c)
        val start = maxOf(0, h.length() - 16)
        for (i in start until h.length()) {
            val m = h.getJSONObject(i)
            msgs.put(JSONObject().put("role", m.optString("role")).put("content", m.optString("content")))
        }
        var usedTool = false
        var nudged = false
        val claims = Regex("(سويت|فتحت|شغلت|شغّلت|ذكرتك|ذكّرتك|بذكرك|بذكّرك|ضبطت|حطيت|كتبت|أرسلت|ارسلت|تم )")
        try {
            for (step in 0 until 14) {
                val m = call(c, msgs)
                val calls = m.optJSONArray("tool_calls")
                if (calls == null || calls.length() == 0) {
                    val said = if (m.isNull("content")) "" else m.optString("content")
                    // ادّعى إنه سوّى شي بدون ما يستدعي أداة؟ نرجعه يسويه صدق
                    if (!usedTool && !nudged && (claims.containsMatchIn(said) || Regex("https?://").containsMatchIn(said))) {
                        nudged = true
                        msgs.put(JSONObject().put("role", "assistant").put("content", said))
                        msgs.put(JSONObject().put("role", "system").put("content",
                            "أنت ما استدعيت أي أداة، فما صار شي فعلياً والروابط اللي كتبتها ممكن تكون غلط. استدعِ الأداة المناسبة الحين (play_video للأغاني، add_task للتذكير، open_app…)، أو قل بصراحة إنك ما تقدر."))
                        continue
                    }
                    val reply = said.trim().ifEmpty { "تم 👍" }
                    Store.addHistory(c, "assistant", reply, from)
                    return reply
                }
                msgs.put(JSONObject().put("role", "assistant").put("content", if (m.isNull("content")) "" else m.optString("content")).put("tool_calls", calls))
                for (k in 0 until minOf(calls.length(), 4)) {
                    val tc = calls.getJSONObject(k)
                    val fn = tc.getJSONObject("function")
                    val name = fn.optString("name")
                    val args = try { JSONObject(fn.optString("arguments", "{}").ifBlank { "{}" }) } catch (e: Exception) { JSONObject() }
                    usedTool = true
                    onDoing(Tools.label(name, args))
                    val res = Tools.run(c, name, args)
                    msgs.put(JSONObject().put("role", "tool").put("tool_call_id", tc.optString("id")).put("content", res.toString().take(6000)))
                }
            }
            val reply = "خلصت 👍"
            Store.addHistory(c, "assistant", reply, from)
            return reply
        } catch (e: Exception) {
            // نشيل رسالة المستخدم لو ما وصل رد، عشان ما تتكرر
            throw e
        }
    }

    fun friendly(e: Exception): String = when {
        e is AiError && e.code == "free_daily" -> "خلصت رسائلك المجانية اليوم 😅 ترجع بكرة — أو حط مفتاح اشتراكك من الإعدادات"
        e is AiError && e.code == "plan_required" -> "مفتاحك يحتاج اشتراك فعّال — احذفه وكمّل مجاناً"
        e is AiError && (e.code == "401" || e.code == "invalid_api_key") -> "المفتاح غلط — احذفه أو حط مفتاح جديد"
        e is AiError && e.code == "monthly_cap" -> "خلص حدّك الشهري"
        e is AiError && e.code == "429" -> "ضغط كثير، جرّب بعد شوي"
        e is SocketTimeoutException -> "سهيل تأخر بالرد، جرّب مرة ثانية"
        else -> "صار خطأ في الاتصال، تأكد من النت"
    }
}
