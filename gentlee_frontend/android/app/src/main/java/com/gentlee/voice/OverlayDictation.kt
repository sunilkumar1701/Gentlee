package com.gentlee.voice

import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.SystemClock
import ai.moonshine.voice.Transcriber
import ai.moonshine.voice.TranscriptEvent
import com.facebook.react.bridge.Arguments
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.log10

/** One foreground microphone pipeline for both chat and floating chat. */
internal class OverlayDictation(private val activity: Activity) {
    private class Session(val id: Int) {
        @Volatile var cancelled = false
        @Volatile var finished = false
        @Volatile var captureStop = false
    }
    companion object {
        private val worker = Executors.newSingleThreadExecutor()
        private val owner = AtomicReference<Session?>(null)
    }
    @Volatile private var current: Session? = null
    fun start(id: Int) {
        check(activity.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            "Allow microphone access first."
        }
        val session = Session(id)
        check(owner.compareAndSet(null, session)) { "The microphone is busy." }
        current = session
        worker.execute {
            try { recognize(session) }
            catch (error: Exception) { event(session, "error", error.message ?: "Dictation failed.") }
            catch (_: UnsatisfiedLinkError) { event(session, "error", "Speech recognition is unavailable on this CPU.") }
            finally { owner.compareAndSet(session, null); if (current === session) current = null }
        }
    }
    fun confirm(id: Int) { current?.takeIf { it.id == id }?.finished = true }
    fun cancel(id: Int? = null, interrupted: Boolean = false) {
        current?.takeIf { id == null || it.id == id }?.let {
            if (interrupted) event(it, "interrupted", "Dictation stopped.")
            it.cancelled = true
        }
    }
    private fun event(s: Session, state: String, text: String? = null, rms: Double? = null) {
        if (s.cancelled) return
        VoiceAssistantModule.dispatchEvent("GentleeOverlayDictation", Arguments.createMap().apply {
            putInt("id", s.id)
            putString("state", state)
            if (text != null) putString("text", text)
            if (rms != null) putDouble("rms", rms)
        })
    }
    private fun recognize(s: Session) {
        check(MoonshineStt.installed(activity)) { "The voice model is incomplete. Tap the microphone to install it again." }
        val transcriber = Transcriber()
        val lines = DictationTranscript()
        transcriber.addListener { update ->
            when (update) {
                is TranscriptEvent.LineCompleted -> lines.update(update.line.id, update.line.text.orEmpty(), true)
                is TranscriptEvent.LineTextChanged -> lines.update(update.line.id, update.line.text.orEmpty(), false)
                else -> Unit
            }
        }
        try {
            event(s, "starting")
            transcriber.loadFromFiles(MoonshineStt.directory(activity).absolutePath, MoonshineStt.ARCH)
            // Supported by the pinned 0.1.6 streaming SDK. Keep this small: excessive bias harms ordinary words.
            transcriber.setKeyterms(listOf("Gentlee", "WhatsApp", "Arun", "Victus", "ASUS",
                "React Native", "FastAPI", "Qwen", "Moonshine", "GitHub", "Accessibility Service"))
            if (s.cancelled) return
            val min = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            check(min > 0) { "16 kHz microphone input is unavailable." }
            val manager = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val focusListener = AudioManager.OnAudioFocusChangeListener { focus ->
                if (focus < 0) s.cancelled = true
            }
            val focus = manager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            check(focus == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { "Audio is in use by another app." }
            // Two seconds of device buffer absorbs short scheduler stalls; reads still deliver 100 ms chunks.
            val mic = try {
                AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, 64000))
            } catch (error: Exception) {
                manager.abandonAudioFocus(focusListener)
                throw error
            }
            val frames = DictationFrames()
            val captureFailure = AtomicReference<Exception?>(null)
            var capture: Thread? = null
            var streamStarted = false
            try {
                if (s.cancelled) return
                transcriber.start()
                streamStarted = true
                mic.startRecording()
                check(mic.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "The microphone is busy." }
                event(s, "listening")
                capture = Thread({
                    val raw = ShortArray(1600)
                    val started = SystemClock.elapsedRealtime()
                    try {
                        while (!s.cancelled && !s.finished && !s.captureStop &&
                            SystemClock.elapsedRealtime() - started < 30000) {
                            val n = mic.read(raw, 0, raw.size, AudioRecord.READ_BLOCKING)
                            check(n > 0) { "Microphone capture was interrupted." }
                            frames.offer(raw, n)
                        }
                    } catch (error: Exception) {
                        captureFailure.set(error)
                    } finally {
                        try { mic.stop() } catch (error: Exception) {
                            captureFailure.compareAndSet(null, error)
                        }
                        frames.finish()
                    }
                }, "GentleeSttCapture").apply { start() }
                while (true) {
                    val raw = frames.take() ?: break
                    if (s.cancelled) continue
                    val pcm = pcm16ToFloat(raw)
                    val energy = pcm.sumOf { (it * it).toDouble() } / raw.size
                    event(s, "level", rms = 10 * log10(energy.coerceAtLeast(1e-10)))
                    transcriber.addAudio(pcm, 16000)
                }
                capture?.join()
                if (s.cancelled) return
                captureFailure.get()?.let { throw it }
                event(s, "transcribing")
                transcriber.stop()
                streamStarted = false
                val text = lines.text()
                check(text.isNotBlank()) { "No speech detected. Tap the microphone to retry." }
                event(s, "result", text)
            } finally {
                s.captureStop = true
                capture?.join()
                if (streamStarted) runCatching { transcriber.stop() }
                mic.release()
                manager.abandonAudioFocus(focusListener)
            }
        } finally {
            transcriber.close()
        }
    }
}
