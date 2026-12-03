package com.gentlee.local

import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import com.facebook.react.bridge.ReactApplicationContext
import com.gentlee.voice.AgentOverlayWindow
import com.gentlee.voice.GentleeAssistantOverlayActivity
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

/** Opens one app's notification page and changes only a uniquely observed master switch. */
internal class AppNotificationTask(private val app: ReactApplicationContext) {
    companion object {
        private val command = Regex(
            "(?i)^\\s*(?:please\\s+)?turn\\s+(on|off)\\s+(?:the\\s+)?(.+?)\\s+notifications?\\s*[.!?]?\\s*$"
        )
        private val reversed = Regex(
            "(?i)^\\s*(?:please\\s+)?turn\\s+(on|off)\\s+notifications?\\s+(?:for|of)\\s+(.+?)\\s*[.!?]?\\s*$"
        )
        fun parse(goal: String): Pair<String, Boolean>? {
            val match = command.matchEntire(goal) ?: reversed.matchEntire(goal) ?: return null
            val name = match.groupValues[2].trim().removeSuffix(" app").trim()
            if (name.length !in 2..48) return null
            return name to match.groupValues[1].equals("on", true)
        }
    }

    private val main = Handler(Looper.getMainLooper())
    private fun <T> onMain(action: () -> T): T {
        val result = CompletableFuture<T>()
        check(main.post { try { result.complete(action()) } catch (error: Exception) {
            result.completeExceptionally(error)
        } })
        return result.get(5, TimeUnit.SECONDS)
    }

    fun run(name: String, enabled: Boolean, allowed: () -> Boolean): String {
        if (!AgentActionGate.mayExecute(allowed())) return AgentActionGate.pausedReply
        if (Build.VERSION.SDK_INT < 26) return "Android does not expose this app notification settings page."
        val launchers = app.packageManager.queryIntentActivities(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
        val matching = launchers.filter { it.loadLabel(app.packageManager).toString().equals(name, true) }
            .map { it.activityInfo.packageName }.distinct()
        if (matching.size != 1) return "I could not identify one installed app named $name. No setting was changed."
        val service = GentleeAccessibilityService.connected
            ?: return GentleeAccessibilityService.connectionMessage(app)
        if (!allowed()) return "Task cancelled."
        val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, matching.single())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val opened = onMain {
            try {
                AgentOverlayWindow.show(app)
                val overlay = GentleeAssistantOverlayActivity.currentOverlayActivity
                if (overlay != null && !overlay.isFinishing) {
                    overlay.startActivity(intent)
                    overlay.finish()
                } else app.startActivity(intent)
                true
            } catch (_: android.content.ActivityNotFoundException) { false }
        }
        if (!opened) return "Android did not provide an app notification settings screen."
        GentleeAccessibilityService.screenTaskRunning = true
        try {
            var tapped = false
            val deadline = SystemClock.elapsedRealtime() + 12_000L
            while (SystemClock.elapsedRealtime() < deadline) {
                if (!allowed()) return "Task cancelled."
                Thread.sleep(350)
                val result = onMain { service.appNotificationSwitch(name, enabled, !tapped) }
                if (result.contains("already ${if (enabled) "on" else "off"}"))
                    return if (tapped) "$name notifications are ${if (enabled) "on" else "off"}; Android showed the requested switch state."
                        else "$name notifications are already ${if (enabled) "on" else "off"}."
                if (result.startsWith("Android accepted")) tapped = true
                else if (result.contains("No setting was changed") || result.contains("No change was verified"))
                    return result
            }
            return if (tapped) "Android accepted the notification switch tap, but Gentlee could not verify the final state. Check Settings."
                else "Android did not expose a verified $name notification switch. No setting was changed."
        } finally {
            GentleeAccessibilityService.screenTaskRunning = false
        }
    }
}
