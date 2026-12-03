package com.gentlee.local

import android.content.Context
import android.net.Uri
import android.os.StatFs
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection

internal data class PackFile(val name: String, val bytes: Long, val digest: String)
internal data class ModelPack(val id: String, val repo: String, val revision: String, val files: List<PackFile>) {
    val bytes = files.sumOf { it.bytes }
}

internal object Catalog {
    private fun llm(id: String, size: String, revision: String, bytes: Long, digest: String) =
        ModelPack(id, "bartowski/Qwen_Qwen3.5-${size}-GGUF", revision,
            listOf(PackFile("Qwen_Qwen3.5-${size}-Q4_K_M.gguf", bytes, digest)))

    val packs = listOf(
        llm("flash", "0.8B", "f36b1ea49a332ede8fe5f389bbf5b3575ef71f48", 579615840,
            "fb044e93939a70469c905781334f5de1e6c8b608ced6cbc8c9249bd4127d9526"),
        llm("deepmind", "2B", "7d26695454df6de5fbcce2e58681e62dae06ce43", 1396198496,
            "57a1085840f497d764a7fc5d346922dbde961efb54cc792ea81d694fd846a1d8"),
        ModelPack("qwen25_trial", "Qwen/Qwen2.5-1.5B-Instruct-GGUF", "phase2-local-import",
            listOf(PackFile("qwen2.5-1.5b-instruct-q3_k_m.gguf", 924455968,
                "58cb5c05ecef48e82961f1a2be6544145ea26136f69dddda4bbbd092f0e4b993")))
    ).associateBy { it.id }
}

/** All paths and URLs originate in the compiled catalog. One asset worker serializes mutations. */
internal class ModelPacks(context: Context) {
    private val appContext = context
    private val root = File(context.noBackupFilesDir, "model-packs")
    private val verified = java.util.concurrent.ConcurrentHashMap<String, Long>()
    fun directory(pack: ModelPack) = File(File(root, pack.id), pack.revision)
    private fun part(dir: File, file: PackFile) = File(dir, file.name + ".part")

    private fun valid(file: File, spec: PackFile): Boolean {
        if (!file.isFile || file.length() != spec.bytes) return false
        val stamp = file.lastModified()
        if (verified[file.path] == stamp) return true
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val buffer = ByteArray(131072)
            while (true) {
                val n = input.read(buffer)
                if (n == -1) break
                md.update(buffer, 0, n)
            }
        }
        if (md.digest().joinToString("") { "%02x".format(it) } != spec.digest) return false
        verified[file.path] = stamp
        return true
    }

    fun installed(pack: ModelPack) = pack.files.all { valid(File(directory(pack), it.name), it) }

    /** Trial import from an owner-selected file. The digest is the published Qwen GGUF SHA-256. */
    fun importTrial(pack: ModelPack, uri: Uri, progress: (Long) -> Unit) {
        require(pack.id == "qwen25_trial")
        if (installed(pack)) return
        val spec = pack.files.single()
        val dir = directory(pack)
        if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Cannot create private model storage.")
        val temp = part(dir, spec)
        if (temp.exists() && !temp.delete()) throw IOException("Cannot clear an earlier trial import.")
        val free = StatFs(dir.path).availableBytes
        val reserve = 512L * 1024 * 1024
        if (free < spec.bytes + reserve) throw IOException("Need at least ${(spec.bytes + reserve + 1048575) / 1048576} MiB free for verified import and reserve.")
        val md = MessageDigest.getInstance("SHA-256")
        var received = 0L
        try {
            val input = appContext.contentResolver.openInputStream(uri) ?: throw IOException("Cannot open selected file.")
            input.buffered().use { source ->
                FileOutputStream(temp).use { output ->
                    val buffer = ByteArray(131072)
                    while (true) {
                        val n = source.read(buffer)
                        if (n < 0) break
                        if (received + n > spec.bytes) throw IOException("Selected file exceeds the verified model size.")
                        output.write(buffer, 0, n)
                        md.update(buffer, 0, n)
                        received += n
                        progress(received)
                    }
                    output.fd.sync()
                }
            }
            if (received != spec.bytes || md.digest().joinToString("") { "%02x".format(it) } != spec.digest)
                throw IOException("Selected file does not match the verified Qwen trial model.")
            val final = File(dir, spec.name)
            android.system.Os.rename(temp.path, final.path)
            verified[final.path] = final.lastModified()
        } catch (error: Exception) {
            temp.delete()
            throw error
        }
    }

    fun download(pack: ModelPack, cancelled: () -> Boolean, progress: (Long) -> Unit) {
        val dir = directory(pack)
        if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Cannot create private model storage.")
        var done = 0L
        for (spec in pack.files) {
            if (cancelled()) throw InterruptedException("Download paused.")
            val final = File(dir, spec.name)
            if (!valid(final, spec)) {
                val temp = part(dir, spec)
                if (temp.length() > spec.bytes && !temp.delete()) throw IOException("Cannot repair the partial file.")
                if (temp.length() < spec.bytes) {
                    transfer(pack, spec, temp, cancelled) { progress(done + it) }
                }
                if (!valid(temp, spec)) {
                    if (!temp.delete()) throw IOException("Cannot remove the damaged download.")
                    throw IOException("Integrity check failed. Retry the download.")
                }
                if (cancelled()) throw InterruptedException("Download paused.")
                android.system.Os.rename(temp.path, final.path)
                verified.remove(temp.path)
                verified[final.path] = final.lastModified()
            }
            done += spec.bytes
            progress(done)
        }
    }

    private fun transfer(pack: ModelPack, spec: PackFile, temp: File, cancelled: () -> Boolean, progress: (Long) -> Unit) {
        val url = URL("https://huggingface.co/${pack.repo}/resolve/${pack.revision}/${spec.name}")
        var offset = temp.length()
        val conn = url.openConnection() as HttpsURLConnection
        try {
            conn.connectTimeout = 20000
            conn.readTimeout = 25000
            conn.setRequestProperty("Accept-Encoding", "identity")
            if (offset > 0) conn.setRequestProperty("Range", "bytes=$offset-")
            when (val code = conn.responseCode) {
                HttpURLConnection.HTTP_OK -> offset = 0
                HttpURLConnection.HTTP_PARTIAL -> {
                    val range = conn.getHeaderField("Content-Range")
                    if (range != "bytes $offset-${spec.bytes - 1}/${spec.bytes}") throw IOException("Invalid download range.")
                }
                else -> throw IOException("Download server returned HTTP $code. Try again.")
            }
            val free = StatFs(temp.parentFile!!.path).availableBytes
            // A server may ignore Range and return the entire file. In that case the
            // output stream truncates the partial file, so budget for a full transfer.
            val required = spec.bytes - (if (offset > 0) temp.length() else 0L) + 512L * 1024 * 1024
            if (free < required) throw IOException("Free ${(required-free+1048575)/1048576} MiB more, then retry.")
            var received = offset
            conn.inputStream.buffered().use { input ->
                FileOutputStream(temp, offset > 0).use { output ->
                    val buffer = ByteArray(131072)
                    while (true) {
                        if (cancelled()) throw InterruptedException("Download paused.")
                        val n = input.read(buffer)
                        if (n < 0) break
                        if (received + n > spec.bytes) throw IOException("Download exceeds the published size.")
                        output.write(buffer, 0, n)
                        received += n
                        progress(received)
                    }
                    output.fd.sync()
                }
            }
            if (received != spec.bytes) throw IOException("Download interrupted. Retry to resume.")
        } finally {
            conn.disconnect()
        }
    }

    fun remove(pack: ModelPack) {
        val dir = directory(pack)
        for (spec in pack.files) {
            for (f in listOf(File(dir, spec.name), part(dir, spec))) {
                verified.remove(f.path)
                if (f.exists() && !f.delete()) throw IOException("Could not remove ${spec.name}.")
            }
        }
    }
}
