package com.suhaylai.app

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build

/** التذكيرات: منبّه دقيق، ولما يجي وقته يرن بصوت المنبّه + إشعار + سهيل يقوله في الكبسولة */
object Reminders {
    const val CH = "reminders_alarm"

    fun channel(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CH) != null) return
        val ch = NotificationChannel(CH, "تذكيرات سهيل (رنّة)", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "يرن لما يجي وقت التذكير"
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 600, 300, 600, 300, 600)
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        nm.createNotificationChannel(ch)
    }

    private fun pi(c: Context, id: String, text: String) = PendingIntent.getBroadcast(c, id.hashCode(),
        Intent(c, ReminderReceiver::class.java).putExtra("id", id).putExtra("text", text),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    fun schedule(c: Context, id: String, text: String, at: Long) {
        val am = c.getSystemService(AlarmManager::class.java)
        val p = pi(c, id, text)
        val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
        try {
            if (exact) {
                val show = PendingIntent.getActivity(c, 2, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
                am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), p)
            } else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p)
        } catch (e: SecurityException) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p)
        }
    }

    fun cancel(c: Context, id: String) {
        try { c.getSystemService(AlarmManager::class.java).cancel(pi(c, id, "")) } catch (e: Exception) { }
    }

    /** بعد إعادة تشغيل الجوال نرجع نجدول التذكيرات اللي باقي وقتها */
    fun rescheduleAll(c: Context) {
        val t = Store.tasks(c)
        val now = System.currentTimeMillis()
        for (i in 0 until t.length()) {
            val x = t.getJSONObject(i)
            val due = x.optLong("due", 0)
            if (due > now && !x.optBoolean("done")) schedule(c, x.optString("id"), x.optString("text"), due)
        }
    }

    fun notify(c: Context, id: String, text: String) {
        channel(c)
        val open = PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = Notification.Builder(c, CH)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("⏰ سهيل يذكّرك")
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_ALARM)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .setAutoCancel(true)
            .build()
        n.flags = n.flags or Notification.FLAG_INSISTENT // يكرر الرنة لين تفتحه
        try { c.getSystemService(NotificationManager::class.java).notify(id.hashCode(), n) } catch (e: SecurityException) { }
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val text = i.getStringExtra("text") ?: return
        val id = i.getStringExtra("id") ?: text
        Reminders.notify(c, id, text)
        BubbleService.instance?.say("تذكير: $text")
    }
}

/** بعد تشغيل الجوال أو تحديث التطبيق: نرجع نجدول التذكيرات */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) Reminders.rescheduleAll(c)
    }
}
