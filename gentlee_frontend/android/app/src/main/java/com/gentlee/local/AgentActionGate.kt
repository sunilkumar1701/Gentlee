package com.gentlee.local

/** Phase 1 pause. Keep this at the native execution boundary for every surface. */
internal object AgentActionGate {
    const val actionsEnabled = false
    const val pausedReply = "Device actions are temporarily paused. I can still answer questions about how to do that."

    fun mayExecute(requestAllowed: Boolean): Boolean = actionsEnabled && requestAllowed

    fun isActionRequest(text: String): Boolean {
        val query = text.trim()
        return LaunchTool.target(query) != null ||
            AppNotificationTask.parse(query) != null ||
            ReferenceActionTool.parse(query) != null ||
            Regex("(?i)^(?:please\\s+)?(?:tap|click|type|enter|scroll|swipe|send|call|dial|set|start|stop|mute|unmute|turn\\s+on|turn\\s+off|pin|unpin|open|launch|navigate|go\\s+to|search\\s+for|play)\\b.{1,250}$")
                .matches(query)
    }
}
