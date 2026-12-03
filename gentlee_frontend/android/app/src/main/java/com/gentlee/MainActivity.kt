package com.gentlee

import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.gentlee.voice.GentleeAssistantOverlayActivity
import com.gentlee.voice.VoiceAssistantModule
import com.gentlee.voice.AgentOverlayWindow

class MainActivity : ReactActivity() {
    internal val dictation by lazy { com.gentlee.voice.OverlayDictation(this) }

    override fun onPause() {
        dictation.cancel(interrupted = true)
        super.onPause()
    }

    companion object {
        @Volatile
        private var foregroundActivity: MainActivity? = null

        fun isForegroundForTile(): Boolean = foregroundActivity != null
    }

    override fun getMainComponentName(): String = "Gentlee"

    override fun createReactActivityDelegate(): ReactActivityDelegate =
        DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleLaunchIntent(intent)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleLaunchIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        foregroundActivity = this
        AgentOverlayWindow.dismiss()
        GentleeAssistantOverlayActivity.finishCurrentOverlay()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) foregroundActivity = this
    }

    // Losing focus to the notification shade does not clear the foreground snapshot.
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        clearForeground()
    }

    override fun onStop() {
        clearForeground()
        super.onStop()
    }

    private fun clearForeground() {
        if (foregroundActivity == this) foregroundActivity = null
    }

    private fun handleLaunchIntent(intent: Intent?) {
        VoiceAssistantModule.clearAssistantShortcut()
        if (intent?.action == Intent.ACTION_MAIN) {
            VoiceAssistantModule.emitOverlayEvent("GentleeMainAppOpened")
        }
        if (intent?.action == VoiceAssistantModule.ACTION_OPEN_CONVERSATION) {
            intent.getStringExtra(VoiceAssistantModule.EXTRA_CONVERSATION_ID)?.let {
                VoiceAssistantModule.receiveConversation(it)
            }
            return
        }
        if (intent?.action == VoiceAssistantModule.ACTION_IN_APP_ASSISTANT) {
            setIntent(Intent(Intent.ACTION_MAIN))
            VoiceAssistantModule.receiveAssistantShortcut()
        }
    }
}
