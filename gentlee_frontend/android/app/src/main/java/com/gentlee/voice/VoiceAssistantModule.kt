package com.gentlee.voice

import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.view.HapticFeedbackConstants
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.gentlee.R
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/**
 * VoiceAssistantModule
 *
 * React Native bridge module for the two final assistant launch methods:
 *   1. Quick Settings Tile (Gentlee Assistant)
 *   2. Launcher App Shortcut (Open Voice Assistant)
 *
 * Exposes:
 *   - consumePendingActivation()     → Promise<{source: string} | null>
 *   - requestAddQuickSettingsTile()   → Promise<{status: string}>
 *   - checkMicPermission()           → Promise<{granted: boolean}>
 *   - openPermissionSettings()       → opens app system settings
 *
 * The tile launches its own Activity. The launcher shortcut signals the in-app assistant.
 */
class VoiceAssistantModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val TAG = "VoiceAssistantModule"
        const val MODULE_NAME = "GentleeVoiceAssistant"
        const val ACTION_IN_APP_ASSISTANT = "com.gentlee.action.IN_APP_ASSISTANT"
        const val ACTION_OPEN_CONVERSATION = "com.gentlee.action.OPEN_CONVERSATION"
        const val EXTRA_CONVERSATION_ID = "conversation_id"
        private const val EVENT_CONVERSATION_HANDOFF = "GentleeConversationHandoff"

        private val pendingShortcut = AtomicBoolean(false)
        private val pendingConversation = AtomicReference<String?>()
        @Volatile var instance: VoiceAssistantModule? = null

        fun receiveAssistantShortcut() {
            pendingShortcut.set(true)
            emitOverlayEvent("GentleeAssistantShortcut")
        }

        fun clearAssistantShortcut() {
            pendingShortcut.set(false)
        }

        fun receiveConversation(id: String) {
            pendingConversation.set(id)
            emitOverlayEvent(EVENT_CONVERSATION_HANDOFF)
        }

        fun emitOverlayEvent(name: String, presentation: String? = null) {
            val data = presentation?.let { value ->
                Arguments.createMap().apply { putString("presentation", value) }
            }
            dispatchEvent(name, data)
        }

        fun dispatchEvent(name: String, data: WritableMap?) {
            try {
                instance?.sendEvent(name, data)
            } catch (error: Exception) {
                android.util.Log.w(TAG, "Could not dispatch $name", error)
            }
        }
    }

    init {
        instance = this
    }

    override fun initialize() {
        super.initialize()
        instance = this
    }

    override fun onCatalystInstanceDestroy() {
        super.onCatalystInstanceDestroy()
        if (instance == this) {
            instance = null
        }
    }

    override fun getName(): String = MODULE_NAME

    /** Brief view haptic for a chat-message long press. Respects Android haptic settings. */
    @ReactMethod
    fun performChatHaptic(promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null || activity.isFinishing || activity.isDestroyed) {
            promise.resolve(false)
            return
        }
        activity.runOnUiThread {
            val performed = try {
                val view = activity.window?.decorView
                view?.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK) ?: false
            } catch (error: Exception) {
                false
            }
            promise.resolve(performed)
        }
    }

    // -------------------------------------------------------------------------
    // Quick Settings Tile request API (Android 13+ / API 33+)
    // -------------------------------------------------------------------------

    @ReactMethod
    fun requestAddQuickSettingsTile(promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            val map = Arguments.createMap()
            map.putBoolean("supported", false)
            map.putString("status", "manual_only")
            map.putString("reason", "Requires Android 13 or higher for automated prompt")
            promise.resolve(map)
            return
        }

        try {
            val sbm = reactApplicationContext.getSystemService(Context.STATUS_BAR_SERVICE) as? StatusBarManager
            if (sbm == null) {
                val map = Arguments.createMap()
                map.putBoolean("supported", false)
                map.putString("status", "unavailable")
                promise.resolve(map)
                return
            }

            val component = ComponentName(reactApplicationContext, GentleeTileService::class.java)
            val icon = Icon.createWithResource(reactApplicationContext, R.drawable.ic_tile_assistant)
            val label = reactApplicationContext.getString(R.string.quick_settings_tile_label)

            sbm.requestAddTileService(
                component,
                label,
                icon,
                Executors.newSingleThreadExecutor()
            ) { resultCode ->
                val resultStatus = when (resultCode) {
                    StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED -> "tile_added"
                    StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED -> "tile_already_added"
                    StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_NOT_ADDED -> "tile_not_added"
                    else -> "tile_request_dismissed"
                }
                val result = Arguments.createMap().apply {
                    putBoolean("supported", true)
                    putString("status", resultStatus)
                }
                promise.resolve(result)
            }
        } catch (e: Exception) {
            promise.reject("TILE_REQUEST_FAILED", e.message, e)
        }
    }

    // -------------------------------------------------------------------------
    // Microphone permission (used by voice assistant once overlay is open)
    // -------------------------------------------------------------------------

    @ReactMethod
    fun checkMicPermission(promise: Promise) {
        val granted = reactApplicationContext.checkSelfPermission(
            android.Manifest.permission.RECORD_AUDIO
        ) == android.content.pm.PackageManager.PERMISSION_GRANTED
        val map = Arguments.createMap()
        map.putBoolean("granted", granted)
        promise.resolve(map)
    }

    @ReactMethod
    fun openPermissionSettings(promise: Promise) {
        try {
            val intent = Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = android.net.Uri.fromParts("package", reactApplicationContext.packageName, null)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactApplicationContext.startActivity(intent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SETTINGS_OPEN_FAILED", e.message, e)
        }
    }

    // -------------------------------------------------------------------------
    // Dismiss Assistant Overlay Activity
    // -------------------------------------------------------------------------

    @ReactMethod
    fun dismissOverlay(promise: Promise) {
        GentleeAssistantOverlayActivity.finishCurrentOverlay()
        android.os.Handler(android.os.Looper.getMainLooper()).post { AgentOverlayWindow.dismiss() }
        promise.resolve(true)
    }

    // -------------------------------------------------------------------------
    // Seamless transition from Assistant Overlay to Main App (MainActivity)
    // -------------------------------------------------------------------------

    @ReactMethod
    fun openConversation(id: String, promise: Promise) {
        val activity = GentleeAssistantOverlayActivity.currentOverlayActivity
        if (activity == null) {
            promise.resolve(false)
            return
        }
        activity.runOnUiThread {
            if (activity.isFinishing || activity.isDestroyed || !activity.hasWindowFocus()) {
                promise.resolve(false)
                return@runOnUiThread
            }
            try {
                activity.cancelDictation()
                val launchIntent = Intent(activity, com.gentlee.MainActivity::class.java).apply {
                    action = ACTION_OPEN_CONVERSATION
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    putExtra(EXTRA_CONVERSATION_ID, id)
                }
                activity.startActivity(launchIntent)
                activity.finish()
                activity.overridePendingTransition(0, 0)
                promise.resolve(true)
            } catch (error: Exception) {
                promise.reject("GENTLEE_HANDOFF_FAILED", error)
            }
        }
    }

    @ReactMethod
    fun consumePendingConversation(promise: Promise) {
        promise.resolve(pendingConversation.getAndSet(null))
    }

    @ReactMethod
    fun setFloatingChatPresentation(presentation: String, promise: Promise) {
        if (AgentOverlayWindow.isVisible()) {
            android.os.Handler(android.os.Looper.getMainLooper()).post {
                promise.resolve(presentation == "bubble")
            }
            return
        }
        val activity = GentleeAssistantOverlayActivity.currentOverlayActivity
        if (activity == null) {
            promise.resolve(false)
            return
        }
        activity.runOnUiThread {
            if (activity.isFinishing || activity.isDestroyed) {
                promise.resolve(false)
            } else {
                if (presentation == "bubble" && AgentOverlayWindow.show(activity)) {
                    activity.setChatPresentation("bubble")
                    activity.moveTaskToBack(true)
                    promise.resolve(true)
                } else promise.resolve(activity.setChatPresentation(presentation))
            }
        }
    }

    @ReactMethod
    fun getSttModelStatus(promise: Promise) {
        MoonshineStt.statusAsync(reactApplicationContext, promise)
    }

    @ReactMethod
    fun installSttModel(promise: Promise) {
        MoonshineStt.install(reactApplicationContext, promise)
    }

    @ReactMethod
    fun startOverlayDictation(id: Int, promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
            promise.reject("DICTATION_INACTIVE", "Open the floating chat to use dictation.")
            return
        }
        activity.runOnUiThread {
            try {
                when (activity) {
                    is GentleeAssistantOverlayActivity -> activity.startDictation(id)
                    is com.gentlee.MainActivity -> { check(activity.hasWindowFocus()); activity.dictation.start(id) }
                    else -> error("Open the chat to use dictation.")
                }
                promise.resolve(null)
            } catch (error: Exception) {
                promise.reject("DICTATION_UNAVAILABLE", error.message, error)
            }
        }
    }

    @ReactMethod
    fun finishOverlayDictation(id: Int) {
        (reactApplicationContext.currentActivity as? com.gentlee.MainActivity)?.dictation?.confirm(id)
        GentleeAssistantOverlayActivity.currentOverlayActivity?.let { activity ->
            activity.runOnUiThread { activity.confirmDictation(id) }
        }
    }

    @ReactMethod
    fun cancelOverlayDictation(id: Int) {
        (reactApplicationContext.currentActivity as? com.gentlee.MainActivity)?.dictation?.cancel(id)
        GentleeAssistantOverlayActivity.currentOverlayActivity?.let { activity ->
            activity.runOnUiThread { activity.cancelDictation(id) }
        }
    }

    // -------------------------------------------------------------------------
    // Dynamic overlay height for Google Assistant-style bottom anchoring
    // -------------------------------------------------------------------------

    @ReactMethod
    fun setOverlayHeight(dp: Int, promise: Promise) {
        val activity = GentleeAssistantOverlayActivity.currentOverlayActivity
        if (activity != null) {
            activity.runOnUiThread {
                activity.updateWindowHeight(dp)
            }
        }
        promise.resolve(true)
    }

    // -------------------------------------------------------------------------
    // Pending activation (cold start / warm start safe)
    // -------------------------------------------------------------------------

    @ReactMethod
    fun consumeAssistantShortcut(promise: Promise) {
        promise.resolve(pendingShortcut.getAndSet(false))
    }

    // -------------------------------------------------------------------------
    // Helper: emit event to React Native
    // -------------------------------------------------------------------------

    fun sendEvent(eventName: String, params: WritableMap?) {
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }

    // -------------------------------------------------------------------------
    // Required for React Native native module listener contract
    // -------------------------------------------------------------------------

    @ReactMethod
    fun addListener(eventName: String) { /* no-op */ }

    @ReactMethod
    fun removeListeners(count: Int) { /* no-op */ }
}
