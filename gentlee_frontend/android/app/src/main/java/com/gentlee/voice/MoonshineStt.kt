package com.gentlee.voice

import android.content.Context
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.WritableMap
import ai.moonshine.voice.AssetDownloader
import ai.moonshine.voice.JNI
import ai.moonshine.voice.ModelSpec
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.Properties
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** The only production STT pack. No constructor, status call, or screen visit downloads it. */
internal object MoonshineStt {
    const val VERSION = "quantized_26_11_02"
    const val RUNTIME_VERSION = "0.1.6"
    const val ARCH = JNI.MOONSHINE_MODEL_ARCH_SMALL_STREAMING
    private data class Asset(val name: String, val bytes: Long, val crc: String)
    // Native dependency catalog from moonshine-voice 0.1.6, en + SMALL_STREAMING.
    private val assets = listOf(
        Asset("adapter.ort", 2870320, "yw6hxQ=="),
        Asset("cross_kv.ort", 5356496, "1rJswQ=="),
        Asset("decoder_kv.ort", 82043616, "+Q3U0Q=="),
        Asset("encoder.ort", 44148536, "vJtYUQ=="),
        Asset("frontend.model.ort", 26992, "PJW8eA=="),
        Asset("frontend.weights.ort", 7769416, "Fdny+w=="),
        Asset("streaming_config.json", 512, "dPbFiw=="),
        Asset("tokenizer.bin", 249974, "B7s10Q=="),
    )
    private val downloadBytes = assets.sumOf { it.bytes }
    private val crcTable = IntArray(256) { index ->
        var value = index
        repeat(8) { value = if (value and 1 != 0) (value ushr 1) xor 0x82F63B78.toInt() else value ushr 1 }
        value
    }
    private val executor = Executors.newSingleThreadExecutor()
    private val busy = AtomicBoolean(false)
    @Volatile private var progress: WritableMap? = null
    @Volatile private var lastError: String? = null

    private fun root(context: Context) = File(context.noBackupFilesDir, "model-packs/moonshine-small-streaming-en")
    fun directory(context: Context) = File(root(context), VERSION)
    private fun staging(context: Context) = File(root(context), "$VERSION.staging")
    private fun spec() = ModelSpec.stt("en", ARCH, false, false)
    private fun digest(file: File): String {
        val sha = MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val buffer = ByteArray(131072)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                sha.update(buffer, 0, n)
            }
        }
        return sha.digest().joinToString("") { "%02x".format(it) }
    }
    private fun crc32c(file: File): String {
        var value = -1
        file.inputStream().buffered().use { input ->
            val buffer = ByteArray(131072)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                for (i in 0 until n) value = crcTable[(value xor buffer[i].toInt()) and 255] xor (value ushr 8)
            }
        }
        val result = value.inv()
        return android.util.Base64.encodeToString(byteArrayOf(
            (result ushr 24).toByte(), (result ushr 16).toByte(),
            (result ushr 8).toByte(), result.toByte()), android.util.Base64.NO_WRAP)
    }
    private fun files(dir: File): List<File> = dir.walkTopDown().filter {
        it.isFile && it.name != "manifest.properties" && !it.name.endsWith(".part")
    }.toList()
    private fun valid(dir: File): Boolean {
        val marker = File(dir, "manifest.properties")
        if (!marker.isFile || !AssetDownloader().isModelPresent(dir, spec())) return false
        val props = Properties()
        FileInputStream(marker).use { props.load(it) }
        if (props.getProperty("version") != VERSION || props.getProperty("arch") != ARCH.toString()) return false
        val present = files(dir)
        if (present.size != props.getProperty("count")?.toIntOrNull()) return false
        if (assets.map { it.name }.toSet() != present.map { it.name }.toSet()) return false
        return present.all { file ->
            val name = file.relativeTo(dir).invariantSeparatorsPath
            file.length() == assets.first { it.name == name }.bytes &&
                file.length().toString() == props.getProperty("$name.size") &&
                digest(file) == props.getProperty("$name.sha256")
        }
    }
    fun installed(context: Context): Boolean = try { valid(directory(context)) } catch (_: Exception) { false }
    fun status(context: Context): WritableMap {
        val ready = installed(context)
        val size = if (ready) files(directory(context)).sumOf { it.length() } else 0L
        return Arguments.createMap().apply {
            putString("model", "Moonshine v2 Small Streaming")
            putString("version", VERSION)
            putString("runtimeVersion", RUNTIME_VERSION)
            putDouble("downloadBytes", downloadBytes.toDouble())
            putString("state", if (busy.get()) "downloading" else if (ready) "installed" else if (lastError != null) "failed" else if (staging(context).exists()) "incomplete" else "not_installed")
            putBoolean("installed", ready)
            putDouble("installedBytes", size.toDouble())
            lastError?.let { putString("error", it) }
            progress?.let { putMap("progress", it) }
        }
    }
    fun statusAsync(context: Context, promise: Promise) {
        executor.execute {
            try { promise.resolve(status(context)) }
            catch (error: Exception) { promise.reject("STT_STATUS", error) }
        }
    }
    private fun emit(context: Context) {
        VoiceAssistantModule.dispatchEvent("GentleeSttStatus", status(context))
    }
    fun install(context: Context, promise: Promise) {
        if (!busy.compareAndSet(false, true)) {
            promise.reject("STT_BUSY", "Voice model installation is already running.")
            return
        }
        lastError = null
        executor.execute {
            try {
                if (installed(context)) { busy.set(false); promise.resolve(status(context)); return@execute }
                val stage = staging(context)
                if (stage.exists() && !stage.deleteRecursively()) error("Cannot clear the incomplete voice model download.")
                if (!stage.exists() && !stage.mkdirs()) error("Cannot create private voice model storage.")
                val downloader = AssetDownloader()
                downloader.ensureModelPresent(stage, spec()) { path, index, total, done, size ->
                    progress = Arguments.createMap().apply {
                        putString("file", path)
                        putInt("fileIndex", index)
                        putInt("fileCount", total)
                        putDouble("bytes", done.toDouble())
                        putDouble("totalBytes", size.toDouble())
                    }
                    VoiceAssistantModule.dispatchEvent("GentleeSttStatus", status(context))
                }
                if (!downloader.isModelPresent(stage, spec())) error("The voice model download is incomplete.")
                val downloaded = files(stage)
                if (assets.map { it.name }.toSet() != downloaded.map { it.name }.toSet()) error("The voice model file list is incomplete.")
                for (asset in assets) {
                    val file = File(stage, asset.name)
                    if (file.length() != asset.bytes || crc32c(file) != asset.crc)
                        error("Voice model integrity check failed for ${asset.name}.")
                }
                val manifest = Properties().apply {
                    setProperty("version", VERSION)
                    setProperty("arch", ARCH.toString())
                    setProperty("count", downloaded.size.toString())
                    downloaded.forEach { file ->
                        val name = file.relativeTo(stage).invariantSeparatorsPath
                        setProperty("$name.size", file.length().toString())
                        setProperty("$name.sha256", digest(file))
                    }
                }
                FileOutputStream(File(stage, "manifest.properties.part")).use { out ->
                    manifest.store(out, "Moonshine STT pack verification")
                    out.fd.sync()
                }
                if (!File(stage, "manifest.properties.part").renameTo(File(stage, "manifest.properties"))) error("Cannot finalize the voice model manifest.")
                if (!valid(stage)) error("Voice model integrity check failed.")
                val destination = directory(context)
                if (destination.exists()) {
                    // A corrupt pack is only replaced after the explicit Install action.
                    destination.deleteRecursively()
                }
                if (!stage.renameTo(destination)) error("Cannot finalize the voice model installation.")
                progress = null
                busy.set(false)
                promise.resolve(status(context))
            } catch (error: Exception) {
                lastError = error.message ?: "Voice model installation failed."
                progress = null
                promise.reject("STT_INSTALL", lastError, error)
            } finally {
                busy.set(false)
                emit(context)
            }
        }
    }
}
