package com.gentlee

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import com.gentlee.voice.VoiceAssistantModule

/** Separates the static shortcut's Android task flags from the main chat task. */
class AssistantShortcutActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null && intent?.action == VoiceAssistantModule.ACTION_IN_APP_ASSISTANT) {
            startActivity(Intent(this, MainActivity::class.java).apply {
                action = VoiceAssistantModule.ACTION_IN_APP_ASSISTANT
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            })
        }
        finish()
    }
}
