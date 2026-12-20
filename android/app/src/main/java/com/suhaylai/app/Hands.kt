package com.suhaylai.app

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONObject
import java.net.URLEncoder

/**
 * «يدين» سهيل: خدمة إمكانية الوصول. تخلّيه يقرأ الشاشة ويضغط ويكتب لما المستخدم يطلب.
 * حدود الأمان: ما يقرأ ولا يكتب في خانات كلمة المرور، ما يشتغل داخل تطبيقات البنوك والدفع،
 * وأزرار الإرسال/الدفع/الحذف تحتاج موافقة المستخدم (confirmed=true).
 */
class Hands : AccessibilityService() {

    companion object {
        @Volatile var instance: Hands? = null
        @Volatile var lastPkg: String = ""

        fun on() = instance != null

        private val SENSITIVE = Regex("(bank|rajhi|alinma|riyad|alahli|snb|ncb|sabb|albilad|aljazira|kuraimi|stcpay|stc\\.pay|urpay|barq|wallet|pay\\b|\\.pay|paypal|binance|crypto|authenticator|authy|nafath|absher|tawakkalna)", RegexOption.IGNORE_CASE)
        private val RISKY = Regex("(إرسال|ارسال|أرسل|ارسل|send|دفع|ادفع|pay|شراء|اشتر|buy|order|اطلب|حذف|احذف|delete|remove|تأكيد|أكد|confirm|نشر|انشر|post|publish|تحويل|حوّل|transfer|اتصال|call)", RegexOption.IGNORE_CASE)

        private fun ok() = JSONObject().put("ok", true)
        private fun err(m: String) = JSONObject().put("ok", false).put("error", m)
        private val OFF = "خدمة «التحكم بالجوال» مو مفعّلة — قل للمستخدم يفعّلها من إعدادات سهيل"

        private fun root(): AccessibilityNodeInfo? = instance?.rootInActiveWindow

        private fun guard(r: AccessibilityNodeInfo?): JSONObject? {
            val p = r?.packageName?.toString() ?: return err("ما قدرت أشوف الشاشة")
            if (SENSITIVE.containsMatchIn(p)) return err("هذا تطبيق بنك/دفع — ما أتحكم فيه لسلامتك، سوّها بنفسك")
            return null
        }

        private fun walk(n: AccessibilityNodeInfo?, depth: Int = 0, f: (AccessibilityNodeInfo) -> Unit) {
            if (n == null || depth > 40) return
            f(n)
            for (i in 0 until n.childCount) walk(n.getChild(i), depth + 1, f)
        }

        private fun label(n: AccessibilityNodeInfo): String {
            val t = n.text?.toString()?.trim().orEmpty()
            val d = n.contentDescription?.toString()?.trim().orEmpty()
            return if (t.isNotEmpty()) t else d
        }

        /** ملخص الشاشة الحالية (بدون كلمات مرور) */
        fun screen(max: Int = 2500): JSONObject {
            if (!on()) return err(OFF)
            val r = root() ?: return err("ما قدرت أشوف الشاشة")
            guard(r)?.let { return it }
            val sb = StringBuilder()
            val seen = HashSet<String>()
            val box = Rect()
            walk(r) { n ->
                if (sb.length > max || !n.isVisibleToUser) return@walk
                if (n.isPassword) { sb.append("[خانة كلمة مرور]\n"); return@walk }
                val l = label(n).replace(Regex("\\s+"), " ").take(120)
                n.getBoundsInScreen(box)
                when {
                    n.isEditable -> sb.append("[خانة كتابة").append(if (l.isNotEmpty()) ": $l" else n.hintText?.let { ": $it" } ?: "").append("]\n")
                    l.isNotEmpty() && seen.add(l) -> sb.append(if (n.isClickable) "[زر] " else "").append(l).append("\n")
                }
            }
            return ok().put("app", appName(r.packageName?.toString() ?: "")).put("screen", sb.toString().take(max))
        }

        private fun appName(pkg: String): String {
            val c = instance ?: return pkg
            return try { c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(pkg, 0)).toString() } catch (e: Exception) { pkg }
        }

        private fun clickable(n: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
            var x = n; var i = 0
            while (x != null && i < 8) { if (x.isClickable) return x; x = x.parent; i++ }
            return null
        }

        private fun find(target: String): AccessibilityNodeInfo? {
            val r = root() ?: return null
            val q = target.trim().lowercase()
            var exact: AccessibilityNodeInfo? = null
            var part: AccessibilityNodeInfo? = null
            walk(r) { n ->
                if (exact != null || !n.isVisibleToUser) return@walk
                val l = label(n).lowercase()
                if (l.isEmpty()) return@walk
                if (l == q) exact = n else if (part == null && l.contains(q)) part = n
            }
            return exact ?: part
        }

        private fun tapAt(x: Float, y: Float): Boolean {
            val s = instance ?: return false
            val p = Path().apply { moveTo(x, y) }
            return s.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(p, 0, 60)).build(), null, null)
        }

        private fun after(res: JSONObject, wait: Long = 900): JSONObject {
            Thread.sleep(wait)
            val s = screen(900)
            if (s.optBoolean("ok")) res.put("now_on_screen", s.optString("app") + ":\n" + s.optString("screen"))
            return res
        }

        fun tap(target: String, confirmed: Boolean): JSONObject {
            if (!on()) return err(OFF)
            guard(root())?.let { return it }
            if (RISKY.containsMatchIn(target) && !confirmed)
                return err("needs_confirmation: هذا زر «$target». اسأل المستخدم بصوتك وإذا قال نعم أعد الطلب مع confirmed=true")
            val n = find(target) ?: return after(err("ما لقيت «$target» على الشاشة"), 0)
            val l = label(n)
            if (RISKY.containsMatchIn(l) && !confirmed)
                return err("needs_confirmation: الزر اسمه «$l». اسأل المستخدم أول")
            val c = clickable(n)
            val done = if (c != null) c.performAction(AccessibilityNodeInfo.ACTION_CLICK) else {
                val b = Rect(); n.getBoundsInScreen(b); tapAt(b.exactCenterX(), b.exactCenterY())
            }
            return after(if (done) ok().put("tapped", l) else err("ما قدرت أضغط عليه"))
        }

        private fun field(hint: String?): AccessibilityNodeInfo? {
            val r = root() ?: return null
            r.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.let { if (it.isEditable && hint.isNullOrBlank()) return it }
            var first: AccessibilityNodeInfo? = null
            var match: AccessibilityNodeInfo? = null
            walk(r) { n ->
                if (!n.isEditable || !n.isVisibleToUser) return@walk
                if (first == null) first = n
                if (!hint.isNullOrBlank() && match == null) {
                    val h = (label(n) + " " + (n.hintText ?: "")).lowercase()
                    if (h.contains(hint.lowercase())) match = n
                }
            }
            return match ?: first
        }

        fun type(text: String, hint: String?, append: Boolean): JSONObject {
            if (!on()) return err(OFF)
            guard(root())?.let { return it }
            val f = field(hint) ?: return after(err("ما لقيت خانة كتابة على الشاشة — افتح المكان اللي تبي أكتب فيه أول"), 0)
            if (f.isPassword) return err("هذي خانة كلمة مرور — ما أكتب فيها، اكتبها بنفسك")
            if (Regex("\\b\\d{12,19}\\b").containsMatchIn(text)) return err("شكله رقم بطاقة/حساب — ما أكتبه")
            f.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
            f.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            val old = if (append) (f.text?.toString().orEmpty().let { if (f.hintText != null && it == f.hintText.toString()) "" else it }) else ""
            val full = if (old.isEmpty()) text else "$old\n$text"
            val b = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, full) }
            var done = f.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b)
            if (!done) { // نلصق بدالها
                val s = instance!!
                s.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("سهيل", text))
                done = f.performAction(AccessibilityNodeInfo.ACTION_PASTE)
            }
            return after(if (done) ok().put("typed", true) else err("ما قدرت أكتب في هذي الخانة"), 500)
        }

        fun enter(): JSONObject {
            if (!on()) return err(OFF)
            val f = root()?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return err("ما فيه خانة مفتوحة")
            if (Build.VERSION.SDK_INT < 30) return err("جوالك قديم على هذي الحركة")
            val done = f.performAction(android.R.id.accessibilityActionImeEnter)
            return after(if (done) ok() else err("ما قدرت"))
        }

        fun scroll(down: Boolean): JSONObject {
            if (!on()) return err(OFF)
            val r = root() ?: return err("ما قدرت أشوف الشاشة")
            guard(r)?.let { return it }
            var s: AccessibilityNodeInfo? = null
            walk(r) { n -> if (s == null && n.isScrollable && n.isVisibleToUser) s = n }
            val done = s?.performAction(if (down) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD) ?: run {
                val dm = instance!!.resources.displayMetrics
                val p = Path().apply {
                    moveTo(dm.widthPixels / 2f, dm.heightPixels * (if (down) .75f else .3f))
                    lineTo(dm.widthPixels / 2f, dm.heightPixels * (if (down) .3f else .75f))
                }
                instance!!.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(p, 0, 300)).build(), null, null)
            }
            return after(if (done) ok() else err("ما قدرت أمرر"))
        }

        fun go(where: String): JSONObject {
            val s = instance ?: return err(OFF)
            val a = when (where) {
                "back" -> AccessibilityService.GLOBAL_ACTION_BACK
                "home" -> AccessibilityService.GLOBAL_ACTION_HOME
                "recents" -> AccessibilityService.GLOBAL_ACTION_RECENTS
                "notifications" -> AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS
                else -> return err("وين؟")
            }
            return after(if (s.performGlobalAction(a)) ok() else err("ما قدرت"))
        }

        /** يفتح يوتيوب على البحث ويضغط أول مقطع (مو إعلان) */
        fun playVideo(c: Context, query: String): JSONObject {
            val q = query.take(200)
            // نطلب من يوتيوب نفسه يدوّر ويشغّل (نفس طريقة مساعد قوقل)
            for (pkg in listOf("com.google.android.apps.youtube.music")) {
                val pi = Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH)
                    .setPackage(pkg).putExtra(android.app.SearchManager.QUERY, q)
                    .putExtra(android.provider.MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                val has = try { c.packageManager.getPackageInfo(pkg, 0); true } catch (e: Exception) { false }
                if (has && !on() && pi.resolveActivity(c.packageManager) != null) {
                    try { c.startActivity(pi); return ok().put("playing", q).put("app", appName(pkg)) } catch (e: Exception) { }
                }
            }
            val url = "https://www.youtube.com/results?search_query=" + URLEncoder.encode(q, "UTF-8")
            val i = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val yt = "com.google.android.youtube"
            if (try { c.packageManager.getPackageInfo(yt, 0); true } catch (e: Exception) { false }) i.setPackage(yt)
            c.startActivity(i)
            if (!on()) return ok().put("note", "فتحت نتائج «$q» في يوتيوب — قل للمستخدم: اضغط أول مقطع")
            // ننتظر الصفحة تفتح
            var r: AccessibilityNodeInfo? = null
            for (k in 0 until 16) {
                Thread.sleep(500)
                r = root()
                if (r?.packageName?.toString()?.contains("youtube") == true && k >= 3) break
            }
            if (r == null) return err("ما فتح يوتيوب")
            val dm = instance!!.resources.displayMetrics
            val minTop = dm.heightPixels * 0.12
            val ad = Regex("(إعلان|ممول|sponsored|\\bad\\b|shorts)", RegexOption.IGNORE_CASE)
            val vid = Regex("(مشاهدة|مشاهدات|views|دقيقة|دقائق|ثانية|ثوانٍ|minutes?|seconds?|\\d+:\\d\\d)", RegexOption.IGNORE_CASE)
            var best: AccessibilityNodeInfo? = null
            var bestTop = Int.MAX_VALUE
            val b = Rect()
            walk(r) { n ->
                if (!n.isVisibleToUser) return@walk
                val d = label(n)
                if (d.length < 15 || !vid.containsMatchIn(d) || ad.containsMatchIn(d)) return@walk
                val cl = clickable(n) ?: return@walk
                cl.getBoundsInScreen(b)
                if (b.top > minTop && b.top < bestTop) { bestTop = b.top; best = cl }
            }
            val picked = best
            val done = picked?.performAction(AccessibilityNodeInfo.ACTION_CLICK) ?: tapAt(dm.widthPixels / 2f, dm.heightPixels * 0.33f)
            return if (done) ok().put("playing", picked?.let { label(it).take(100) } ?: "أول نتيجة") else err("فتحت النتائج بس ما قدرت أضغط المقطع")
        }

        /** ملاحظة جديدة في تطبيق الملاحظات (Keep أو سامسونج) بالنص جاهز */
        fun note(c: Context, text: String, title: String?): JSONObject {
            val body = if (title.isNullOrBlank()) text else "$title\n$text"
            val pkgs = listOf("com.google.android.keep", "com.samsung.android.app.notes", "com.miui.notes", "com.coloros.note", "com.huawei.notepad")
            for (p in pkgs) {
                try {
                    c.packageManager.getPackageInfo(p, 0)
                    c.startActivity(Intent(Intent.ACTION_SEND).setType("text/plain").setPackage(p)
                        .putExtra(Intent.EXTRA_TEXT, body).putExtra(Intent.EXTRA_SUBJECT, title ?: "")
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    return ok().put("app", appName(p)).put("note", "انفتحت الملاحظة والنص فيها — إذا طلب «حفظ» اضغطه أو قل لسهيل يضغطه")
                } catch (e: Exception) { }
            }
            c.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, body), "احفظ الملاحظة في…")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return ok().put("note", "طلعت قائمة يختار منها تطبيق الملاحظات")
        }
    }

    override fun onServiceConnected() { instance = this }
    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (e?.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            val p = e.packageName?.toString() ?: return
            if (p != packageName && p != "com.android.systemui") lastPkg = p
        }
    }
    override fun onInterrupt() {}
    override fun onUnbind(i: Intent?): Boolean { instance = null; return super.onUnbind(i) }
    override fun onDestroy() { instance = null; super.onDestroy() }
}
