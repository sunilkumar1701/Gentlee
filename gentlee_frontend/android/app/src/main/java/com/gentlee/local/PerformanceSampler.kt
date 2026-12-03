package com.gentlee.local

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Debug
import android.os.PowerManager
import android.os.Process
import android.os.SystemClock
import org.json.JSONObject

/** Samples only public, unprivileged Android metrics while Performance is visible. */
internal class PerformanceSampler(private val context: Context) {
    private var previousWall = 0L
    private var previousCpu = 0L

    private fun metric(value: Any?, unit: String, source: String, reason: String? = null) =
        JSONObject().put("timestamp", System.currentTimeMillis())
            .put("available", value != null).put("value", value ?: JSONObject.NULL)
            .put("unit", unit).put("source", source)
            .apply { if (reason != null) put("errorReason", reason) }

    @Synchronized fun sample(): JSONObject {
        val now = SystemClock.elapsedRealtime()
        val cpu = Process.getElapsedCpuTime()
        val cpuPercent = if (previousWall > 0 && now > previousWall)
            100.0 * (cpu - previousCpu).coerceAtLeast(0) / (now - previousWall) else null
        previousWall = now
        previousCpu = cpu

        val am = context.getSystemService(ActivityManager::class.java)
        val ram = ActivityManager.MemoryInfo().also(am::getMemoryInfo)
        val processInfo = Debug.MemoryInfo().also(Debug::getMemoryInfo)
        val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val temp = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) ?: -1
        val power = context.getSystemService(PowerManager::class.java)

        return JSONObject().put("timestamp", System.currentTimeMillis()).put("elapsedRealtimeMs", now)
            .put("cpu", metric(cpuPercent, "% of one CPU core", "Process.getElapsedCpuTime",
                if (cpuPercent == null) "Waiting for a second sample" else null))
            .put("appPss", metric(processInfo.totalPss.toLong() * 1024, "bytes", "Debug.MemoryInfo.totalPss"))
            .put("totalRam", metric(ram.totalMem, "bytes", "ActivityManager.MemoryInfo.totalMem"))
            .put("availableRam", metric(ram.availMem, "bytes", "ActivityManager.MemoryInfo.availMem"))
            .put("batteryLevel", metric(if (level >= 0 && scale > 0) 100.0 * level / scale else null,
                "%", "ACTION_BATTERY_CHANGED"))
            .put("charging", metric(battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)?.let { it != 0 },
                "boolean", "ACTION_BATTERY_CHANGED"))
            .put("batteryTemp", metric(if (temp >= 0) temp / 10.0 else null, "°C battery",
                "ACTION_BATTERY_CHANGED.EXTRA_TEMPERATURE"))
            .put("thermal", metric(if (Build.VERSION.SDK_INT >= 29) power.currentThermalStatus else null,
                "Android thermal status", "PowerManager.getCurrentThermalStatus"))
    }
}
