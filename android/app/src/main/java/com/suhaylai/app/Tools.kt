package com.suhaylai.app

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.SystemClock
import android.provider.AlarmClock
import android.view.KeyEvent
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/** أدوات سهيل على الجوال — كل أداة محدودة وواضحة، وما فيه أي شي يرسل أو يحذف من نفسه */
object Tools {

    private const val DEFS = """[
 {"type":"function","function":{"name":"open_app","description":"يفتح تطبيق على الجوال بالاسم (واتساب، يوتيوب، الكاميرا، الإعدادات…)","parameters":{"type":"object","properties":{"name":{"type":"string"}},"required":["name"]}}},
 {"type":"function","function":{"name":"open_url","description":"يفتح رابط في المتصفح (http/https فقط)","parameters":{"type":"object","properties":{"url":{"type":"string"}},"required":["url"]}}},
 {"type":"function","function":{"name":"web_search","description":"يبحث في قوقل","parameters":{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}}},
 {"type":"function","function":{"name":"youtube","description":"يدوّر في يوتيوب (أغاني، مقاطع)","parameters":{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}}},
 {"type":"function","function":{"name":"maps","description":"يفتح الخرائط على مكان أو يدوّر عليه","parameters":{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}}},
 {"type":"function","function":{"name":"dial","description":"يفتح شاشة الاتصال برقم (المستخدم يضغط اتصال بنفسه)","parameters":{"type":"object","properties":{"number":{"type":"string"}},"required":["number"]}}},
 {"type":"function","function":{"name":"whatsapp","description":"يفتح محادثة واتساب مع رقم ونص جاهز (المستخدم يضغط إرسال بنفسه)","parameters":{"type":"object","properties":{"number":{"type":"string","description":"بالصيغة الدولية بدون +"},"text":{"type":"string"}},"required":["text"]}}},
 {"type":"function","function":{"name":"set_alarm","description":"يضبط منبّه","parameters":{"type":"object","properties":{"hour":{"type":"integer"},"minute":{"type":"integer"},"label":{"type":"string"}},"required":["hour","minute"]}}},
 {"type":"function","function":{"name":"set_timer","description":"يشغّل مؤقت بالدقائق","parameters":{"type":"object","properties":{"minutes":{"type":"number"},"label":{"type":"string"}},"required":["minutes"]}}},
 {"type":"function","function":{"name":"add_task","description":"يضيف مهمة، ويذكّر المستخدم بعد عدد دقائق إذا حدد وقت","parameters":{"type":"object","properties":{"text":{"type":"string"},"minutes":{"type":"number"}},"required":["text"]}}},
 {"type":"function","function":{"name":"list_tasks","description":"يعرض مهام المستخدم","parameters":{"type":"object","properties":{}}}},
 {"type":"function","function":{"name":"complete_task","description":"يعلّم مهمة إنها خلصت","parameters":{"type":"object","properties":{"id":{"type":"string"}},"required":["id"]}}},
 {"type":"function","function":{"name":"flashlight","description":"يشغّل أو يطفي الكشاف","parameters":{"type":"object","properties":{"on":{"type":"boolean"}},"required":["on"]}}},
 {"type":"function","function":{"name":"volume","description":"يرفع أو يخفض أو يكتم صوت الوسائط","parameters":{"type":"object","properties":{"action":{"type":"string","enum":["up","down","mute","max"]}},"required":["action"]}}},
 {"type":"function","function":{"name":"media","description":"يتحكم بتشغيل الأغاني والمقاطع","parameters":{"type":"object","properties":{"action":{"type":"string","enum":["play_pause","next","previous"]}},"required":["action"]}}},
 {"type":"function","function":{"name":"what_am_i_doing","description":"يعرف التطبيق اللي كان المستخدم فاتحه قبل شوي","parameters":{"type":"object","properties":{}}}},
 {"type":"function","function":{"name":"phone_info","description":"البطارية والجهاز","parameters":{"type":"object","properties":{}}}},
 {"type":"function","function":{"name":"play_video","description":"يشغّل مقطع في يوتيوب على طول (يدوّر ويضغط أول نتيجة)","parameters":{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}}},
 {"type":"function","function":{"name":"write_note","description":"يكتب ملاحظة جديدة في تطبيق الملاحظات بالنص اللي يبيه المستخدم","parameters":{"type":"object","properties":{"text":{"type":"string"},"title":{"type":"string"}},"required":["text"]}}},
 {"type":"function","function":{"name":"screen_read","description":"يقرأ وش مكتوب على الشاشة الحين (عشان تعرف وين المستخدم ووش الأزرار)","parameters":{"type":"object","properties":{}}}},
 {"type":"function","function":{"name":"tap","description":"يضغط زر أو عنصر على الشاشة بالاسم المكتوب عليه. أزرار الإرسال/الدفع/الحذف/الشراء/الاتصال تحتاج confirmed=true بعد ما المستخدم يوافق بنفسه","parameters":{"type":"object","properties":{"target":{"type":"string"},"confirmed":{"type":"boolean"}},"required":["target"]}}},
 {"type":"function","function":{"name":"type_text","description":"يكتب نص في خانة الكتابة المفتوحة على الشاشة (رسالة، بحث، ملاحظة…)","parameters":{"type":"object","properties":{"text":{"type":"string"},"field":{"type":"string","description":"اسم/تلميح الخانة لو فيه أكثر من وحدة"},"append":{"type":"boolean"}},"required":["text"]}}},
 {"type":"function","function":{"name":"press_enter","description":"يضغط إدخال/بحث في الكيبورد","parameters":{"type":"object","properties":{}}}},
 {"type":"function","function":{"name":"scroll","description":"يمرر الشاشة لتحت أو لفوق","parameters":{"type":"object","properties":{"direction":{"type":"string","enum":["down","up"]}},"required":["direction"]}}},
 {"type":"function","function":{"name":"go","description":"رجوع أو الشاشة الرئيسية أو التطبيقات الأخيرة أو الإشعارات","parameters":{"type":"object","properties":{"where":{"type":"string","enum":["back","home","recents","notifications"]}},"required":["where"]}}},
 {"type":"function","function":{"name":"wait","description":"ينتظر ثواني لين تفتح الصفحة","parameters":{"type":"object","properties":{"seconds":{"type":"number"}},"required":["seconds"]}}},
 {"type":"function","function":{"name":"copy_text","description":"ينسخ نص للحافظة","parameters":{"type":"object","properties":{"text":{"type":"string"}},"required":["text"]}}}
]"""

    private val HANDS = setOf("screen_read", "tap", "type_text", "press_enter", "scroll", "go")

    /** أدوات التحكم بالشاشة تطلع بس لو خدمة «اليدين» شغالة */
    fun defs(): JSONArray {
        val all = JSONArray(DEFS)
        if (Hands.on()) return all
        val out = JSONArray()
        for (i in 0 until all.length()) {
            val d = all.getJSONObject(i)
            if (d.getJSONObject("function").optString("name") !in HANDS) out.put(d)
        }
        return out
    }

    fun label(name: String, a: JSONObject): String = when (name) {
        "open_app" -> "أفتح ${a.optString("name")}…"
        "open_url" -> "أفتح الرابط…"
        "web_search" -> "أدوّر في قوقل…"
        "youtube" -> "أفتح يوتيوب…"
        "maps" -> "أفتح الخرائط…"
        "dial" -> "أجهّز الاتصال…"
        "whatsapp" -> "أجهّز رسالة واتساب…"
        "set_alarm" -> "أضبط المنبّه…"
        "set_timer" -> "أشغّل المؤقت…"
        "add_task" -> "أضيف المهمة…"
        "list_tasks" -> "أشوف مهامك…"
        "complete_task" -> "أعلّمها خلصت ✓"
        "flashlight" -> "الكشاف…"
        "volume" -> "أضبط الصوت…"
        "media" -> "أتحكم بالتشغيل…"
        "what_am_i_doing" -> "أشوف وش فاتح…"
        "phone_info" -> "أشيّك على جوالك…"
        "copy_text" -> "نسخت ✓"
        "play_video" -> "أشغّل المقطع ▶️"
        "write_note" -> "أكتب الملاحظة 📝"
        "screen_read" -> "أشوف الشاشة 👀"
        "tap" -> "أضغط «${a.optString("target")}»"
        "type_text" -> "أكتب ✍️"
        "press_enter" -> "أضغط إدخال"
        "scroll" -> "أمرر…"
        "go" -> "أرجع…"
        "wait" -> "لحظة…"
        else -> "أشتغل…"
    }

    // أسماء شائعة بالعربي → كلمات تطابق اسم التطبيق أو الحزمة
    private val ALIAS = mapOf(
        "واتساب" to "whatsapp", "واتس" to "whatsapp", "يوتيوب" to "youtube", "انستقرام" to "instagram", "انستا" to "instagram",
        "سناب" to "snapchat", "تيك توك" to "tiktok", "تيكتوك" to "tiktok", "تويتر" to "twitter", "اكس" to "twitter",
        "الكاميرا" to "camera", "كاميرا" to "camera", "الإعدادات" to "settings", "الاعدادات" to "settings", "اعدادات" to "settings",
        "الساعة" to "clock", "المنبه" to "clock", "الحاسبة" to "calculator", "الآلة الحاسبة" to "calculator", "كروم" to "chrome",
        "خرائط" to "maps", "الخرائط" to "maps", "تيليجرام" to "telegram", "تلقرام" to "telegram", "سبوتيفاي" to "spotify",
        "الصور" to "gallery", "المعرض" to "gallery", "الاستوديو" to "gallery", "جيميل" to "gmail", "الايميل" to "gmail",
        "المتجر" to "play store", "قوقل بلاي" to "play store", "الرسائل" to "messages", "الهاتف" to "phone", "الاتصال" to "dialer",
        "التقويم" to "calendar", "الملاحظات" to "notes", "الملفات" to "files", "نتفلكس" to "netflix", "شاهد" to "shahid"
    )

    fun run(c: Context, name: String, a: JSONObject): JSONObject = try {
        when (name) {
            "open_app" -> openApp(c, a.optString("name"))
            "open_url" -> {
                val u = a.optString("url")
                if (!(u.startsWith("https://") || u.startsWith("http://"))) err("أفتح روابط http/https فقط")
                else view(c, u)
            }
            "web_search" -> view(c, "https://www.google.com/search?q=" + enc(a.optString("query")))
            "youtube" -> view(c, "https://www.youtube.com/results?search_query=" + enc(a.optString("query")))
            "maps" -> view(c, "https://www.google.com/maps/search/" + enc(a.optString("query")))
            "dial" -> {
                val n = a.optString("number").filter { it.isDigit() || it == '+' }
                if (n.length < 3) err("رقم غلط") else start(c, Intent(Intent.ACTION_DIAL, Uri.parse("tel:$n")))
            }
            "whatsapp" -> {
                val n = a.optString("number").filter { it.isDigit() }
                view(c, "https://wa.me/" + n + "?text=" + enc(a.optString("text")))
            }
            "set_alarm" -> start(c, Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, a.optInt("hour").coerceIn(0, 23))
                .putExtra(AlarmClock.EXTRA_MINUTES, a.optInt("minute").coerceIn(0, 59))
                .putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label", "سهيل"))
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            "set_timer" -> start(c, Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_LENGTH, (a.optDouble("minutes", 1.0) * 60).toInt().coerceIn(1, 86400))
                .putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label", "سهيل"))
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            "add_task" -> ok().put("task", Store.addTask(c, a.optString("text"), a.optDouble("minutes", 0.0)))
            "list_tasks" -> ok().put("tasks", Store.tasks(c))
            "complete_task" -> Store.setDone(c, a.optString("id"), true)?.let { ok().put("task", it.optString("text")) } ?: err("ما لقيت المهمة")
            "flashlight" -> {
                val cm = c.getSystemService(CameraManager::class.java)
                val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
                if (id == null) err("ما فيه كشاف") else { cm.setTorchMode(id, a.optBoolean("on", true)); ok() }
            }
            "volume" -> {
                val am = c.getSystemService(AudioManager::class.java)
                when (a.optString("action")) {
                    "up" -> repeat(3) { am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, 0) }
                    "down" -> repeat(3) { am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, 0) }
                    "max" -> am.setStreamVolume(AudioManager.STREAM_MUSIC, am.getStreamMaxVolume(AudioManager.STREAM_MUSIC), 0)
                    else -> am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_TOGGLE_MUTE, 0)
                }
                ok()
            }
            "media" -> {
                val am = c.getSystemService(AudioManager::class.java)
                val k = when (a.optString("action")) { "next" -> KeyEvent.KEYCODE_MEDIA_NEXT; "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS; else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE }
                val t = SystemClock.uptimeMillis()
                am.dispatchMediaKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, k, 0))
                am.dispatchMediaKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_UP, k, 0))
                ok()
            }
            "what_am_i_doing" -> {
                val app = lastApp(c)
                if (app == null) err("ما أقدر أعرف — فعّل «معرفة التطبيق المفتوح» من إعدادات سهيل") else ok().put("app", app)
            }
            "phone_info" -> {
                val bm = c.getSystemService(BatteryManager::class.java)
                ok().put("battery_percent", bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY))
                    .put("charging", bm.isCharging).put("device", Build.MANUFACTURER + " " + Build.MODEL).put("android", Build.VERSION.RELEASE)
            }
            "copy_text" -> {
                c.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("سهيل", a.optString("text")))
                ok()
            }
            "play_video" -> Hands.playVideo(c, a.optString("query"))
            "write_note" -> Hands.note(c, a.optString("text"), a.optString("title").ifBlank { null })
            "screen_read" -> Hands.screen()
            "tap" -> Hands.tap(a.optString("target"), a.optBoolean("confirmed", false))
            "type_text" -> Hands.type(a.optString("text"), a.optString("field").ifBlank { null }, a.optBoolean("append", false))
            "press_enter" -> Hands.enter()
            "scroll" -> Hands.scroll(a.optString("direction") != "up")
            "go" -> Hands.go(a.optString("where"))
            "wait" -> { Thread.sleep((a.optDouble("seconds", 1.0).coerceIn(0.3, 6.0) * 1000).toLong()); ok() }
            else -> err("أداة غير معروفة")
        }
    } catch (e: Exception) {
        err(e.message ?: "صار خطأ")
    }

    private fun ok() = JSONObject().put("ok", true)
    private fun err(m: String) = JSONObject().put("ok", false).put("error", m)
    private fun enc(s: String) = URLEncoder.encode(s.take(300), "UTF-8")
    private fun view(c: Context, u: String) = start(c, Intent(Intent.ACTION_VIEW, Uri.parse(u)))
    private fun start(c: Context, i: Intent): JSONObject {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        c.startActivity(i)
        return ok()
    }

    private fun openApp(c: Context, raw: String): JSONObject {
        val q0 = raw.trim().lowercase()
        if (q0.isEmpty()) return err("وش اسم التطبيق؟")
        val q = ALIAS[q0] ?: ALIAS.entries.firstOrNull { q0.contains(it.key) }?.value ?: q0
        val pm = c.packageManager
        val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
        var best: Pair<Int, String>? = null
        for (r in apps) {
            val pkg = r.activityInfo.packageName
            if (pkg == c.packageName) continue
            val lbl = r.loadLabel(pm).toString().lowercase()
            val score = when {
                lbl == q0 || lbl == q -> 3
                lbl.contains(q0) || lbl.contains(q) -> 2
                pkg.lowercase().contains(q.replace(" ", "")) -> 1
                else -> 0
            }
            if (score > 0 && (best == null || score > best.first)) best = score to pkg
        }
        val pkg = best?.second ?: return err("ما لقيت تطبيق اسمه «$raw» في جوالك")
        val i = pm.getLaunchIntentForPackage(pkg) ?: return err("ما قدرت أفتحه")
        start(c, i)
        val res = ok().put("opened", pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString())
        if (Hands.on()) { Thread.sleep(1500); val s = Hands.screen(900); if (s.optBoolean("ok")) res.put("now_on_screen", s.optString("screen")) }
        return res
    }

    /** آخر تطبيق كان قدام المستخدم (يحتاج صلاحية «الوصول لبيانات الاستخدام») */
    fun lastApp(c: Context): String? {
        if (Hands.lastPkg.isNotEmpty()) try { return c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(Hands.lastPkg, 0)).toString() } catch (e: Exception) { }
        return try {
            val um = c.getSystemService(UsageStatsManager::class.java)
            val now = System.currentTimeMillis()
            val ev = um.queryEvents(now - 15 * 60000, now)
            val e = UsageEvents.Event()
            var last: String? = null
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e)
                if (e.eventType == 1 && e.packageName != c.packageName) last = e.packageName
            }
            if (last == null) null else {
                val pm = c.packageManager
                try { pm.getApplicationLabel(pm.getApplicationInfo(last, 0)).toString() } catch (x: PackageManager.NameNotFoundException) { last }
            }
        } catch (e: Exception) { null }
    }
}
