package com.gentlee.voice

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DictationFramesTest {
    @Test fun queuedAudioDrainsInOrderBeforeEndMarker() {
        val frames = DictationFrames()
        val source = shortArrayOf(10, 20, 30)
        frames.offer(source, 2)
        source[0] = 99
        frames.offer(shortArrayOf(40), 1)
        frames.finish()
        assertArrayEquals(shortArrayOf(10, 20), frames.take())
        assertArrayEquals(shortArrayOf(40), frames.take())
        assertNull(frames.take())
    }

    @Test fun pcm16ConversionPreservesOrderAndFullScale() {
        assertArrayEquals(floatArrayOf(-1f, 0f, 32767f / 32768f),
            pcm16ToFloat(shortArrayOf(Short.MIN_VALUE, 0, Short.MAX_VALUE)), 0f)
    }

    @Test fun completedLinesReplacePartialsWithoutDuplication() {
        val lines = DictationTranscript()
        lines.update(90, "Please op", false)
        lines.update(90, "Please open", false)
        lines.update(90, "Please open", true)
        lines.update(90, "Please op", false)
        lines.update(10, "the notes app", true)
        assertEquals("Please open the notes app", lines.text())
    }
}
