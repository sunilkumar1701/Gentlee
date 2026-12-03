package com.gentlee.local

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.StatFs
import org.json.JSONObject

internal class DeviceProfile(private val context: Context) {
    private val mib = 1024L * 1024
    fun read(): JSONObject {
        val am = context.getSystemService(ActivityManager::class.java)
        val memory = ActivityManager.MemoryInfo().also(am::getMemoryInfo)
        val power = context.getSystemService(PowerManager::class.java)
        val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        return JSONObject().apply {
            put("abi", Build.SUPPORTED_ABIS.firstOrNull())
            put("api", Build.VERSION.SDK_INT)
            put("totalRam", memory.totalMem)
            put("availableRam", memory.availMem)
            put("threshold", memory.threshold)
            put("lowMemory", memory.lowMemory)
            put("heapClassMiB", am.memoryClass)
            put("freeBytes", StatFs(context.noBackupFilesDir.path).availableBytes)
            put("cores", Runtime.getRuntime().availableProcessors())
            put("thermal", if (Build.VERSION.SDK_INT >= 29) power.currentThermalStatus else -1)
            put("powerSaver", power.isPowerSaveMode)
            put("battery", if (level >= 0 && scale > 0) 100 * level / scale else -1)
            put("charging", (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0)
        }
    }

    fun restriction(pack: ModelPack, p: JSONObject): String? {
        val deep = pack.id == "deepmind"
        val qwenTrial = pack.id == "qwen25_trial"
        val thermal = p.getInt("thermal")
        val available = p.getLong("availableRam")
        val threshold = p.getLong("threshold")
        if (p.optString("abi") !in listOf("arm64-v8a", "x86_64")) return "This CPU cannot load the local model runtime."
        // GGUF is mapped from a file and Android can reclaim those pages. Counting
        // the whole file as additional anonymous RAM rejects otherwise usable phones.
        // Keep a floor for native context, KV cache and the operating system instead.
        val required = maxOf(threshold + (if (deep) 768 * mib else if (qwenTrial) 256 * mib else 128 * mib),
            if (deep) 1800 * mib else if (qwenTrial) 1500 * mib else 512 * mib)
        if (available < required)
            return "Android reports ${available / mib} MB free; this model needs at least ${required / mib} MB free. Close other apps or select Flash."
        if (thermal >= 4 || (deep && thermal >= 2)) return "Let the phone cool down before using this model."
        if (deep && p.getBoolean("powerSaver")) return "Turn off battery saver to use DeepMind."
        if (!p.getBoolean("charging") && p.getInt("battery") in 0..(if (deep) 19 else 7))
            return "Charge the phone before using this model."
        return null
    }
}
