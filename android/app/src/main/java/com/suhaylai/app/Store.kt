package com.suhaylai.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** التخزين المحلي: رقم الجهاز، المفتاح، الإعدادات، المحادثة (مشتركة بين الكبسولة والتطبيق)، والمهام */
object Store {
    private fun p(c: Context) = c.getSharedPreferences("suhayl", Context.MODE_PRIVATE)

    @Synchronized
    fun installId(c: Context): String {
        val s = p(c)
        var id = s.getString("install", null)
        if (id == null) {
            id = UUID.randomUUID().toString()
            s.edit().putString("install", id).apply()
        }
        return id
    }

    fun key(c: Context): String = p(c).getString("key", "") ?: ""
    fun setKey(c: Context, k: String) = p(c).edit().putString("key", k.trim()).apply()

    fun flag(c: Context, k: String, d: Boolean): Boolean = p(c).getBoolean(k, d)
    fun setFlag(c: Context, k: String, v: Boolean) = p(c).edit().putBoolean(k, v).apply()

    fun int(c: Context, k: String, d: Int): Int = p(c).getInt(k, d)
    fun setInt(c: Context, k: String, v: Int) = p(c).edit().putInt(k, v).apply()

    @Synchronized
    fun history(c: Context): JSONArray =
        try { JSONArray(p(c).getString("history", "[]")) } catch (e: Exception) { JSONArray() }

    @Synchronized
    fun addHistory(c: Context, role: String, text: String, from: String = "app") {
        val h = history(c)
        h.put(JSONObject().put("role", role).put("content", text).put("from", from).put("t", System.currentTimeMillis()))
        val out = JSONArray()
        val start = maxOf(0, h.length() - 60)
        for (i in start until h.length()) out.put(h.get(i))
        p(c).edit().putString("history", out.toString()).apply()
    }

    @Synchronized
    fun clearHistory(c: Context) = p(c).edit().putString("history", "[]").apply()

    @Synchronized
    fun tasks(c: Context): JSONArray =
        try { JSONArray(p(c).getString("tasks", "[]")) } catch (e: Exception) { JSONArray() }

    @Synchronized
    fun saveTasks(c: Context, a: JSONArray) = p(c).edit().putString("tasks", a.toString()).apply()

    @Synchronized
    fun addTask(c: Context, text: String, minutes: Double): JSONObject {
        val all = tasks(c)
        val t = JSONObject()
            .put("id", UUID.randomUUID().toString().substring(0, 8))
            .put("text", text.take(200))
            .put("done", false)
            .put("at", System.currentTimeMillis())
        if (minutes > 0) {
            val due = System.currentTimeMillis() + (minutes.coerceAtMost(60.0 * 24 * 30) * 60000).toLong()
            t.put("due", due)
            Reminders.schedule(c, t.getString("id"), t.getString("text"), due)
        }
        all.put(t)
        val out = JSONArray()
        val start = maxOf(0, all.length() - 60)
        for (i in start until all.length()) out.put(all.get(i))
        saveTasks(c, out)
        return t
    }

    @Synchronized
    fun setDone(c: Context, idOrText: String, done: Boolean? = null): JSONObject? {
        if (idOrText.isBlank()) return null
        val all = tasks(c)
        for (i in 0 until all.length()) {
            val t = all.getJSONObject(i)
            if (t.optString("id") == idOrText || t.optString("text").contains(idOrText)) {
                t.put("done", done ?: !t.optBoolean("done"))
                saveTasks(c, all)
                return t
            }
        }
        return null
    }

    @Synchronized
    fun delTask(c: Context, id: String) {
        Reminders.cancel(c, id)
        val all = tasks(c)
        val out = JSONArray()
        for (i in 0 until all.length()) if (all.getJSONObject(i).optString("id") != id) out.put(all.get(i))
        saveTasks(c, out)
    }
}
