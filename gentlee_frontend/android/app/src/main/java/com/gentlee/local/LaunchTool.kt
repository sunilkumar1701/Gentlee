package com.gentlee.local

/** Recognizes a single app name; AgentTaskRunner opens its observed launcher icon. */
internal object LaunchTool {
    private val command = Regex(
        """^(?:please\s+)?(?:open|launch|start)\s+([\p{L}\p{N}][\p{L}\p{N} .&'-]{0,48}?)[.!]?$""",
        RegexOption.IGNORE_CASE
    )

    fun target(text: String): String? {
        val name = command.matchEntire(text.trim())?.groupValues?.get(1)?.trim() ?: return null
        if (Regex("(?i)\\b(?:and|ans|then)\\b").containsMatchIn(name)) return null
        if (Regex("(?i)^(?:the\\s+)?(?:image|photo|picture|file|document)\\s+", RegexOption.IGNORE_CASE)
                .containsMatchIn(name)) return null
        return name
    }
}
