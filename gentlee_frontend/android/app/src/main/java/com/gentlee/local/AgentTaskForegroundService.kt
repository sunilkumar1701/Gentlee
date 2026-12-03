package com.gentlee.local

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import com.gentlee.R
import com.gentlee.MainActivity

/** Keeps a user-initiated, bounded screen task alive while another app is foreground. */
class AgentTaskForegroundService : Service() {
    companion object {
        private const val CHANNEL = "gentlee_agent_task"
        private const val NOTIFICATION_ID = 4107
        // A new ID is required: Android keeps a channel's original importance.
        private const val RESULT_CHANNEL = "gentlee_agent_result_heads_up_v2"
        @Volatile private var pendingStart: CountDownLatch? = null
        @Volatile private var stopAfterStart = false

        fun start(context: Context) {
            val ready = CountDownLatch(1)
            pendingStart = ready
            stopAfterStart = false
            val intent = Intent(context, AgentTaskForegroundService::class.java)
            try {
                if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent)
                else context.startService(intent)
                // Android calls onCreate on the main thread. The caller runs on
                // Gentlee's worker thread; wait until startForeground completes
                // before a short task can reach its finally/stop branch.
                if (!ready.await(4, TimeUnit.SECONDS)) {
                    stopAfterStart = true
                    throw IllegalStateException("Android did not start the Agent task service in time.")
                }
            } catch (error: Exception) {
                stopAfterStart = true
                if (pendingStart === ready) pendingStart = null
                throw error
            }
        }

        fun stop(context: Context) {
            val pending = pendingStart
            if (stopAfterStart || (pending != null && pending.count != 0L)) {
                stopAfterStart = true
                return
            }
            context.stopService(Intent(context, AgentTaskForegroundService::class.java))
        }

        fun notifyCompletion(context: Context, result: String) {
            val manager = context.getSystemService(NotificationManager::class.java)
            if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
                NotificationChannel(RESULT_CHANNEL, "Gentlee Agent results",
                    NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    setSound(android.provider.Settings.System.DEFAULT_NOTIFICATION_URI, null)
                })
            if (!manager.areNotificationsEnabled()) return
            val intent = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            val pending = PendingIntent.getActivity(context, 4108, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, RESULT_CHANNEL)
                else Notification.Builder(context)
            val summary = "Task ended. Open Gentlee to review the result."
            val notification = builder.setSmallIcon(R.drawable.ic_tile_assistant)
                .setContentTitle("Gentlee Agent")
                .setContentText(summary)
                .setCategory(Notification.CATEGORY_STATUS)
                .setPriority(Notification.PRIORITY_HIGH)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(pending)
                .setAutoCancel(true).build()
            try { manager.notify(NOTIFICATION_ID + 1, notification) }
            catch (_: SecurityException) { /* Android 13+ notification permission is optional. */ }
        }
    }

    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= 26) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(
                CHANNEL, "Gentlee Agent task", NotificationManager.IMPORTANCE_LOW))
        }
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL)
            else Notification.Builder(this)
        val notification = builder.setSmallIcon(R.drawable.ic_tile_assistant)
            .setContentTitle("Gentlee Agent")
            .setContentText("Working on your requested screen task")
            .setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIFICATION_ID, notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            } else startForeground(NOTIFICATION_ID, notification)
        } finally {
            pendingStart?.countDown()
        }
        Log.i("GentleeAgent", "foreground_task_service_started")
        if (stopAfterStart) stopSelf()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // A second start of an already-running foreground service skips onCreate.
        pendingStart?.countDown()
        if (stopAfterStart) stopSelf(startId)
        return START_NOT_STICKY
    }
    override fun onBind(intent: Intent?): IBinder? = null
}
