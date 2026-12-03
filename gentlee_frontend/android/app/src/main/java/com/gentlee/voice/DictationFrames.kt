package com.gentlee.voice

import java.util.concurrent.LinkedBlockingQueue

/** Capture can continue while inference is busy; the terminal marker follows every captured frame. */
internal class DictationFrames {
    private val frames = LinkedBlockingQueue<ShortArray>()

    fun offer(samples: ShortArray, count: Int) {
        require(count in 1..samples.size)
        frames.add(samples.copyOf(count))
    }

    fun finish() { frames.add(ShortArray(0)) }

    /** Returns null only after all previously offered audio has been consumed. */
    fun take(): ShortArray? = frames.take().takeIf { it.isNotEmpty() }
}

/** PCM16 is already mono at 16 kHz. Scale only; do not apply gain or resample. */
internal fun pcm16ToFloat(samples: ShortArray): FloatArray =
    FloatArray(samples.size) { samples[it] / 32768f }

/** One entry per Moonshine line; final text supersedes partial text without duplication. */
internal class DictationTranscript {
    private data class Line(val text: String, val complete: Boolean)
    private val lines = LinkedHashMap<Long, Line>()

    @Synchronized fun update(id: Long, text: String, completed: Boolean) {
        if (lines[id]?.complete != true) lines[id] = Line(text, completed)
    }

    @Synchronized fun text(): String = lines.values.map { it.text.trim() }
        .filter { it.isNotEmpty() }.joinToString(" ")
}
