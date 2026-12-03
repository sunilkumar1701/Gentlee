package com.gentlee.local

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import com.facebook.react.bridge.ReactApplicationContext
import com.gentlee.voice.AgentOverlayWindow
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject

/** Local, bounded observe/act workflow for an explicit Agent request. */
internal class AgentTaskRunner(
    private val app: ReactApplicationContext,
    private val allowed: () -> Boolean,
    private val plan: (String, JSONObject, JSONArray) -> JSONObject,
    private val progress: (String) -> Unit,
) {
    private val main = Handler(Looper.getMainLooper())
    private val stepMemory = AgentStepMemory(app)

    private fun <T> onMain(block: () -> T): T {
        val result = CompletableFuture<T>()
        check(main.post { try { result.complete(block()) } catch (e: Exception) { result.completeExceptionally(e) } })
        return result.get(5, TimeUnit.SECONDS)
    }

    fun run(goal: String, initialPackage: String? = null): String {
        if (!AgentActionGate.mayExecute(allowed())) return AgentActionGate.pausedReply
        stepMemory.clearPending()
        GentleeAccessibilityService.screenTaskRunning = true
        try { return runInternal(goal, initialPackage) }
        finally { GentleeAccessibilityService.screenTaskRunning = false }
    }

    private fun runInternal(goal: String, initialPackage: String? = null): String {
        val deadline = SystemClock.elapsedRealtime() + 300_000L
        val history = JSONArray()
        var accepted = 0
        var opened = initialPackage != null
        var expectedPackage: String? = initialPackage
        var lastActionSignature: String? = null
        var previousScreenSignature: String? = null
        var unchangedActions = 0
        val communication = ReferenceActionTool.parse(goal)?.let {
            if (it is ReferenceActionTool.Command.Dial ||
                it is ReferenceActionTool.Command.Sms) it else null
        }
        val recipient = Regex("""(?i)\bsearch\s+for\s+([\p{L}\p{N} _'-]{1,50}?)\s+(?:and|then)\s+send\b""")
            .find(goal)?.groupValues?.get(1)?.trim()
            ?: Regex("""(?i)\bsend\s+.+?\s+message\s+to\s+([\p{L}\p{N} _'-]{1,50})[.!]?$""")
                .find(goal)?.groupValues?.get(1)?.trim()
        val requestedMessage = Regex("""(?i)\bsend\s+(?:him|her|them)\s+(?:a\s+)?(.{1,200}?)\s+message\b""")
            .find(goal)?.groupValues?.get(1)?.trim()?.trim('"', '\'', ' ')
            ?: Regex("""(?i)\bsend\s+(?:a\s+)?(.{1,200}?)\s+message\s+to\s+""")
                .find(goal)?.groupValues?.get(1)?.trim()?.trim('"', '\'', ' ')
        var recipientOpened = false
        var searchTyped = false
        var messageTyped = false
        var sendTapped = false
        var resultTapped = false
        var resultWaits = 0
        var recoveryBacks = 0
        var screenWaits = 0
        var loadingWaits = 0
        var plannedWaits = 0
        var phoneSearchWaits = 0
        val requestedApp = explicitApp(goal)?.takeUnless { it.equals("current app", true) }
        val requestedSearch = searchWords(goal, requestedApp)
            ?.takeUnless { requestedMessage != null }
        var generalSearchTyped = false
        var generalSearchSubmitted = false
        val exactOpen = LaunchTool.target(goal) != null
        if (initialPackage != null) {
            history.put(JSONObject().put("action", "open_app").put("result", "accepted"))
            accepted++
        }
        if (requestedApp != null && !opened) {
            if (!allowed()) return "Task cancelled."
            var launched = openObservedApp(requestedApp)
            var openedApp = requestedApp
            if (!launched.optBoolean("available") && requestedApp == "Gallery") {
                launched = openObservedApp("Photos")
                openedApp = "Photos"
            }
            if (!launched.optBoolean("available")) return launched.optString("error")
            opened = true
            accepted++
            expectedPackage = launched.optString("package")
            history.put(JSONObject().put("action", "open_app").put("result", "accepted"))
            progress("Opened $openedApp from the visible launcher.")
            if (exactOpen) return "Opened $requestedApp from the app drawer."
        }
        if (communication is ReferenceActionTool.Command.Sms)
            return runVisibleSms(communication, expectedPackage.orEmpty())
        for (step in (accepted + 1)..10) {
            if (!allowed()) return "Task cancelled."
            if (SystemClock.elapsedRealtime() >= deadline) return "Task timed out after $accepted accepted actions."
            val service = GentleeAccessibilityService.connected
                ?: waitForAccessibilityService()
                ?: return GentleeAccessibilityService.connectionMessage(app)
            val canSend = expectedPackage == "com.whatsapp" && recipientOpened && messageTyped
            val socialActions = if (expectedPackage == "com.instagram.android") buildSet {
                if (Regex("(?i)\\blike\\b").containsMatchIn(goal)) add("Like")
                if (Regex("(?i)\\bfollow\\b").containsMatchIn(goal)) add("Follow")
            } else emptySet()
            val view = stableView(service, previousScreenSignature, canSend, socialActions)
            previousScreenSignature = screenSignature(view)
            val currentPackage = view.optString("package")
            if (expectedPackage != null && view.optBoolean("available") &&
                currentPackage != expectedPackage) {
                return "The foreground app changed unexpectedly; I stopped after $accepted accepted actions."
            }
            if (!view.optBoolean("available")) {
                Thread.sleep(500)
                continue
            }
            if (view.optBoolean("loading") && !hasReadyControl(view)) {
                if (loadingWaits++ >= 3)
                    return "The target app kept showing a loading screen; no further action was taken."
                Thread.sleep(700)
                continue
            }
            loadingWaits = 0
            // The final call/send step is performed only on a fresh, visible
            // screen that contains the exact recipient and one action control.
            // Never retry either irreversible action after Android accepts it.
            val finalCommunication = when (communication) {
                is ReferenceActionTool.Command.Dial -> {
                    val number = communication.person.replace(Regex("[ ()-]"), "")
                    if (Regex("\\+?[0-9]{6,15}").matches(number))
                        onMain { service.callVisibleNumber(number) }
                    else {
                        val items = view.optJSONArray("elements") ?: JSONArray()
                        val searchReady = (0 until items.length()).any { index ->
                            items.optJSONObject(index)?.let { item ->
                                item.optString("resourceId") == "open_search_view_edit_text" &&
                                    item.optString("value").equals(communication.person, true)
                            } == true
                        }
                        if (searchReady) onMain { service.callVisibleContact(communication.person) }
                        else "WAITING_FOR_DIALER"
                    }
                }
                else -> null
            }
            if (finalCommunication?.startsWith("Android accepted") == true) {
                Log.i("GentleeAgent", "final_action=${if (communication is ReferenceActionTool.Command.Dial) "call" else "sms"} accepted=true")
                val after = stableView(service, previousScreenSignature, false, socialActions)
                val changed = screenSignature(after) != previousScreenSignature
                val message = (communication as? ReferenceActionTool.Command.Sms)?.body
                val appeared = message != null &&
                    visibleMessageCount(after, message) > visibleMessageCount(view, message)
                progress("Android accepted the final visible communication action; delivery is unverified.")
                return when {
                    appeared -> "Android accepted Send and the outgoing SMS appeared in the conversation. Delivery is unverified."
                    communication is ReferenceActionTool.Command.Sms ->
                        "Android accepted Send, but I could not verify an outgoing SMS. Check Messages before retrying."
                    changed -> "Android accepted Call and the Phone screen changed. Call connection is unverified."
                    else -> "Android accepted Call, but I could not verify an in-call screen. Check Phone before retrying."
                }
            }
            if (finalCommunication != null &&
                !finalCommunication.startsWith("WAITING_FOR_")) return finalCommunication
            if (expectedPackage == "com.whatsapp" && recipient != null && !recipientOpened) {
                val items = view.optJSONArray("elements")
                val inNamedChat = (0 until (items?.length() ?: 0)).any { index ->
                    items?.optJSONObject(index)?.let { item ->
                        item.optString("resourceId") == "conversation_contact_name" &&
                            item.optString("label").contains(recipient, true)
                    } == true
                }
                if (inNamedChat) recipientOpened = true
            }
            // The local planner sees every fresh screen. Grounded shortcuts
            // below recover only specific, visible controls when it cannot
            // advance; they do not replace the observe/decide loop.
            var decision = if (communication is ReferenceActionTool.Command.Dial &&
                expectedPackage == "com.google.android.dialer" &&
                finalCommunication == "WAITING_FOR_DIALER")
                JSONObject().put("action", "wait") else plan(goal, view, history)
            if (communication is ReferenceActionTool.Command.Dial &&
                expectedPackage == "com.google.android.dialer" &&
                finalCommunication == "WAITING_FOR_DIALER") {
                val items = view.optJSONArray("elements") ?: JSONArray()
                val fields = (0 until items.length()).filter { index ->
                    items.optJSONObject(index)?.let { item ->
                        item.optBoolean("edit") &&
                            item.optString("label").equals("Search contacts", true)
                    } == true
                }
                if (fields.size == 1) {
                    val field = items.getJSONObject(fields.single())
                    if (!field.optString("value").equals(communication.person, true)) {
                        decision = if (field.optString("resourceId") == "search_bar" &&
                            field.optBoolean("tap"))
                            JSONObject().put("action", "tap_index").put("index", fields.single())
                        else JSONObject().put("action", "type")
                            .put("field", field.optString("label"))
                            .put("text", communication.person)
                    } else {
                        if (phoneSearchWaits++ >= 4)
                            return "Phone did not show the verified number and Call control. No call was placed."
                        Thread.sleep(500)
                        continue
                    }
                }
            }
            if (requestedSearch != null && !generalSearchSubmitted &&
                decision.optString("action") in setOf("done", "open_app", "wait")) {
                val items = view.optJSONArray("elements")
                val searchFields = (0 until (items?.length() ?: 0)).filter { index ->
                    items?.optJSONObject(index)?.let { it.optBoolean("edit") &&
                        it.optString("label").contains("search", true) } == true
                }
                val searchButtons = (0 until (items?.length() ?: 0)).filter { index ->
                    items?.optJSONObject(index)?.let { it.optBoolean("tap") &&
                        it.optString("label").equals("Search", true) } == true
                }
                decision = when {
                    searchFields.size == 1 && !generalSearchTyped -> JSONObject()
                        .put("action", "type")
                        .put("field", items!!.getJSONObject(searchFields.single()).optString("label"))
                        .put("text", requestedSearch)
                    searchFields.size == 1 && generalSearchTyped &&
                        items!!.getJSONObject(searchFields.single()).optBoolean("submitSearch") ->
                        JSONObject().put("action", "submit_search")
                            .put("field", items.getJSONObject(searchFields.single()).optString("label"))
                    searchButtons.size == 1 -> JSONObject().put("action", "tap_index")
                        .put("index", searchButtons.single())
                    else -> return if (generalSearchTyped)
                        "Search text was entered, but this app did not expose a search submit control."
                    else "No unique search control was visible in the opened app."
                }
            }
            if (expectedPackage == "com.whatsapp" && recipient != null &&
                requestedMessage != null && !sendTapped &&
                decision.optString("action") in setOf("open_app", "done")) {
                val items = view.optJSONArray("elements")
                fun firstMatching(check: (JSONObject) -> Boolean): Int? =
                    (0 until (items?.length() ?: 0)).firstOrNull { index ->
                        items?.optJSONObject(index)?.let(check) == true
                    }
                val contactRows = (0 until (items?.length() ?: 0)).filter { index ->
                    items?.optJSONObject(index)?.let { item ->
                        item.optBoolean("tap") &&
                            item.optString("label").startsWith(recipient, true) &&
                            item.optString("resourceId") in setOf("conversations_row_contact_name",
                                "contact_name", "contact_row_container")
                    } == true
                }
                if (!recipientOpened && contactRows.size > 1)
                    return "Several chats match $recipient. Open the intended chat and retry."
                val nextIndex = when {
                    messageTyped -> null
                    recipientOpened -> firstMatching { it.optBoolean("edit") &&
                        it.optString("resourceId") == "entry" }
                    else -> contactRows.singleOrNull()
                }
                if (messageTyped) {
                    decision = JSONObject().put("action", "send_whatsapp")
                } else if (nextIndex != null) {
                    decision = if (recipientOpened && !messageTyped)
                        JSONObject().put("action", "type")
                            .put("field", items!!.getJSONObject(nextIndex).optString("label"))
                            .put("text", requestedMessage)
                    else JSONObject().put("action", "tap_index").put("index", nextIndex)
                } else if (!recipientOpened) {
                    val searchField = firstMatching { it.optBoolean("edit") &&
                        it.optString("resourceId") == "search_input" }
                    val searchButton = firstMatching { it.optBoolean("tap") &&
                        it.optString("resourceId") == "search_text" }
                    decision = when {
                        searchField != null && !searchTyped -> JSONObject().put("action", "type")
                            .put("field", items!!.getJSONObject(searchField).optString("label"))
                            .put("text", recipient)
                        searchButton != null -> JSONObject().put("action", "tap_index")
                            .put("index", searchButton)
                        searchField == null -> if (recoveryBacks < 2) JSONObject().put("action", "back")
                            else decision
                        else -> decision
                    }
                    if (searchField != null && searchTyped && decision.optString("action") == "done") {
                        if (screenWaits++ < 6) {
                            Thread.sleep(500)
                            continue
                        }
                        return "I could not find a matching WhatsApp chat for $recipient. No message was sent."
                    }
                }
            }
            if (expectedPackage == "com.whatsapp" && recipientOpened && !messageTyped &&
                decision.optString("action") == "done" && screenWaits++ < 3) {
                Thread.sleep(500)
                continue
            }
            if (expectedPackage == "com.google.android.youtube" && goal.contains("play", true) &&
                (requestedSearch == null || generalSearchSubmitted) &&
                !resultTapped &&
                decision.optString("action") in setOf("open_app", "done")) {
                val items = view.optJSONArray("elements")
                val firstVideo = (0 until (items?.length() ?: 0)).firstOrNull { index ->
                    isVideoResult(items?.optJSONObject(index), requestedSearch, view.optInt("height"))
                }
                if (firstVideo != null) decision = JSONObject()
                    .put("action", "tap_index").put("index", firstVideo)
                else if (resultWaits++ < 3) {
                    Thread.sleep(650)
                    continue
                } else decision = plan(goal, view, history)
            }
            if (opened && expectedPackage != "com.google.android.youtube" &&
                requestedSearch == null &&
                decision.optString("action") in setOf("open_app", "done") &&
                goal.contains("search", true)) {
                val items = view.optJSONArray("elements")
                val searchControls = (0 until (items?.length() ?: 0)).mapNotNull { index ->
                    items?.optJSONObject(index)?.takeIf { item ->
                        item.optBoolean("tap") && item.optString("label").equals("Search", true)
                    }
                }
                if (searchControls.size == 1) decision = JSONObject()
                    .put("action", "tap").put("label", "Search")
            }
            val wantsSettings = expectedPackage == "com.whatsapp" &&
                Regex("(?i)\\bsettings?\\b").containsMatchIn(goal)
            val settingsVisible = wantsSettings &&
                (0 until (view.optJSONArray("screenText")?.length() ?: 0)).any { index ->
                    view.optJSONArray("screenText")?.optString(index)
                        ?.equals("Settings", true) == true
                }
            if (wantsSettings && !settingsVisible) {
                val items = view.optJSONArray("elements") ?: JSONArray()
                val navigation = listOf("Settings", "More options", "Menu", "More")
                    .firstNotNullOfOrNull { label ->
                        (0 until items.length()).filter { index ->
                            items.optJSONObject(index)?.let {
                                it.optBoolean("tap") && it.optString("label")
                                    .equals(label, true)
                            } == true
                        }.singleOrNull()
                    }
                if (navigation != null) decision = JSONObject()
                    .put("action", "tap_index").put("index", navigation)
            }
            if (!allowed()) return "Task cancelled."
            val action = decision.optString("action")
            val signature = listOf(previousScreenSignature, action, decision.optString("app_name"),
                decision.optString("label"), decision.optString("field"),
                decision.optString("direction"), decision.optInt("index", -1)).joinToString("|")
            if (signature == lastActionSignature && action !in setOf("wait"))
                return "The planner repeated an action without clear progress; I stopped."
            lastActionSignature = signature
            val result = when (action) {
                "done" -> {
                    if (settingsVisible && expectedPackage != null)
                        stepMemory.offer(goal, expectedPackage, history)
                    return when {
                    requestedMessage != null && !sendTapped ->
                        "The message was not sent. I could not finish the requested screen steps."
                    wantsSettings && !settingsVisible ->
                        "WhatsApp opened, but I could not verify its Settings screen."
                    wantsSettings && settingsVisible -> "WhatsApp Settings is visible."
                    goal.contains("play", true) && expectedPackage == "com.google.android.youtube" && !resultTapped ->
                        "YouTube search opened, but I could not select a result to play."
                    accepted > 0 ->
                        "I completed $accepted screen actions, but could not verify the final objective. Check the app before retrying."
                    else -> "No supported action was completed."
                    }
                }
                "open_app" -> {
                    if (opened) return "The app is already open, but the local planner could not choose a screen action."
                    val name = decision.optString("app_name").trim()
                    if (name.isBlank() || name.length > 48 ||
                        !name.equals(explicitApp(goal), ignoreCase = true))
                        return "The proposed app was not explicitly named in your request."
                    val launched = openObservedApp(name)
                    if (!launched.optBoolean("available")) return launched.optString("error")
                    opened = true
                    expectedPackage = launched.optString("package")
                    "Opened $name from the app drawer."
                }
                "tap" -> {
                    val label = decision.optString("label").trim()
                    if (!view.optBoolean("available") || !hasElement(view, label, "tap"))
                        return "The proposed tap target was not uniquely available on the current screen."
                    val outcome = onMain { service.tapExact(label, keepTaskAlive = true,
                        allowSend = canSend && label.equals("Send", true),
                        socialActions = socialActions) }
                    if (outcome.startsWith("Android accepted") && canSend &&
                        label.equals("Send", true)) sendTapped = true
                    if (outcome.startsWith("Android accepted") &&
                        expectedPackage == "com.google.android.youtube" &&
                        goal.contains("play", true) && label.contains("play video", true)) resultTapped = true
                    outcome
                }
                "tap_index", "long_press_index" -> {
                    val index = decision.optInt("index", -1)
                    val item = view.optJSONArray("elements")?.optJSONObject(index)
                    if (item?.optBoolean("tap") != true ||
                        item.optString("label").isBlank())
                        return "The proposed screen control was not available."
                    if (action == "long_press_index" &&
                        (!Regex("(?i)\\b(pin|unpin|long.press|hold)\\b").containsMatchIn(goal) ||
                            !item.optBoolean("longPress")))
                        return "A long press was not requested on this visible control."
                    val label = item.optString("label")
                    if (socialActions.any { label.equals(it, true) } &&
                        !hasElement(view, label, "tap"))
                        return "Several $label controls are visible. Open the intended item first."
                    val outcome = onMain { service.tapIndex(index, label,
                        allowSend = canSend && label.equals("Send", true),
                        longPress = action == "long_press_index",
                        socialActions = socialActions) }
                    if (outcome.startsWith("Android accepted") &&
                        expectedPackage == "com.google.android.youtube" &&
                        goal.contains("play", true) && generalSearchSubmitted &&
                        isVideoResult(item, requestedSearch, view.optInt("height"))) resultTapped = true
                    if (outcome.startsWith("Android accepted") && canSend &&
                        label.equals("Send", true)) sendTapped = true
                    outcome
                }
                "type" -> {
                    val field = decision.optString("field").trim()
                    val value = decision.optString("text").trim()
                    if (!view.optBoolean("available") || !hasElement(view, field, "edit") ||
                        value.isBlank() || value.length > 100 || !userRequestedWords(value, goal))
                        return "The proposed text entry was outside the current request or screen."
                    var outcome = onMain { service.typeExact(value, field, keepTaskAlive = true) }
                    if (outcome == "Open Gentlee from the tile over a non-system app and retry." &&
                        expectedPackage != null) {
                        Thread.sleep(400)
                        val refreshedService = GentleeAccessibilityService.connected
                        val freshView = refreshedService?.let { onMain { it.taskView(false, 90) } }
                        if (freshView?.optString("package") == expectedPackage &&
                            hasElement(freshView, field, "edit")) {
                            outcome = onMain {
                                refreshedService.typeExact(value, field, keepTaskAlive = true)
                            }
                        }
                    }
                    if (outcome.startsWith("Android accepted") &&
                        expectedPackage == "com.whatsapp" && recipient != null &&
                        value.equals(recipient, true) && field.contains("search", true)) searchTyped = true
                    if (outcome.startsWith("Android accepted") && recipientOpened &&
                        requestedMessage != null && value.equals(requestedMessage, true) &&
                        !field.contains("search", true)) messageTyped = true
                    if (outcome.startsWith("Android accepted") && requestedSearch != null &&
                        value.equals(requestedSearch, true) && field.contains("search", true))
                        generalSearchTyped = true
                    outcome
                }
                "submit_search" -> {
                    val field = decision.optString("field").trim()
                    if (!view.optBoolean("available") || !hasElement(view, field, "submitSearch"))
                        return "No unique search field supports submission on this screen."
                    onMain { service.submitSearch(field, keepTaskAlive = true) }.also {
                        if (it.startsWith("Android accepted") && generalSearchTyped)
                            generalSearchSubmitted = true
                    }
                }
                "scroll" -> {
                    val direction = decision.optString("direction")
                    if (!view.optBoolean("available") || direction !in setOf("up", "down") ||
                        !hasScrollable(view)) return "No unique scroll action was available."
                    onMain { service.taskScroll(direction) }
                }
                "swipe" -> {
                    val direction = decision.optString("direction")
                    if (direction !in setOf("up", "down", "left", "right"))
                        return "The planner proposed an unsupported swipe."
                    onMain { service.taskSwipe(direction) }
                }
                "back" -> {
                    if (recoveryBacks >= 2) return "I could not find the requested chat after returning twice."
                    recoveryBacks++
                    onMain { service.taskBack() }
                }
                "wait" -> {
                    if (plannedWaits++ >= 3) return "The app did not expose the next screen after waiting."
                    Thread.sleep(850)
                    "Android accepted a wait for the app screen to settle."
                }
                "send_whatsapp" -> {
                    if (!recipientOpened || !messageTyped || recipient == null || requestedMessage == null)
                        return "The intended chat and exact draft were not verified. No message was sent."
                    val outcome = onMain { service.sendExactWhatsAppMessage(recipient, requestedMessage) }
                    if (outcome.startsWith("Android accepted")) sendTapped = true
                    outcome
                }
                else -> return "The local planner proposed an unsupported action; I stopped."
            }
            Log.i("GentleeAgent", "step=$step action=$action accepted=${result.startsWith("Android accepted")} package=${expectedPackage.orEmpty()}")
            if (!result.startsWith("Android accepted")) return result
            accepted++
            val after = stableView(service, previousScreenSignature, false, socialActions)
            val changed = screenSignature(after) != previousScreenSignature
            val typed = action == "type" && (0 until (after.optJSONArray("elements")?.length() ?: 0))
                .any { index -> after.optJSONArray("elements")?.optJSONObject(index)
                    ?.optString("value") == decision.optString("text") }
            val verifiedStep = changed || typed
            val observedLabel = when (action) {
                "tap_index", "long_press_index" -> view.optJSONArray("elements")
                    ?.optJSONObject(decision.optInt("index", -1))?.optString("label").orEmpty()
                "tap" -> decision.optString("label")
                "type", "submit_search" -> decision.optString("field")
                else -> ""
            }
            history.put(JSONObject().put("action", action)
                .put("result", if (verifiedStep) "screen_changed" else "unchanged")
                .put("label", observedLabel))
            progress("Step $step: $action ${if (verifiedStep) "changed the visible screen" else "had no visible change"}.")
            if (action == "send_whatsapp" || (canSend && sendTapped &&
                    action in setOf("tap", "tap_index"))) {
                val sentText = requestedMessage.orEmpty()
                val appeared = visibleMessageCount(after, sentText) >
                    visibleMessageCount(view, sentText)
                return if (appeared)
                    "Android accepted Send and the outgoing WhatsApp message is visible. Delivery and read status are unverified."
                else "Android accepted Send, but I could not verify the outgoing message. Check WhatsApp before retrying."
            }
            unchangedActions = if (!verifiedStep && action != "wait") unchangedActions + 1 else 0
            if (unchangedActions >= 2)
                return "Two actions caused no visible screen change. I stopped to avoid repeating them."
        }
        return "Stopped at the ten-step limit after $accepted accepted actions. Review the app for the result."
    }

    private fun runVisibleSms(command: ReferenceActionTool.Command.Sms,
        targetPackage: String): String {
        var waits = 0
        if (targetPackage.isBlank()) return "Messages did not expose its app identity. No SMS was sent."
        val initialService = GentleeAccessibilityService.connected
            ?: waitForAccessibilityService()
            ?: return GentleeAccessibilityService.connectionMessage(app)
        onMain { initialService.beginVisibleSms(targetPackage) }
        for (step in 1..16) {
            if (!allowed()) return "Task cancelled. No SMS was sent."
            val service = GentleeAccessibilityService.connected
                ?: waitForAccessibilityService()
                ?: return GentleeAccessibilityService.connectionMessage(app)
            val outcome = onMain { service.visibleSmsStep(command.person, command.body) }
            Log.i("GentleeAgent", "sms_step=$step state=${outcome.optString("state")}")
            when (outcome.optString("state")) {
                "sent" -> {
                    Log.i("GentleeAgent", "final_action=sms accepted=true")
                    val after = stableView(service, null, false, emptySet())
                    return if (visibleMessageCount(after, command.body) > 0)
                        "Android accepted Send and the outgoing SMS appeared in the conversation. Delivery is unverified."
                    else "Android accepted Send, but I could not verify an outgoing SMS. Check Messages before retrying."
                }
                "blocked" -> return outcome.optString("message")
                "progress" -> {
                    progress(outcome.optString("message"))
                    waits = 0
                }
                "wait" -> {
                    if (waits++ >= 4)
                        return "Messages did not expose the next requested control. No SMS was sent."
                }
                else -> return "Messages returned an unreadable screen. No SMS was sent."
            }
            Thread.sleep(500)
        }
        return "Stopped at the SMS screen-step limit. No SMS was sent."
    }

    private fun openObservedApp(requested: String): JSONObject {
        fun failure(message: String) = JSONObject().put("available", false).put("error", message)
        val service = GentleeAccessibilityService.connected ?: waitForAccessibilityService()
            ?: return failure(GentleeAccessibilityService.connectionMessage(app))
        val homeOpened = onMain {
            AgentOverlayWindow.show(app)
            service.openLauncherDrawer()
        }
        if (!homeOpened) return failure("Android did not open the home screen.")
        Thread.sleep(700)
        if (!onMain { service.swipeLauncherDrawer() })
            return failure("This launcher did not expose an app drawer Gentlee can control.")
        Thread.sleep(700)
        var found = onMain { service.tapLauncherApp(requested) }
        if (!found && onMain { service.searchLauncherApp(requested) }) {
            Thread.sleep(700)
            found = onMain { service.tapLauncherApp(requested) }
        }
        for (attempt in 0..1) {
            if (found || !allowed()) break
            if (!onMain { service.swipeLauncherDrawer() }) break
            Thread.sleep(450)
            found = onMain { service.tapLauncherApp(requested) }
        }
        if (!found) return failure("I could not find $requested in the visible app drawer. Install it or check its app label.")

        // An icon tap is only a request. Wait for the active external window and
        // a readable tree before reporting the app as open.
        val until = SystemClock.elapsedRealtime() + 12_000L
        var lastPackage = ""
        var stable = 0
        while (SystemClock.elapsedRealtime() < until) {
            if (!allowed()) return failure("Task cancelled.")
            Thread.sleep(300)
            val active = onMain { service.activeExternalPackage() }
            val view = onMain { service.taskView() }
            if (active != null && view.optBoolean("available") &&
                view.optString("package") == active) {
                stable = if (active == lastPackage) stable + 1 else 1
                lastPackage = active
                if (stable >= 2) return view
            }
        }
        return failure("The app icon was tapped, but Android did not expose a readable app screen within 12 seconds.")
    }

    /** Waits briefly for the accessibility service to become connected after a system restart. */
    private fun waitForAccessibilityService(): GentleeAccessibilityService? {
        for (i in 0..19) {
            Thread.sleep(300)
            GentleeAccessibilityService.connected?.let { return it }
        }
        return null
    }

    private fun screenSignature(view: JSONObject): String {
        val elements = view.optJSONArray("elements") ?: return "unavailable"
        val rows = (0 until minOf(elements.length(), 35)).map { index ->
            val item = elements.optJSONObject(index)
            listOf(item?.optString("label"), item?.optString("value"),
                item?.optString("resourceId")).joinToString(":")
        }
        return view.optString("package") + "|" + rows.joinToString("|")
    }

    private fun visibleMessageCount(view: JSONObject, message: String): Int {
        if (message.isBlank()) return 0
        val labels = view.optJSONArray("screenText") ?: JSONArray()
        val elements = view.optJSONArray("elements") ?: JSONArray()
        val plain = (0 until labels.length()).count { labels.optString(it) == message }
        val controls = (0 until elements.length()).count { index ->
            elements.optJSONObject(index)?.let { item ->
                !item.optBoolean("edit") && item.optString("label") == message
            } == true
        }
        return plain + controls
    }

    private fun hasReadyControl(view: JSONObject): Boolean {
        val items = view.optJSONArray("elements") ?: return false
        return (0 until items.length()).any { index ->
            items.optJSONObject(index)?.let {
                it.optBoolean("tap") || it.optBoolean("edit")
            } == true
        }
    }

    /** Wait for a changed, readable screen; stop waiting after two seconds. */
    private fun stableView(service: GentleeAccessibilityService, previous: String?,
        canSend: Boolean, socialActions: Set<String>): JSONObject {
        val until = SystemClock.elapsedRealtime() + 2_200L
        var latest = onMain { service.taskView(canSend, 90, socialActions) }
        var last = screenSignature(latest)
        var stable = 1
        while (allowed() && SystemClock.elapsedRealtime() < until) {
            if (latest.optBoolean("available") &&
                (!latest.optBoolean("loading") || hasReadyControl(latest)) &&
                stable >= 2 &&
                (previous == null || last != previous)) return latest
            Thread.sleep(220)
            latest = onMain { service.taskView(canSend, 90, socialActions) }
            val signature = screenSignature(latest)
            stable = if (signature == last) stable + 1 else 1
            last = signature
        }
        return latest
    }

    private fun hasElement(view: JSONObject, label: String, capability: String): Boolean {
        if (label.isBlank()) return false
        val items = view.optJSONArray("elements") ?: return false
        var count = 0
        for (i in 0 until items.length()) {
            val item = items.optJSONObject(i) ?: continue
            if (item.optString("label").equals(label, true) && item.optBoolean(capability)) count++
        }
        return count == 1
    }

    private fun userRequestedWords(value: String, goal: String): Boolean =
        value.lowercase().split(Regex("\\W+")).filter { it.length >= 3 }
            .all { goal.contains(it, ignoreCase = true) }

    private fun searchWords(goal: String, appName: String?): String? {
        val raw = (if (appName == "Gallery")
            Regex("""(?i)\b(?:image|photo|picture)\s+(?:named|called)\s+(.+?)[.!?]?$""")
                .find(goal)?.groupValues?.get(1)?.trim() else null)
            ?: Regex("""(?i)\b(?:search|find)(?:\s+for)?\s+(.+?)(?=\s+(?:and|then)\s+(?:play|send|open)\b|$)""")
            .find(goal)?.groupValues?.get(1)?.trim()
            ?: (if (appName.equals("YouTube", true)) YouTubeSearchTool.query(goal) else null)
            ?: return null
        val withoutApp = if (appName == null) raw else raw.replace(
            Regex("""(?i)\s+(?:on|in)\s+${Regex.escape(appName)}[.!]?$"""), "")
        return withoutApp.trim().trimEnd('.', '!', '?').takeIf { it.length in 2..100 }
    }

    private fun isVideoResult(item: JSONObject?, query: String?, height: Int): Boolean {
        if (item?.optBoolean("tap") != true || item.optBoolean("sponsored") ||
            item.optBoolean("edit")) return false
        val label = item.optString("label")
        if (label.length < 8 || Regex("(?i)\\b(search|home|shorts|subscriptions|filters)\\b")
                .matches(label)) return false
        val top = item.optInt("top", -1)
        if (top < 0 || height > 0 && top > height * 0.85) return false
        if (item.optBoolean("video")) return true
        val words = query.orEmpty().lowercase().split(Regex("[^\\p{L}\\p{N}]+"))
            .filter { it.length >= 3 }.distinct()
        return words.isNotEmpty() && words.count { label.contains(it, true) } >= minOf(2, words.size)
    }

    private fun hasScrollable(view: JSONObject): Boolean {
        val items = view.optJSONArray("elements") ?: return false
        var count = 0
        for (i in 0 until items.length()) if (items.optJSONObject(i)?.optBoolean("scroll") == true) count++
        return count == 1
    }

    private fun explicitApp(goal: String): String? {
        val named = when (ReferenceActionTool.parse(goal)) {
            is ReferenceActionTool.Command.Email -> "Gmail"
            is ReferenceActionTool.Command.Url -> "Chrome"
            else -> null
        } ?: LaunchTool.target(goal)
            ?: Regex("""(?i)^(?:please\s+)?(?:open|launch|start|go to)\s+(.+?)\s+(?:and|then)\b""")
            .find(goal)?.groupValues?.get(1)?.trim()
            ?: Regex("""(?i)\b(?:on|in|using)\s+([\p{L}\p{N} .&'-]{1,48})$""")
                .find(goal)?.groupValues?.get(1)?.trim()
            ?: when {
                Regex("""(?i)\b(?:image|photo|picture)\b""").containsMatchIn(goal) &&
                    Regex("""(?i)\b(?:open|show|find)\b""").containsMatchIn(goal) -> "Gallery"
                Regex("""(?i)^\s*(?:calculate|compute)\b""").containsMatchIn(goal) -> "Calculator"
                Regex("""(?i)^\s*(?:set|start)\s+(?:(?:a|an|the)\s+)?(?:(?:stop\s*watch)\s+)?(?:timer|alarm)\b""")
                    .containsMatchIn(goal) -> "Clock"
                Regex("""(?i)^\s*(?:start|open|show)\s+(?:(?:a|the)\s+)?stop\s*watch\b""")
                    .containsMatchIn(goal) -> "Clock"
                Regex("""(?i)^\s*(?:call|dial)\b""").containsMatchIn(goal) -> "Phone"
                Regex("""(?i)\b(?:sms|text)\b""").containsMatchIn(goal) -> "Messages"
                else -> null
            }
        return named?.replace(Regex("""(?i)\s+app$"""), "")?.trim()
    }
}
