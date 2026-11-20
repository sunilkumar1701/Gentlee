package com.gentlee.voice

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.facebook.react.bridge.Arguments

/** One platform recognizer provides both dictation and microphone RMS on the UI thread. */
internal class OverlayDictation(private val activity: GentleeAssistantOverlayActivity) {
    private val handler = Handler(Looper.getMainLooper())
    private var active: Session? = null

    fun start(id: Int) {
        check(active == null) { "Dictation is already active." }
        check(activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            "Allow microphone access to use dictation."
        }
        check(SpeechRecognizer.isRecognitionAvailable(activity)) {
            "This phone has no available Android speech recognition service."
        }

        val session = Session(id, SpeechRecognizer.createSpeechRecognizer(activity))
        active = session
        try {
            session.recognizer.setRecognitionListener(session)
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            }
            session.setTimeout(12_000, "The speech service did not start. Try again.")
            session.recognizer.startListening(intent)
        } catch (error: Exception) {
            release(session, cancel = true)
            throw error
        }
    }

    fun confirm(id: Int) {
        val session = active?.takeIf { it.id == id } ?: return
        if (session.finishing) return
        session.onEndOfSpeech()
        try {
            session.recognizer.stopListening()
        } catch (_: Exception) {
            fail(session, "Couldn’t finish dictation. Your draft is still here.")
        }
    }

    fun cancel(id: Int? = null, interrupted: Boolean = false) {
        val session = active?.takeIf { id == null || it.id == id } ?: return
        release(session, cancel = true)
        if (interrupted) event(session.id, "interrupted")
    }

    private fun release(session: Session, cancel: Boolean) {
        if (active != session) return
        active = null
        session.timeout?.let(handler::removeCallbacks)
        try {
            if (cancel) session.recognizer.cancel()
        } finally {
            session.recognizer.destroy()
        }
    }

    private fun fail(session: Session, reason: String) {
        release(session, cancel = true)
        event(session.id, "error", text = reason)
    }

    private fun event(id: Int, state: String, text: String? = null, rms: Float? = null) {
        val data = Arguments.createMap().apply {
            putInt("id", id)
            putString("state", state)
            if (text != null) putString("text", text)
            if (rms != null) putDouble("rms", rms.toDouble())
        }
        VoiceAssistantModule.dispatchEvent("GentleeOverlayDictation", data)
    }

    private inner class Session(val id: Int, val recognizer: SpeechRecognizer) : RecognitionListener {
        var timeout: Runnable? = null
        var finishing = false
        private var lastLevelAt = 0L

        fun setTimeout(delay: Long, message: String) {
            timeout?.let(handler::removeCallbacks)
            timeout = Runnable {
                if (active == this) fail(this, message)
            }.also { handler.postDelayed(it, delay) }
        }

        override fun onReadyForSpeech(params: Bundle?) {
            if (active != this || finishing) return
            setTimeout(10_000, "No speech detected. Tap the microphone to try again.")
            event(id, "listening")
        }

        override fun onBeginningOfSpeech() {
            if (active == this && !finishing) {
                timeout?.let(handler::removeCallbacks)
                timeout = Runnable { confirm(id) }.also { handler.postDelayed(it, 60_000) }
            }
        }

        override fun onRmsChanged(rmsdB: Float) {
            if (active != this || finishing || !rmsdB.isFinite()) return
            val now = SystemClock.elapsedRealtime()
            if (now - lastLevelAt < 50) return
            lastLevelAt = now
            event(id, "level", rms = rmsdB)
        }

        override fun onEndOfSpeech() {
            if (active != this || finishing) return
            finishing = true
            setTimeout(10_000, "The speech service couldn’t finish transcribing.")
            event(id, "transcribing")
        }

        override fun onResults(results: Bundle?) {
            if (active != this) return
            val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                ?.firstOrNull()?.trim().orEmpty()
            release(this, cancel = false)
            if (text.isBlank()) {
                event(id, "error", text = "No speech was recognised. You can try again.")
            } else {
                event(id, "result", text = text)
            }
        }

        override fun onError(error: Int) {
            if (active != this) return
            val message = when (error) {
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                    "Microphone access is unavailable. Check Gentlee’s microphone permission."
                SpeechRecognizer.ERROR_AUDIO, SpeechRecognizer.ERROR_RECOGNIZER_BUSY ->
                    "The microphone is busy or unavailable. Try again."
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                    "The speech service could not connect. You can keep typing."
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT, SpeechRecognizer.ERROR_NO_MATCH ->
                    "No speech was recognised. You can try again."
                SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
                    "This language is unavailable in your phone’s speech service."
                else -> "Couldn’t transcribe speech. You can keep typing or try again."
            }
            release(this, cancel = false)
            event(id, "error", text = message)
        }

        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onPartialResults(partialResults: Bundle?) = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }
}
