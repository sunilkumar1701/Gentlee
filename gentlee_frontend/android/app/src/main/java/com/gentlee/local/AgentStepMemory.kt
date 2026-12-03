package com.gentlee.local

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Local navigation hints. Saved steps are never replayed without observing the live screen. */
internal class AgentStepMemory(context: Context) {
    private val prefs = context.getSharedPreferences("gentlee-agent-step-hints", Context.MODE_PRIVATE)
    private val pendingKey = "pending"

    private fun key(goal: String, packageName: String): String {
        val kind = when {
            Regex("(?i)\\b(send|message|sms)\\b").containsMatchIn(goal) -> "message"
            Regex("(?i)\\b(play|watch)\\b").containsMatchIn(goal) -> "play"
            Regex("(?i)\\b(search|find|show|open)\\b").containsMatchIn(goal) -> "find"
            Regex("(?i)\\b(create|make)\\b").containsMatchIn(goal) -> "create"
            else -> "navigate"
        }
        return "$packageName:$kind"
    }

    fun hints(goal: String, packageName: String): JSONArray = try {
        JSONArray(prefs.getString(key(goal, packageName), "[]"))
    } catch (_: Exception) { JSONArray() }

    private fun safeSteps(steps: JSONArray): JSONArray {
        val safe = JSONArray()
        val generic = Regex("(?i)^(search|new|new project|create|next|play|send|menu|more|chats|videos|gallery|photos|home|back)$")
        for (i in 0 until minOf(steps.length(), 10)) {
            val step = steps.optJSONObject(i) ?: continue
            val action = step.optString("action")
            if (action !in setOf("tap", "tap_index", "long_press_index", "type", "submit_search", "scroll", "swipe", "back")) continue
            val label = step.optString("label")
            safe.put(JSONObject().put("action", action)
                .put("label", if (generic.matches(label)) label else ""))
        }
        return safe
    }

    fun clearPending() { prefs.edit().remove(pendingKey).apply() }

    /** Await explicit success feedback before learning from an unverified app outcome. */
    fun offer(goal: String, packageName: String, steps: JSONArray) {
        val safe = safeSteps(steps)
        if (safe.length() == 0) return
        prefs.edit().putString(pendingKey, JSONObject()
            .put("key", key(goal, packageName)).put("steps", safe).toString()).apply()
    }

    fun confirmPending(): Boolean {
        val pending = try { JSONObject(prefs.getString(pendingKey, "") ?: "") }
            catch (_: Exception) { return false }
        val savedKey = pending.optString("key")
        val steps = pending.optJSONArray("steps") ?: return false
        if (savedKey.isBlank() || steps.length() == 0) return false
        prefs.edit().putString(savedKey, steps.toString()).remove(pendingKey).apply()
        return true
    }
}
