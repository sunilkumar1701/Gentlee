package com.gentlee.local

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.ContactsContract
import android.provider.Settings
import com.facebook.react.bridge.ReactApplicationContext
import com.gentlee.voice.AgentOverlayWindow
import com.gentlee.voice.GentleeAssistantOverlayActivity
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

/** Direct Android actions used by the reference project, with explicit command validation. */
internal class ReferenceActionTool(private val app: ReactApplicationContext) {
    sealed class Command {
        data class Dial(val person: String) : Command()
        data class Sms(val person: String, val body: String) : Command()
        data class Volume(val percent: Int) : Command()
        data class Brightness(val percent: Int) : Command()
        data class Email(val address: String, val body: String?) : Command()
        data class Url(val address: String) : Command()
        data class ContactLookup(val person: String) : Command()
        data object Recents : Command()
        data object Notifications : Command()
    }

    companion object {
        fun parse(text: String): Command? {
            val goal = text.trim()
            Regex("(?i)^(?:please\\s+)?(?:call|dial)\\s+(?:to\\s+)?([\\p{L}\\p{N}+() ._-]{2,70})[.!]?$" )
                .matchEntire(goal)?.let { return Command.Dial(it.groupValues[1].trim()) }
            Regex("(?i)^(?:please\\s+)?(?:send\\s+(?:an?\\s+)?sms|text)\\s+(?:to\\s+)?([\\p{L}\\p{N}+() ._-]{2,70}?)\\s+(?:saying|with|:|message)\\s+(.{1,200})$" )
                .matchEntire(goal)?.let { return Command.Sms(it.groupValues[1].trim(),
                    it.groupValues[2].trim().trim('\"', '\'', ' ')) }
            Regex("(?i)^(?:please\\s+)?send\\s+(.{1,200}?)\\s+(?:as\\s+(?:an?\\s+)?)?sms\\s+to\\s+([\\p{L}\\p{N}+() ._-]{2,70})$" )
                .matchEntire(goal)?.let { return Command.Sms(it.groupValues[2].trim(),
                    it.groupValues[1].trim().trim('\"', '\'', ' ')) }
            Regex("(?i)^(?:please\\s+)?set\\s+(?:the\\s+)?(?:media\\s+)?volume\\s+(?:to|at)\\s+(\\d{1,3})%?[.!]?$" )
                .matchEntire(goal)?.let { val level = it.groupValues[1].toIntOrNull()
                    return level?.takeIf { value -> value in 0..100 }?.let(Command::Volume) }
            Regex("(?i)^(?:please\\s+)?set\\s+(?:the\\s+)?(?:screen\\s+)?brightness\\s+(?:to|at)\\s+(\\d{1,3})%?[.!]?$" )
                .matchEntire(goal)?.let { val level = it.groupValues[1].toIntOrNull()
                    return level?.takeIf { value -> value in 0..100 }?.let(Command::Brightness) }
            Regex("(?i)^(?:please\\s+)?(?:send\\s+(?:an?\\s+)?email|email)\\s+(?:to\\s+)?([^\\s@]+@[^\\s@]+\\.[^\\s@]+)(?:\\s+(?:saying|with body)\\s+(.{1,200}))?[.!]?$" )
                .matchEntire(goal)?.let { return Command.Email(it.groupValues[1],
                    it.groupValues[2].ifBlank { null }) }
            Regex("(?i)^(?:please\\s+)?open\\s+(https?://[^\\s]{4,500})$" )
                .matchEntire(goal)?.let { return Command.Url(it.groupValues[1]) }
            Regex("(?i)^(?:please\\s+)?(?:find|search for)\\s+contact\\s+([\\p{L}\\p{N} ._-]{2,70})[.!]?$" )
                .matchEntire(goal)?.let { return Command.ContactLookup(it.groupValues[1].trim()) }
            if (Regex("(?i)^(?:please\\s+)?(?:open|show)\\s+(?:the\\s+)?(?:recent apps|recents)[.!]?$" )
                    .matches(goal)) return Command.Recents
            if (Regex("(?i)^(?:please\\s+)?(?:open|show)\\s+(?:the\\s+)?notifications?\\s*(?:panel|shade)?[.!]?$" )
                    .matches(goal)) return Command.Notifications
            return null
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

    internal fun phoneNumber(person: String, allowed: () -> Boolean): String? {
        val normalized = person.replace(Regex("[ ()-]"), "")
        if (Regex("\\+?[0-9]{6,15}").matches(normalized)) return normalized
        if (!Regex("[\\p{L}][\\p{L}\\p{N} ._-]{1,69}").matches(person)) return null
        if (app.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            val requested = onMain {
                val activity = app.currentActivity ?: return@onMain false
                activity.requestPermissions(arrayOf(Manifest.permission.READ_CONTACTS), 6201)
                true
            }
            if (!requested) return null
            val deadline = SystemClock.elapsedRealtime() + 15_000L
            while (allowed() && SystemClock.elapsedRealtime() < deadline &&
                app.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED)
                Thread.sleep(250)
        }
        if (!allowed() || app.checkSelfPermission(Manifest.permission.READ_CONTACTS) !=
            PackageManager.PERMISSION_GRANTED) return null
        val numbers = linkedSetOf<String>()
        val columns = arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER)
        app.contentResolver.query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, columns,
            "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} LIKE ?",
            arrayOf("%$person%"), null)?.use { cursor ->
            while (cursor.moveToNext() && numbers.size < 3) {
                val display = cursor.getString(0).orEmpty()
                val number = cursor.getString(1).orEmpty().replace(Regex("[ ()-]"), "")
                if (display.contains(person, true) && Regex("\\+?[0-9]{6,15}").matches(number))
                    numbers.add(number)
            }
        }
        return numbers.singleOrNull()
    }

    fun run(command: Command, allowed: () -> Boolean): String {
        if (!AgentActionGate.mayExecute(allowed())) return AgentActionGate.pausedReply
        fun numberFailure(person: String): String =
            if (app.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED &&
                !Regex("\\+?[0-9]{6,15}").matches(person.replace(Regex("[ ()-]"), "")))
                "Grant Contacts permission in Android, then retry $person. No call or message was made."
            else "I could not verify one phone number for $person. No call or message was made."
        return when (command) {
            is Command.Dial -> {
                "Use the live Phone screen task to place this call."
            }
            is Command.Sms -> {
                "Use the live Messages screen task to send this SMS."
            }
            is Command.Volume -> {
                val audio = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                val target = (max * command.percent / 100f).toInt().coerceIn(0, max)
                audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI)
                val actual = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
                if (actual == target) "Media volume is at device step $actual of $max (requested ${command.percent}%)."
                    else "Android did not set the requested media volume."
            }
            is Command.Brightness -> {
                launch(Intent(Settings.ACTION_DISPLAY_SETTINGS),
                    "Opened Display settings. Gentlee has not changed brightness; this device needs a verified visible slider action.")
            }
            is Command.Email -> {
                "Use the live email app screen task to prepare this draft."
            }
            is Command.Url -> "Use the live browser screen task to open this page."
            is Command.ContactLookup -> {
                val number = phoneNumber(command.person, allowed)
                if (number == null) "I could not verify one contact and phone number for ${command.person}."
                    else "Found one phone number for ${command.person}: $number"
            }
            Command.Recents, Command.Notifications -> {
                val service = GentleeAccessibilityService.connected
                    ?: return GentleeAccessibilityService.connectionMessage(app)
                val opened = onMain {
                    if (command == Command.Recents) service.openRecentsForRequest()
                    else service.openNotificationsForRequest()
                }
                if (opened) "Android accepted the ${if (command == Command.Recents) "Recents" else "notifications"} panel request."
                    else "Android rejected the panel request."
            }
        }
    }

    private fun completeVisibleAction(allowed: () -> Boolean, name: String,
        action: (GentleeAccessibilityService) -> String): String {
        GentleeAccessibilityService.screenTaskRunning = true
        try {
            val deadline = SystemClock.elapsedRealtime() + 10_000L
            while (SystemClock.elapsedRealtime() < deadline) {
                if (!allowed()) return "Task cancelled; no $name action was requested."
                val service = GentleeAccessibilityService.connected
                    ?: return GentleeAccessibilityService.connectionMessage(app)
                val result = onMain { action(service) }
                if (!result.startsWith("WAITING_FOR_")) return result
                Thread.sleep(300)
            }
            return "The $name app did not expose the verified recipient and action control. No final action was taken."
        } finally {
            GentleeAccessibilityService.screenTaskRunning = false
        }
    }

    private fun launch(intent: Intent, result: String): String = try {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        onMain {
            AgentOverlayWindow.show(app)
            val overlay = GentleeAssistantOverlayActivity.currentOverlayActivity
            if (overlay != null && !overlay.isFinishing) {
                overlay.startActivity(intent)
                overlay.finish()
            } else app.currentActivity?.startActivity(intent) ?: app.startActivity(intent)
        }
        result
    } catch (_: android.content.ActivityNotFoundException) {
        "No compatible Android app is available for this action."
    } catch (_: SecurityException) {
        "Android did not permit this action."
    }
}
