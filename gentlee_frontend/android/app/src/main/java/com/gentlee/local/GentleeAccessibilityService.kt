package com.gentlee.local

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.accessibilityservice.GestureDescription
import android.view.accessibility.AccessibilityManager
import android.content.Context
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import android.graphics.Path
import android.graphics.Rect
import android.os.Bundle
import android.os.Build
import android.util.Log
import android.text.InputType
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.gentlee.voice.AgentOverlayWindow
import com.gentlee.voice.GentleeAssistantOverlayActivity
import org.json.JSONArray
import org.json.JSONObject

/** Runs one explicitly requested semantic scroll on the foreground external app. */
class GentleeAccessibilityService : AccessibilityService() {
    private var smsEventEditor: AccessibilityNodeInfo? = null
    private var smsFocusRequestedFor: String? = null
    private var smsModeVerifiedFor: String? = null
    private var smsTargetPackage: String? = null
    companion object {
        @Volatile internal var connected: GentleeAccessibilityService? = null
        fun connectionMessage(context: Context): String {
            val manager = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager
            val listed = manager.getEnabledAccessibilityServiceList(
                AccessibilityServiceInfo.FEEDBACK_ALL_MASK).any { info ->
                info.resolveInfo.serviceInfo.packageName == context.packageName &&
                    info.resolveInfo.serviceInfo.name.endsWith(".GentleeAccessibilityService")
            }
            val configured = Settings.Secure.getString(context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty().split(':').any { entry ->
                ComponentName.unflattenFromString(entry)?.let { component ->
                    component.packageName == context.packageName &&
                        component.className.endsWith(".GentleeAccessibilityService")
                } == true
            }
            val enabled = listed || configured
            return if (enabled)
                "Gentlee screen control is enabled, but Android has not bound its service. It may have stopped. Turn the service off and on once in Accessibility Settings, then retry."
            else "Android has not connected Gentlee screen control. Check its Accessibility Settings switch and retry."
        }
        /** Set by AgentTaskRunner while a screen task is executing. */
        @Volatile internal var screenTaskRunning: Boolean = false
        private val BLOCKED_ACTION_LABEL = Regex(
            "(?i)\\b(call|send|submit|post|share|like|follow|delete|remove|buy|purchase|pay|confirm|allow|grant|install|uninstall|sign in|log in|log out)\\b"
        )
        private fun actionAllowed(label: String, targetPackage: String?, allowSend: Boolean,
            socialActions: Set<String>): Boolean =
            !BLOCKED_ACTION_LABEL.containsMatchIn(label) ||
                (allowSend && label.equals("Send", true)) ||
                (targetPackage == "com.instagram.android" &&
                    socialActions.any { label.equals(it, true) })
        private val SENSITIVE_FIELD_LABEL = Regex(
            "(?i)\\b(password|passcode|pin|otp|verification|credit card|debit card|cvv|security code|account number)\\b"
        )
        private val SYSTEM_SCREEN_PACKAGES = setOf(
            "android",
            "com.android.systemui",
            "com.android.settings",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.miui.packageinstaller",
            "com.miui.securitycenter",
            "com.miui.home",
            "com.mi.android.globallauncher"
        )
    }
    override fun onServiceConnected() {
        connected = this
        Log.i("GentleeAgent", "accessibility_service_connected")
    }
    override fun onUnbind(intent: android.content.Intent?): Boolean {
        if (connected === this) connected = null
        Log.i("GentleeAgent", "accessibility_service_unbound")
        return super.onUnbind(intent)
    }
    override fun onDestroy() {
        if (connected === this) connected = null
        Log.i("GentleeAgent", "accessibility_service_destroyed")
        super.onDestroy()
    }
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // An event proves this service is bound even if the process restored a
        // stale static reference after Android reclaimed memory. Do not store
        // or log the event's screen content.
        if (connected !== this) connected = this
        val observed = event ?: return
        if (screenTaskRunning && observed.packageName?.toString() ==
            smsTargetPackage &&
            observed.eventType in setOf(AccessibilityEvent.TYPE_VIEW_FOCUSED,
                AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED)) {
            val source = observed.source
            if (source?.isEditable == true && !source.isPassword &&
                source.className?.toString()?.endsWith("EditText") == true) {
                smsEventEditor = source
            }
        }
    }
    override fun onInterrupt() { }

    internal fun beginVisibleSms(targetPackage: String) {
        smsTargetPackage = targetPackage
        smsEventEditor = null
        smsFocusRequestedFor = null
        smsModeVerifiedFor = null
    }

    internal fun scrollCurrent(direction: String): String {
        if (!AgentActionGate.actionsEnabled) return AgentActionGate.pausedReply
        if (connected !== this) return "Accessibility access is unavailable."
        val overlay = GentleeAssistantOverlayActivity.currentOverlayActivity
        if (overlay == null || overlay.isFinishing || overlay.isDestroyed)
            return "Open Gentlee from the tile over the target app and retry."
        // The tile's own Activity is focused. Select the highest application
        // window below it; older external tasks may remain in the window list.
        val applications = windows.asSequence()
            .filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }
            .mapNotNull { window ->
                window.root?.let { root ->
                    root.packageName?.toString()?.let { targetPackage ->
                        Triple(window, root, targetPackage)
                    }
                }
            }
            .sortedByDescending { it.first.layer }
            .toList()
        val ownLayer = applications.firstOrNull { it.third == packageName }?.first?.layer
        val target = applications.firstOrNull { (window, root, targetPackage) ->
            targetPackage != packageName && root.isVisibleToUser &&
                (ownLayer == null || window.layer < ownLayer)
        } ?: return "Bring the target app forward and retry."
        val targetPackage = target.third
        if (targetPackage in SYSTEM_SCREEN_PACKAGES)
            return "Screen control is unavailable on this system screen."
        val root = target.second
        val matches = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || matches.size > 1) return
            if (node.isVisibleToUser && node.isScrollable && node.actionList.any {
                it.id == if (direction == "down") AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
                    else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
            }) matches.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (matches.size != 1) return if (matches.isEmpty()) "No scrollable area was found."
            else "Several scrollable areas are visible; choose one manually."
        val action = if (direction == "down") AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
            else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
        if (!matches.single().performAction(action))
            return "The foreground app rejected the scroll request."
        val bubbleReady = AgentOverlayWindow.isVisible() || AgentOverlayWindow.show(overlay)
        if (bubbleReady) overlay.finish()
        return "Android accepted the scroll request in the foreground app. Check whether the page moved." +
            if (bubbleReady) "" else " Enable Display over other apps to keep Gentlee available as a bubble."
    }

    private fun externalRoot(): AccessibilityNodeInfo? {
        val overlay = GentleeAssistantOverlayActivity.currentOverlayActivity
        // During an active screen task (foreground service running), the overlay may have
        // finished and the bubble may not yet be visible. Allow root access as long as the
        // service is connected and either the overlay/bubble is present OR a task is active.
        val taskActive = screenTaskRunning
        if (connected !== this) return null
        if (!taskActive) {
            if ((overlay == null && !AgentOverlayWindow.isVisible()) ||
                (overlay != null && (overlay.isFinishing || overlay.isDestroyed ||
                    (!overlay.hasWindowFocus() && !AgentOverlayWindow.isVisible())))) return null
        }
        val active = rootInActiveWindow
        if (active != null && active.packageName?.toString() != packageName &&
            active.packageName?.toString() !in SYSTEM_SCREEN_PACKAGES &&
            !isLauncherPackage(active.packageName?.toString()) && active.isVisibleToUser &&
            active.window?.type != AccessibilityWindowInfo.TYPE_INPUT_METHOD)
            return active
        val applications = windows.asSequence()
            .filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }
            .mapNotNull { window -> window.root?.let { root ->
                root.packageName?.toString()?.let { Triple(window, root, it) }
            } }
            .sortedByDescending { it.first.layer }.toList()
        val ownLayer = applications.firstOrNull { it.third == packageName }?.first?.layer
        val target = applications.firstOrNull { (window, root, name) ->
            name != packageName && root.isVisibleToUser &&
                name !in SYSTEM_SCREEN_PACKAGES && !isLauncherPackage(name) &&
                (ownLayer == null || window.layer < ownLayer)
        } ?: return null
        return target.second
    }

    private val launcherPackages = setOf("com.miui.home", "com.mi.android.globallauncher",
        "com.google.android.apps.nexuslauncher", "com.android.launcher3",
        "com.sec.android.app.launcher", "com.oppo.launcher", "com.vivo.launcher",
        "com.huawei.android.launcher", "com.motorola.launcher3")

    private fun isLauncherPackage(observed: String?): Boolean {
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val defaultHome = packageManager.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY)
            ?.activityInfo?.packageName
        return observed != packageName && (observed in launcherPackages ||
            (observed == defaultHome && observed !in SYSTEM_SCREEN_PACKAGES))
    }

    private fun launcherRoot(): AccessibilityNodeInfo? = rootInActiveWindow?.takeIf { root ->
        isLauncherPackage(root.packageName?.toString())
    }

    internal fun activeExternalPackage(): String? = rootInActiveWindow?.takeIf {
        it.isVisibleToUser && it.packageName?.toString() != packageName &&
            it.packageName?.toString() !in SYSTEM_SCREEN_PACKAGES &&
            !isLauncherPackage(it.packageName?.toString()) &&
            it.window?.type != AccessibilityWindowInfo.TYPE_INPUT_METHOD
    }?.packageName?.toString()

    /** A narrow Settings exception for an explicitly requested app notification toggle. */
    internal fun appNotificationSwitch(appLabel: String, enabled: Boolean, act: Boolean): String {
        if (connected !== this || appLabel.isBlank()) return "Screen control is unavailable."
        val root = rootInActiveWindow ?: return "The app notification settings screen is unavailable."
        if (root.packageName?.toString() !in setOf("com.android.settings", "com.miui.securitycenter"))
            return "Android did not show the app notification settings screen."
        val visible = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || !node.isVisibleToUser || node.isPassword) return
            visible.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        val appShown = visible.any { node ->
            listOf(node.text, node.contentDescription).any {
                it?.toString()?.trim()?.equals(appLabel, true) == true
            }
        }
        if (!appShown) return "Android did not show $appLabel on the notification settings screen."
        val control = Regex("(?i)^(?:allow|show|enable|all)(?:\\s+${Regex.escape(appLabel)})?\\s+notifications?$")
        val candidates = mutableListOf<AccessibilityNodeInfo>()
        for (labelNode in visible) {
            val label = listOf(labelNode.text, labelNode.contentDescription)
                .firstOrNull { !it.isNullOrBlank() }?.toString()?.trim().orEmpty()
            if (!control.matches(label)) continue
            var row: AccessibilityNodeInfo? = labelNode
            repeat(3) {
                val checkables = visible.filter { node ->
                    node.isCheckable && node.isVisibleToUser && !node.isPassword &&
                        (node == row || node.parent == row || node.parent?.parent == row)
                }
                if (checkables.size == 1) candidates.add(checkables.single())
                row = row?.parent
            }
        }
        val distinct = candidates.distinct()
        if (distinct.size != 1) return "Android did not expose one unambiguous notification switch for $appLabel. No setting was changed."
        val toggle = distinct.single()
        if (toggle.isChecked == enabled) return "The $appLabel notification switch is already ${if (enabled) "on" else "off"}."
        if (!act) return "The $appLabel notification switch is still ${if (enabled) "off" else "on"}."
        var clickable: AccessibilityNodeInfo? = toggle
        repeat(3) { if (clickable?.isClickable != true) clickable = clickable?.parent }
        if (clickable?.isClickable != true || clickable?.performAction(AccessibilityNodeInfo.ACTION_CLICK) != true)
            return "Android rejected the $appLabel notification switch. No change was verified."
        return "Android accepted the $appLabel notification switch tap; waiting to verify its state."
    }

    internal fun openLauncherDrawer(): Boolean {
        if (connected !== this || !performGlobalAction(GLOBAL_ACTION_HOME)) return false
        return true
    }

    internal fun openRecentsForRequest(): Boolean =
        connected === this && performGlobalAction(GLOBAL_ACTION_RECENTS)

    internal fun openNotificationsForRequest(): Boolean =
        connected === this && performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS)

    internal fun swipeLauncherDrawer(): Boolean {
        val root = launcherRoot() ?: return false
        val bounds = Rect().also { root.getBoundsInScreen(it) }
        val path = Path().apply {
            moveTo(bounds.centerX().toFloat(), bounds.bottom * 0.82f)
            lineTo(bounds.centerX().toFloat(), bounds.bottom * 0.28f)
        }
        return dispatchGesture(GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, 450)).build(), null, null)
    }

    internal fun tapLauncherApp(requested: String): Boolean {
        val root = launcherRoot() ?: return false
        val launcherPackage = root.packageName?.toString()
        val matches = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || matches.size > 1 || !node.isVisibleToUser) return
            val id = node.viewIdResourceName?.substringAfter(":id/").orEmpty()
            val appIcon = id == "icon_title" || id.contains("icon", true) ||
                id.contains("bubble_text", true) || id.contains("title", true)
            if (appIcon && !node.isEditable && listOf(node.text, node.contentDescription).any {
                    it?.toString()?.equals(requested, true) == true
                }) {
                var clickable: AccessibilityNodeInfo? = node
                repeat(5) { if (clickable?.isClickable != true) clickable = clickable?.parent }
                clickable?.takeIf { it.isClickable && it.isVisibleToUser }?.let {
                    if (matches.none { found -> found == it }) matches.add(it)
                }
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        return matches.size == 1 && matches.single().performAction(AccessibilityNodeInfo.ACTION_CLICK)
    }

    internal fun searchLauncherApp(requested: String): Boolean {
        if (requested.isBlank() || requested.length > 48) return false
        val root = launcherRoot() ?: return false
        val fields = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || fields.size > 1 || !node.isVisibleToUser) return
            val id = node.viewIdResourceName?.substringAfter(":id/").orEmpty()
            if (node.isEditable && !node.isPassword &&
                (id == "search_bar_input" || id.contains("search", true)) &&
                node.actionList.any { it.id == AccessibilityNodeInfo.ACTION_SET_TEXT }) fields.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (fields.size != 1) return false
        fields.single().performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        return fields.single().performAction(AccessibilityNodeInfo.ACTION_SET_TEXT,
            Bundle().apply { putCharSequence(
                AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, requested) })
    }

    private fun handoffAfterAction(keepTaskAlive: Boolean = false): String {
        val overlay = GentleeAssistantOverlayActivity.currentOverlayActivity ?: return ""
        val bubbleReady = AgentOverlayWindow.isVisible() || AgentOverlayWindow.show(overlay)
        if (bubbleReady && overlay.hasWindowFocus()) {
            if (keepTaskAlive) {
                overlay.setChatPresentation("bubble")
                overlay.moveTaskToBack(true)
            } else overlay.finish()
        }
        return if (bubbleReady) "" else " Enable Display over other apps to keep Gentlee available as a bubble."
    }

    /** Ephemeral, local-only description of actionable labels; no screen text is logged or stored. */
    internal fun taskView(allowSend: Boolean = false, maxItems: Int = 35,
        socialActions: Set<String> = emptySet()): JSONObject {
        val root = externalRoot() ?: return JSONObject().put("available", false)
        val items = JSONArray()
        val contextText = JSONArray()
        var loading = false
        val screenBounds = Rect().also { root.getBoundsInScreen(it) }
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || !node.isVisibleToUser || node.isPassword ||
                (items.length() >= maxItems && contextText.length() >= 30)) return
            if (node.className?.toString()?.endsWith("ProgressBar") == true &&
                node.isVisibleToUser) loading = true
            var actionNode: AccessibilityNodeInfo? = node
            repeat(8) { if (actionNode?.isClickable != true) actionNode = actionNode?.parent }
            var longPressNode: AccessibilityNodeInfo? = node
            repeat(8) { if (longPressNode?.isLongClickable != true) longPressNode = longPressNode?.parent }
            val canTap = actionNode?.isClickable == true &&
                actionNode?.actionList?.any { it.id == AccessibilityNodeInfo.ACTION_CLICK } == true
            val canGestureTap = !node.isEditable && labelBoundsAllowTap(node, screenBounds)
            val hint = if (Build.VERSION.SDK_INT >= 26) node.hintText else null
            val label = (if (node.isEditable)
                listOf(hint, node.contentDescription, node.text)
                else listOf(node.text, node.contentDescription, hint))
                .firstOrNull { !it.isNullOrBlank() }?.toString()?.trim().orEmpty()
            if (contextText.length() < 30 && label.isNotEmpty() && !node.isEditable &&
                !canTap && !SENSITIVE_FIELD_LABEL.containsMatchIn(label))
                contextText.put(label.take(100))
            if (items.length() < maxItems && (label.isNotEmpty() || node.isScrollable) &&
                !SENSITIVE_FIELD_LABEL.containsMatchIn(label) &&
                (canTap || canGestureTap || node.isEditable || node.isScrollable)) {
                val bounds = Rect().also { node.getBoundsInScreen(it) }
                items.put(JSONObject().put("index", items.length()).put("label", label.take(120))
                    .put("value", if (node.isEditable) node.text?.toString()?.take(100) ?: "" else "")
                    .put("resourceId", node.viewIdResourceName?.substringAfter(":id/") ?: "")
                    .put("top", bounds.top).put("bottom", bounds.bottom)
                    .put("video", label.contains("play video", true))
                    .put("sponsored", label.contains("Sponsored", true))
                    .put("tap", (canTap || canGestureTap) && actionAllowed(label,
                        root.packageName?.toString(), allowSend, socialActions))
                    .put("longPress", longPressNode?.isLongClickable == true)
                    .put("gestureTap", !canTap && canGestureTap)
                    .put("edit", node.isEditable && !isSensitiveInputType(node.inputType))
                    .put("submitSearch", Build.VERSION.SDK_INT >= 30 && node.isEditable &&
                        label.contains("search", true) && node.actionList.any {
                            it.id == AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id
                        })
                    .put("scroll", node.isScrollable))
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        return JSONObject().put("available", true).put("package", root.packageName?.toString())
            .put("elements", items).put("screenText", contextText)
            .put("loading", loading)
            .put("height", screenBounds.height())
    }

    /** Re-resolves an observed index against the current screen before tapping. */
    internal fun tapIndex(index: Int, expectedLabel: String, allowSend: Boolean = false,
        longPress: Boolean = false, socialActions: Set<String> = emptySet()): String {
        if (index !in 0..89 || expectedLabel.isBlank()) return "The selected control is unavailable."
        val root = externalRoot() ?: return "The target app screen is unavailable."
        val screenBounds = Rect().also { root.getBoundsInScreen(it) }
        var current = 0
        var selected: AccessibilityNodeInfo? = null
        var useGesture = false
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || current > index || !node.isVisibleToUser || node.isPassword) return
            var actionNode: AccessibilityNodeInfo? = node
            repeat(8) { if (actionNode?.isClickable != true) actionNode = actionNode?.parent }
            var longPressNode: AccessibilityNodeInfo? = node
            repeat(8) { if (longPressNode?.isLongClickable != true) longPressNode = longPressNode?.parent }
            val canTap = actionNode?.isClickable == true &&
                actionNode?.actionList?.any { it.id == AccessibilityNodeInfo.ACTION_CLICK } == true
            val canGestureTap = !node.isEditable && labelBoundsAllowTap(node, screenBounds)
            val hint = if (Build.VERSION.SDK_INT >= 26) node.hintText else null
            val label = (if (node.isEditable) listOf(hint, node.contentDescription, node.text)
                else listOf(node.text, node.contentDescription, hint))
                .firstOrNull { !it.isNullOrBlank() }?.toString()?.trim().orEmpty()
            if ((label.isNotEmpty() || node.isScrollable) &&
                !SENSITIVE_FIELD_LABEL.containsMatchIn(label) &&
                (canTap || canGestureTap || node.isEditable || node.isScrollable)) {
                if (current == index && label.take(120) == expectedLabel &&
                    (canTap || canGestureTap) &&
                    actionAllowed(label, root.packageName?.toString(), allowSend,
                        socialActions) && (!longPress || longPressNode?.isLongClickable == true)) {
                    selected = if (longPress) longPressNode else if (canTap) actionNode else node
                    useGesture = !canTap
                }
                current++
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        val target = selected ?: return "The selected control changed; no tap was made."
        val accepted = if (useGesture || longPress) {
            val bounds = Rect().also { target.getBoundsInScreen(it) }
            val path = Path().apply { moveTo(bounds.exactCenterX(), bounds.exactCenterY()) }
            dispatchGesture(GestureDescription.Builder().addStroke(
                GestureDescription.StrokeDescription(path, 0, if (longPress) 650 else 80)).build(), null, null)
        } else target.performAction(AccessibilityNodeInfo.ACTION_CLICK)
        if (!accepted)
            return "The target app rejected the tap."
        return "Android accepted the ${if (longPress) "long press" else "tap"} on the selected control." +
            handoffAfterAction(true)
    }

    /** An exact visible label must resolve to one actionable node in one external app. */
    internal fun tapExact(label: String, keepTaskAlive: Boolean = false,
        allowSend: Boolean = false, socialActions: Set<String> = emptySet()): String {
        if (!AgentActionGate.actionsEnabled) return AgentActionGate.pausedReply
        if (label.isBlank() || label.length > 100)
            return "This tap is unsupported. Choose a navigation control instead."
        val root = externalRoot() ?: return "Open Gentlee from the tile over a non-system app and retry."
        if (!actionAllowed(label, root.packageName?.toString(), allowSend, socialActions))
            return "This tap is unsupported. Choose a navigation control instead."
        val matches = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || matches.size > 1) return
            if (node.isVisibleToUser && !node.isEditable && !node.isPassword &&
                (node.text?.toString()?.equals(label, true) == true ||
                    node.contentDescription?.toString()?.equals(label, true) == true)) {
                var actionNode: AccessibilityNodeInfo? = node
                repeat(8) {
                    if (actionNode?.isClickable != true) actionNode = actionNode?.parent
                }
                actionNode?.takeIf { it.isVisibleToUser && it.isClickable &&
                    it.actionList.any { action -> action.id == AccessibilityNodeInfo.ACTION_CLICK }
                }?.let { candidate ->
                    if (matches.none { it == candidate }) matches.add(candidate)
                }
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (matches.isEmpty()) return "No visible clickable control exactly named $label was found."
        if (matches.size != 1) return "Several controls named $label are visible; no tap was made."
        if (!matches.single().performAction(AccessibilityNodeInfo.ACTION_CLICK))
            return "The app rejected the tap on $label."
        return "Android accepted the tap on $label. Check the app for the result." +
            handoffAfterAction(keepTaskAlive)
    }

    /** Replaces text in one explicitly named, visible, non-sensitive field; never submits it. */
    internal fun typeExact(value: String, field: String, keepTaskAlive: Boolean = false): String {
        if (!AgentActionGate.actionsEnabled) return AgentActionGate.pausedReply
        if (value.isBlank() || value.length > 200 || field.isBlank() || field.length > 80 ||
            SENSITIVE_FIELD_LABEL.containsMatchIn(field))
            return "This text entry is unsupported."
        val root = externalRoot() ?: return "Open Gentlee from the tile over a non-system app and retry."
        val matches = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || matches.size > 1) return
            if (node.isVisibleToUser && node.isEditable && !node.isPassword &&
                !isSensitiveInputType(node.inputType) &&
                listOf(if (Build.VERSION.SDK_INT >= 26) node.hintText else null,
                    node.contentDescription, node.text)
                    .any { it?.toString()?.equals(field, true) == true } &&
                node.actionList.any { it.id == AccessibilityNodeInfo.ACTION_SET_TEXT }) matches.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (matches.isEmpty()) return "No visible editable field exactly named $field was found."
        if (matches.size != 1) return "Several fields named $field are visible; no text was entered."
        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value)
        }
        matches.single().performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        if (!matches.single().performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args))
            return "The app rejected text entry into $field."
        return "Android accepted text entry into $field. Review it in the app; Gentlee did not submit it." +
            handoffAfterAction(keepTaskAlive)
    }

    /** Only a search field can be submitted; message and form submission remain unsupported. */
    internal fun submitSearch(field: String, keepTaskAlive: Boolean = false): String {
        if (Build.VERSION.SDK_INT < 30 || !field.contains("search", true))
            return "Search submission is unavailable for this field."
        val root = externalRoot() ?: return "Open Gentlee over the target app and retry."
        val matches = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || matches.size > 1) return
            if (node.isVisibleToUser && node.isEditable && !node.isPassword &&
                listOf(node.hintText, node.contentDescription, node.text).any {
                    it?.toString()?.equals(field, true) == true
                } && node.actionList.any {
                    it.id == AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id
                }) matches.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (matches.size != 1) return "One visible search field named $field was not available."
        if (!matches.single().performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id))
            return "The app rejected the search submission."
        return "Android accepted the search submission. Check the app for results." +
            handoffAfterAction(keepTaskAlive)
    }

    internal fun taskScroll(direction: String): String {
        if (direction !in setOf("up", "down")) return "Unsupported scroll direction."
        val root = externalRoot() ?: return "Open Gentlee over the target app and retry."
        val action = if (direction == "down") AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
            else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
        val matches = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || matches.size > 1) return
            if (node.isVisibleToUser && node.isScrollable &&
                node.actionList.any { it.id == action }) matches.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (matches.size != 1) return "A unique scrollable area was not available."
        if (!matches.single().performAction(action)) return "The app rejected the scroll request."
        return "Android accepted the scroll request. Check whether the page moved." +
            handoffAfterAction(keepTaskAlive = true)
    }

    internal fun taskSwipe(direction: String): String {
        if (!AgentActionGate.actionsEnabled) return AgentActionGate.pausedReply
        if (direction !in setOf("up", "down", "left", "right"))
            return "Unsupported swipe direction."
        val root = externalRoot() ?: return "The target app screen is unavailable."
        val bounds = Rect().also { root.getBoundsInScreen(it) }
        if (bounds.width() < 200 || bounds.height() < 300)
            return "The target app has no suitable swipe area."
        val cx = bounds.centerX().toFloat()
        val cy = bounds.centerY().toFloat()
        val dx = bounds.width() * 0.28f
        val dy = bounds.height() * 0.25f
        val path = Path().apply {
            when (direction) {
                "up" -> { moveTo(cx, cy + dy); lineTo(cx, cy - dy) }
                "down" -> { moveTo(cx, cy - dy); lineTo(cx, cy + dy) }
                "left" -> { moveTo(cx + dx, cy); lineTo(cx - dx, cy) }
                else -> { moveTo(cx - dx, cy); lineTo(cx + dx, cy) }
            }
        }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, 400)).build()
        if (!dispatchGesture(gesture, null, null))
            return "Android rejected the swipe request."
        return "Android accepted the swipe request in the target app." +
            handoffAfterAction(keepTaskAlive = true)
    }

    internal fun taskBack(): String {
        if (externalRoot() == null) return "The target app screen is unavailable."
        if (!performGlobalAction(GLOBAL_ACTION_BACK)) return "Android rejected Back."
        return "Android accepted Back in the target app."
    }

    /** Send only the exact requested draft in the verified WhatsApp conversation. */
    internal fun sendExactWhatsAppMessage(recipient: String, message: String): String {
        val root = externalRoot() ?: return "The WhatsApp chat screen is unavailable."
        if (root.packageName?.toString() != "com.whatsapp")
            return "WhatsApp is no longer the foreground app. No message was sent."
        var namedChat = 0
        var exactDraft = 0
        val sendControls = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || node.isPassword) return
            val id = node.viewIdResourceName?.substringAfter(":id/")
            if (id == "conversation_contact_name" && node.isVisibleToUser &&
                node.text?.toString()?.startsWith(recipient, true) == true) namedChat++
            if (id == "entry" && node.isEditable && node.text?.toString() == message) exactDraft++
            if (id == "send" && node.isClickable &&
                node.contentDescription?.toString()?.equals("Send", true) == true) {
                val bounds = Rect().also { node.getBoundsInScreen(it) }
                if (bounds.width() > 0 && bounds.height() > 0) sendControls.add(node)
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (namedChat != 1 || exactDraft != 1 || sendControls.size != 1)
            return "The intended chat, exact draft, and Send control were not all available. No message was sent."
        if (!sendControls.single().performAction(AccessibilityNodeInfo.ACTION_CLICK))
            return "WhatsApp rejected the Send action. No message was sent."
        return "Android accepted Send in the verified WhatsApp chat." + handoffAfterAction(true)
    }

    /** Calls one exact named contact only from its live Phone search-result row. */
    internal fun callVisibleContact(person: String): String {
        val root = externalRoot() ?: return "WAITING_FOR_DIALER"
        if (root.packageName?.toString() != "com.google.android.dialer")
            return "WAITING_FOR_DIALER"
        fun normalizedName(value: String) = value.lowercase()
            .replace(Regex("""[^\p{L}\p{N}]+"""), " ").trim()
        val requested = normalizedName(person)
        if (requested.isBlank()) return "The requested contact name was invalid. No call was placed."
        val rows = mutableListOf<AccessibilityNodeInfo>()
        fun findRows(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || !node.isVisibleToUser) return
            if (node.viewIdResourceName?.substringAfter(":id/") == "search_result")
                rows.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { findRows(it, depth + 1) }
        }
        findRows(root, 0)
        data class Match(val number: String, val call: AccessibilityNodeInfo?)
        val matches = mutableListOf<Match>()
        for (row in rows) {
            val numbers = linkedSetOf<String>()
            val controls = mutableListOf<AccessibilityNodeInfo>()
            var exactName = false
            val rowBounds = Rect().also { row.getBoundsInScreen(it) }
            fun inspect(node: AccessibilityNodeInfo, depth: Int) {
                if (depth > 8 || !node.isVisibleToUser) return
                when (node.viewIdResourceName?.substringAfter(":id/")) {
                    "search_result_title" -> exactName =
                        normalizedName(node.text?.toString().orEmpty()) == requested
                    "search_result_subtitle" -> {
                        val digits = node.text?.toString().orEmpty()
                            .replace(Regex("[^0-9]"), "")
                        if (digits.length in 10..15) numbers.add(digits)
                    }
                }
                if (node.contentDescription?.toString()?.equals("Call", true) == true ||
                    node.text?.toString()?.equals("Call", true) == true) {
                    var target: AccessibilityNodeInfo? = node
                    repeat(3) { if (target?.isClickable != true) target = target?.parent }
                    val targetBounds = Rect().also { target?.getBoundsInScreen(it) }
                    if (target?.isClickable == true &&
                        rowBounds.contains(targetBounds.centerX(), targetBounds.centerY()) &&
                        controls.none { it == target }) target?.let { controls.add(it) }
                }
                for (i in 0 until node.childCount) node.getChild(i)?.let { inspect(it, depth + 1) }
            }
            inspect(row, 0)
            if (exactName) matches.add(Match(numbers.singleOrNull().orEmpty(),
                controls.singleOrNull()))
        }
        if (matches.isEmpty()) return "WAITING_FOR_DIALER"
        if (matches.size != 1)
            return "Phone did not show exactly one matching contact row. No call was placed."
        val selected = matches.single()
        if (selected.number.isBlank() || selected.call == null)
            return "The matching contact row did not show one number and Call control. No call was placed."
        if (!selected.call.performAction(AccessibilityNodeInfo.ACTION_CLICK))
            return "Phone rejected the Call control for the matching contact. No call was placed."
        return "Android accepted Call for the exact contact visible in Phone search. Check the call screen for connection."
    }

    /** Completes a dial request only when the visible dialer shows the exact number. */
    internal fun callVisibleNumber(number: String): String {
        val root = externalRoot() ?: return "WAITING_FOR_DIALER"
        val normalized = number.replace(Regex("[^0-9]"), "")
        if (normalized.length < 6) return "The requested phone number is invalid. No call was placed."
        val bounds = Rect().also { root.getBoundsInScreen(it) }
        var numberVisible = false
        val buttons = mutableListOf<AccessibilityNodeInfo>()
        val matchingRows = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || !node.isVisibleToUser || node.isPassword) return
            val text = node.text?.toString().orEmpty().replace(Regex("[^0-9]"), "")
            if (text == normalized ||
                (text.length in 10..15 && normalized.length in 10..15 &&
                    text.takeLast(10) == normalized.takeLast(10))) {
                numberVisible = true
                var row: AccessibilityNodeInfo? = node
                repeat(8) {
                    if (row?.viewIdResourceName?.substringAfter(":id/") != "search_result")
                        row = row?.parent
                }
                row?.takeIf {
                    it.viewIdResourceName?.substringAfter(":id/") == "search_result" &&
                        matchingRows.none { known -> known == it }
                }?.let { matchingRows.add(it) }
            }
            val label = listOf(node.contentDescription, node.text).firstOrNull {
                it?.toString()?.trim()?.equals("Call", true) == true
            }
            if (label != null) {
                var target: AccessibilityNodeInfo? = node
                repeat(3) { if (target?.isClickable != true) target = target?.parent }
                val targetBounds = Rect().also { target?.getBoundsInScreen(it) }
                if (target?.isClickable == true && bounds.contains(targetBounds.centerX(),
                        targetBounds.centerY()) && buttons.none { it == target })
                    target?.let { buttons.add(it) }
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (!numberVisible) return "WAITING_FOR_DIALER"
        val rowButtons = mutableListOf<AccessibilityNodeInfo>()
        if (matchingRows.size == 1) {
            val row = matchingRows.single()
            fun collect(node: AccessibilityNodeInfo, depth: Int) {
                if (depth > 8 || !node.isVisibleToUser) return
                if (node.contentDescription?.toString()?.equals("Call", true) == true ||
                    node.text?.toString()?.equals("Call", true) == true) {
                    var target: AccessibilityNodeInfo? = node
                    repeat(3) { if (target?.isClickable != true) target = target?.parent }
                    val rowBounds = Rect().also { row.getBoundsInScreen(it) }
                    val targetBounds = Rect().also { target?.getBoundsInScreen(it) }
                    if (target?.isClickable == true &&
                        rowBounds.contains(targetBounds.centerX(), targetBounds.centerY()) &&
                        rowButtons.none { it == target }) target?.let { rowButtons.add(it) }
                }
                for (i in 0 until node.childCount) node.getChild(i)?.let { collect(it, depth + 1) }
            }
            collect(row, 0)
        }
        val selected = when {
            matchingRows.isNotEmpty() -> rowButtons.singleOrNull()
            else -> buttons.singleOrNull()
        } ?: return "The dialer did not expose one Call button for the verified number. No call was placed."
        if (!selected.performAction(AccessibilityNodeInfo.ACTION_CLICK))
            return "The dialer rejected the Call button. No call was placed."
        return "Android accepted the visible Call button for the verified number. Check the call screen for connection."
    }

    /** Advances one SMS step using only the current Google Messages accessibility tree. */
    internal fun visibleSmsStep(person: String, message: String): JSONObject {
        fun result(state: String, text: String = "") = JSONObject()
            .put("state", state).put("message", text)
        val root = externalRoot() ?: return result("wait")
        if (root.packageName?.toString() != smsTargetPackage)
            return result("blocked", "Messages was not the foreground app. No SMS was sent.")
        fun id(node: AccessibilityNodeInfo) =
            node.viewIdResourceName?.substringAfter(":id/").orEmpty()
        fun name(value: String) = value.lowercase()
            .replace(Regex("""[^\p{L}\p{N}]+"""), " ").trim()
        val requested = name(person)
        if (requested.isBlank() || message.isBlank())
            return result("blocked", "The recipient or SMS text was empty. No SMS was sent.")
        val nodes = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || !node.isVisibleToUser || node.isPassword) return
            nodes.add(node)
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        fun clickable(node: AccessibilityNodeInfo): AccessibilityNodeInfo? {
            var target: AccessibilityNodeInfo? = node
            repeat(6) { if (target?.isClickable != true) target = target?.parent }
            return target?.takeIf { it.isVisibleToUser && it.isClickable &&
                it.actionList.any { action -> action.id == AccessibilityNodeInfo.ACTION_CLICK } }
        }
        val start = nodes.filter { id(it) == "start_chat_fab" }.mapNotNull(::clickable).distinct()
        if (start.size == 1) {
            smsEventEditor = null
            smsFocusRequestedFor = null
            if (!start.single().performAction(AccessibilityNodeInfo.ACTION_CLICK))
                return result("blocked", "Messages rejected Start chat. No SMS was sent.")
            return result("progress", "Opened New chat in Messages.")
        }
        if (nodes.any { it.text?.toString() == "New chat" }) {
            val fields = nodes.filter { id(it) == "ContactSearchField" && it.isEditable }
            if (fields.size != 1)
                return result("blocked", "The New chat recipient field was not uniquely readable. No SMS was sent.")
            val field = fields.single()
            val fieldBounds = Rect().also { field.getBoundsInScreen(it) }
            val selectedChip = nodes.any { node ->
                val bounds = Rect().also { node.getBoundsInScreen(it) }
                node !== field && name(node.text?.toString().orEmpty()) == requested &&
                    bounds.top >= fieldBounds.top && bounds.bottom <= fieldBounds.bottom
            }
            if (selectedChip && !field.text?.toString().orEmpty().equals(person, true)) {
                val next = nodes.filter { it.text?.toString() == "Next" }
                    .mapNotNull(::clickable).distinct()
                if (next.size != 1)
                    return result("blocked", "The selected recipient had no unique Next control. No SMS was sent.")
                if (!next.single().performAction(AccessibilityNodeInfo.ACTION_CLICK))
                    return result("blocked", "Messages rejected Next. No SMS was sent.")
                smsEventEditor = null
                smsFocusRequestedFor = null
                return result("progress", "Opened the selected contact conversation.")
            }
            if (!field.text?.toString().orEmpty().equals(person, true)) {
                val args = Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, person)
                }
                if (!field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args))
                    return result("blocked", "Messages rejected recipient search text. No SMS was sent.")
                return result("progress", "Searched the visible recipient field.")
            }
            val list = nodes.singleOrNull { id(it) == "ContactSuggestionList" }
                ?: return result("wait")
            val rows = mutableListOf<AccessibilityNodeInfo>()
            fun findRows(node: AccessibilityNodeInfo, depth: Int) {
                if (depth > 8 || !node.isVisibleToUser) return
                if (node !== list && clickable(node) == node &&
                    node.childCount > 0 && rows.none { it == node }) {
                    val titles = mutableListOf<String>()
                    val numbers = linkedSetOf<String>()
                    fun inspect(child: AccessibilityNodeInfo, level: Int) {
                        if (level > 5) return
                        if (child.className?.toString()?.endsWith("TextView") == true) {
                            val text = child.text?.toString().orEmpty()
                            if (name(text) == requested) titles.add(text)
                            val digits = text.replace(Regex("[^0-9]"), "")
                            if (digits.length in 10..15) numbers.add(digits)
                        }
                        for (i in 0 until child.childCount)
                            child.getChild(i)?.let { inspect(it, level + 1) }
                    }
                    inspect(node, 0)
                    if (titles.isNotEmpty() && numbers.size == 1) rows.add(node)
                }
                for (i in 0 until node.childCount) node.getChild(i)?.let { findRows(it, depth + 1) }
            }
            findRows(list, 0)
            if (rows.isEmpty()) return result("wait")
            if (rows.size != 1)
                return result("blocked", "Several recipient rows matched the name. No SMS was sent.")
            if (!rows.single().performAction(AccessibilityNodeInfo.ACTION_CLICK))
                return result("blocked", "Messages rejected the matching recipient row. No SMS was sent.")
            return result("progress", "Selected the unique visible recipient row.")
        }
        val smsOnlyLabel = nodes.singleOrNull {
            it.text?.toString() == "Only send SMS and MMS messages"
        }
        if (smsOnlyLabel != null) {
            val switch = clickable(smsOnlyLabel)
            if (switch?.isCheckable != true)
                return result("blocked", "Messages did not expose its SMS mode switch. No SMS was sent.")
            if (!switch.isChecked) {
                if (!switch.performAction(AccessibilityNodeInfo.ACTION_CLICK))
                    return result("blocked", "Messages rejected SMS mode. No SMS was sent.")
                return result("progress", "Selected SMS mode for the visible conversation.")
            }
            smsModeVerifiedFor = requested
            if (!performGlobalAction(GLOBAL_ACTION_BACK))
                return result("blocked", "Could not return to the SMS conversation. No SMS was sent.")
            return result("progress", "Verified SMS mode and returned to the conversation.")
        }
        val height = Rect().also { root.getBoundsInScreen(it) }.height()
        val headerMatches = nodes.count { node ->
            val bounds = Rect().also { node.getBoundsInScreen(it) }
            name(node.text?.toString().orEmpty()) == requested && bounds.top < height * 0.2
        }
        if (headerMatches != 1) return result("wait")
        if (smsTargetPackage == "com.google.android.apps.messaging" &&
            smsModeVerifiedFor != requested) {
            val title = nodes.singleOrNull { id(it) == "top_app_bar_title_row" && it.isClickable }
                ?: return result("blocked", "The conversation details control was not visible. No SMS was sent.")
            if (!title.performAction(AccessibilityNodeInfo.ACTION_CLICK))
                return result("blocked", "Messages rejected conversation details. No SMS was sent.")
            return result("progress", "Checked the visible conversation's SMS mode.")
        }
        val focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
        val eventEditor = smsEventEditor?.takeIf { editor ->
            editor.refresh() && editor.packageName?.toString() ==
                smsTargetPackage && editor.isVisibleToUser &&
                editor.isEditable && !editor.isPassword
        }
        val editors = (nodes + listOfNotNull(focused, eventEditor)).filter { it.isEditable && !it.isPassword }
            .distinct()
        if (editors.isEmpty()) {
            if (smsFocusRequestedFor == requested)
                return result("blocked", "Google Messages did not expose its draft editor after focus. No SMS was sent.")
            val shortcuts = nodes.singleOrNull { id(it) == "ComposeRowIcon:Shortcuts" }
            val emotive = nodes.singleOrNull { id(it) == "ComposeRowIcon:Emotive" }
            if (shortcuts == null || emotive == null)
                return result("blocked", "The live conversation has no recognizable composer. No SMS was sent.")
            val left = Rect().also { shortcuts.getBoundsInScreen(it) }
            val right = Rect().also { emotive.getBoundsInScreen(it) }
            if (left.right >= right.left || left.centerY() != right.centerY())
                return result("blocked", "The visible composer controls were ambiguous. No SMS was sent.")
            val path = Path().apply { moveTo((left.right + right.left) / 2f,
                left.centerY().toFloat()) }
            if (!dispatchGesture(GestureDescription.Builder().addStroke(
                    GestureDescription.StrokeDescription(path, 0, 80)).build(), null, null))
                return result("blocked", "Messages rejected draft focus. No SMS was sent.")
            smsFocusRequestedFor = requested
            return result("progress", "Focused the visible Messages composer.")
        }
        if (editors.size != 1)
            return result("blocked", "Several editable fields were exposed. No SMS was sent.")
        val editor = editors.single()
        val editorBounds = Rect().also { editor.getBoundsInScreen(it) }
        if (editorBounds.top < height * 0.55)
            return result("blocked", "The editable field was outside the composer. No SMS was sent.")
        if (editor.text?.toString() != message) {
            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, message)
            }
            if (!editor.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args))
                return result("blocked", "Messages rejected the exact draft text. No SMS was sent.")
            return result("progress", "Entered the exact visible SMS draft.")
        }
        val send = nodes.filter { node ->
            val label = node.contentDescription?.toString().orEmpty()
            (label.contains("Send SMS", true) || label.contains("Send text message", true) ||
                id(node) == "Compose:Draft:Send") &&
                !label.contains("encrypted", true)
        }.mapNotNull(::clickable).distinct()
        if (send.size != 1)
            return result("blocked", "The live screen did not expose one SMS Send control. No SMS was sent.")
        if (!send.single().performAction(AccessibilityNodeInfo.ACTION_CLICK))
            return result("blocked", "Messages rejected Send. No SMS was sent.")
        return result("sent", "Android accepted the SMS Send control.")
    }

    /** Sends only an exact visible draft addressed to the requested person or number. */
    internal fun sendVisibleSms(person: String, number: String, message: String): String {
        val root = externalRoot() ?: return "WAITING_FOR_MESSAGES"
        val bounds = Rect().also { root.getBoundsInScreen(it) }
        val digits = number.replace(Regex("[^0-9]"), "")
        var recipientVisible = false
        var exactDraft = 0
        val sendButtons = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > 24 || !node.isVisibleToUser || node.isPassword) return
            val label = listOf(node.contentDescription, node.text).firstOrNull { !it.isNullOrBlank() }
                ?.toString()?.trim().orEmpty()
            if (label.contains(person, true) ||
                (digits.length >= 6 && label.replace(Regex("[^0-9]"), "").contains(digits)))
                recipientVisible = true
            if (node.isEditable && node.text?.toString() == message) exactDraft++
            if (label.equals("Send SMS", true) || label.equals("SMS", true) ||
                label.equals("Send", true)) {
                var target: AccessibilityNodeInfo? = node
                repeat(3) { if (target?.isClickable != true) target = target?.parent }
                val targetBounds = Rect().also { target?.getBoundsInScreen(it) }
                if (target?.isClickable == true && targetBounds.centerY() > bounds.top + bounds.height() * 0.55f &&
                    sendButtons.none { it == target }) target?.let { sendButtons.add(it) }
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, depth + 1) }
        }
        visit(root, 0)
        if (!recipientVisible || exactDraft != 1) return "WAITING_FOR_MESSAGES"
        if (sendButtons.size != 1) return "The SMS app did not expose one Send button. No message was sent."
        if (!sendButtons.single().performAction(AccessibilityNodeInfo.ACTION_CLICK))
            return "The SMS app rejected Send. No message was sent."
        return "Android accepted Send for the verified recipient and exact SMS draft. Check the conversation for delivery."
    }

    private fun isSensitiveInputType(inputType: Int): Boolean {
        val variation = inputType and InputType.TYPE_MASK_VARIATION
        return variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
            variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD ||
            variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
            variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD
    }

    private fun labelBoundsAllowTap(node: AccessibilityNodeInfo, screen: Rect): Boolean {
        val bounds = Rect().also { node.getBoundsInScreen(it) }
        return bounds.width() in 20..(screen.width() * 0.85f).toInt() &&
            bounds.height() in 20..(screen.height() * 0.35f).toInt() &&
            screen.contains(bounds.centerX(), bounds.centerY())
    }

}
