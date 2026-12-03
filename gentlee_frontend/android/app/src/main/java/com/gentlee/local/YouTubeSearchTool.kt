package com.gentlee.local

/** Recognizes YouTube requests; search is executed on the observed app screen. */
internal object YouTubeSearchTool {
    private val command = Regex(
        """(?i)^(?:(?:please\s+)?open\s+youtube\s+(?:and|ans|then)\s+search\s+for|search\s+for)\s+(.{1,100}?)(?:\s+(?:on|in)\s+youtube)?(?:\s+(?:and|ans|then)\s+play\s+(?:it|the\s+(?:1st|first)\s+result))?[.!]?$"""
    )
    private val playCommand = Regex(
        """(?i)^(?:please\s+)?play\s+(.{1,100}?)\s+(?:on|in)\s+youtube[.!]?$"""
    )

    fun query(text: String): String? =
        (command.matchEntire(text.trim()) ?: playCommand.matchEntire(text.trim()))
            ?.groupValues?.get(1)?.trim()
}
