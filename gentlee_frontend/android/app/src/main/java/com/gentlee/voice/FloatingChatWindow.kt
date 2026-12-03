package com.gentlee.voice

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.graphics.Rect
import android.os.Build
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.WindowInsets
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.view.inputmethod.InputMethodManager

/**
 * Sizes and moves the existing Activity window. The region outside its bounds
 * is never covered by a transparent touch target.
 */
internal class FloatingChatWindow(private val activity: GentleeAssistantOverlayActivity) {
    private enum class Presentation { DOCK, COMPACT, MEDIUM, BUBBLE, HANDOFF }

    private val window get() = activity.window
    private val defaultFitInsets = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        window.attributes.fitInsetsTypes
    } else 0
    private val touchSlop = ViewConfiguration.get(activity).scaledTouchSlop
    private val dismissTarget = BubbleDismissTarget(activity)
    private val armBubbleRemoval = Runnable {
        val current = drag ?: return@Runnable
        if (presentation != Presentation.BUBBLE || current.moved) return@Runnable
        val bounds = current.bounds
        current.armed = dismissTarget.show(bounds.left, bounds.top, bounds.width, bounds.height)
    }
    private var presentation = Presentation.DOCK
    private var dockHeight = 230
    private var animator: ValueAnimator? = null
    private var renderedHeight = 0
    private var keyboardInset = 0
    private var navigationInset = -1
    private var bubbleX: Int? = null
    private var bubbleY: Int? = null
    private var drag: Drag? = null

    private data class Drag(
        val rawX: Float,
        val rawY: Float,
        val height: Int,
        val bubbleX: Int,
        val bubbleY: Int,
        val bounds: Bounds,
        val startedWithKeyboard: Boolean,
        var moved: Boolean = false,
        var armed: Boolean = false,
        var upwardTravel: Float = 0f,
        var keyboardDismissRequested: Boolean = false,
    )

    private data class Bounds(val left: Int, val top: Int, val width: Int, val height: Int, val bottom: Int)

    @Suppress("DEPRECATION")
    private fun bounds(): Bounds {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val metrics = activity.windowManager.currentWindowMetrics
            val insets = metrics.windowInsets.getInsetsIgnoringVisibility(
                WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout(),
            )
            return Bounds(
                metrics.bounds.left + insets.left,
                metrics.bounds.top + insets.top,
                (metrics.bounds.width() - insets.left - insets.right).coerceAtLeast(1),
                (metrics.bounds.height() - insets.top - insets.bottom).coerceAtLeast(1),
                insets.bottom,
            )
        }
        val metrics = DisplayMetrics()
        activity.windowManager.defaultDisplay.getRealMetrics(metrics)
        val insets = window.decorView.rootWindowInsets
        return Bounds(
            insets?.stableInsetLeft ?: 0,
            insets?.stableInsetTop ?: 0,
            (metrics.widthPixels - (insets?.stableInsetLeft ?: 0) - (insets?.stableInsetRight ?: 0))
                .coerceAtLeast(1),
            (metrics.heightPixels - (insets?.stableInsetTop ?: 0) - (insets?.stableInsetBottom ?: 0))
                .coerceAtLeast(1),
            insets?.stableInsetBottom ?: 0,
        )
    }

    private fun dp(size: Int) = (size * activity.resources.displayMetrics.density).toInt()
    private fun compact(height: Int) = minOf(dp(334), (height * 0.68f).toInt()).coerceAtLeast(1)
    private fun medium(height: Int) = (height * 0.73f).toInt().coerceAtLeast(compact(height))

    fun showDock(height: Int) {
        dockHeight = height
        changePresentation(Presentation.DOCK)
    }

    fun showChat(value: String): Boolean {
        val next = when (value) {
            "compact" -> Presentation.COMPACT
            "medium" -> Presentation.MEDIUM
            "bubble" -> Presentation.BUBBLE
            else -> return false
        }
        if (presentation != next) changePresentation(next)
        return true
    }

    private fun changePresentation(next: Presentation) {
        resetGesture()
        animator?.cancel()
        presentation = next
        refresh()
    }

    fun refresh() {
        val bounds = bounds()
        val height = bounds.height
        when (presentation) {
            Presentation.DOCK -> layoutSheet(dp(dockHeight))
            Presentation.COMPACT -> layoutSheet(compact(height))
            Presentation.MEDIUM -> layoutSheet(medium(height))
            Presentation.HANDOFF -> layoutSheet(height)
            Presentation.BUBBLE -> layoutBubble(bounds)
        }
    }

    @Suppress("DEPRECATION")
    fun onInsetsChanged() {
        val insets = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // Window metrics use the full task bounds even when this window sits above the IME.
            val metrics = activity.windowManager.currentWindowMetrics
            val ime = metrics.windowInsets.getInsets(WindowInsets.Type.ime()).bottom
            ime
        } else {
            val frame = Rect()
            window.decorView.getWindowVisibleDisplayFrame(frame)
            val metrics = DisplayMetrics()
            activity.windowManager.defaultDisplay.getRealMetrics(metrics)
            val bottom = (metrics.heightPixels - frame.bottom).coerceAtLeast(0)
            if (bottom > dp(80)) bottom else 0
        }
        val bottom = bounds().bottom
        if (insets == keyboardInset && bottom == navigationInset) return
        keyboardInset = insets
        navigationInset = bottom
        if (presentation == Presentation.BUBBLE) {
            if (drag == null) refresh()
        } else if (canDictate() || presentation == Presentation.HANDOFF) {
            val current = drag
            if (current?.moved == true) layoutSheet(dragHeight(current, current.upwardTravel), current.bounds)
            else if (animator?.isRunning != true) refresh()
        }
    }

    private fun layoutSheet(height: Int, bounds: Bounds = bounds()) {
        val isChat = canDictate() || presentation == Presentation.HANDOFF
        val bottomOffset = if (isChat) keyboardInset else 0
        // Extend the colored surface into the navigation region. The React
        // sheet pads its controls inside that region using the safe area.
        val paintedInset = if (isChat && keyboardInset == 0) bounds.bottom else 0
        renderedHeight = if (isChat && keyboardInset > 0)
            height.coerceAtMost((bounds.height + bounds.bottom - keyboardInset).coerceAtLeast(1))
        else height
        val params = window.attributes
        params.gravity = Gravity.BOTTOM
        params.width = WindowManager.LayoutParams.MATCH_PARENT
        params.height = renderedHeight + paintedInset
        params.x = 0
        params.y = bottomOffset
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            params.fitInsetsTypes = if (isChat) 0 else defaultFitInsets
        }
        params.flags = (params.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()
            and WindowManager.LayoutParams.FLAG_ALT_FOCUSABLE_IM.inv()) or
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
            WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
        params.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        window.attributes = params
    }

    private fun layoutBubble(bounds: Bounds) {
        val bubbleWidth = minOf(dp(62), bounds.width)
        val bubbleHeight = minOf(dp(62), bounds.height)
        val maxX = bounds.width - bubbleWidth
        val maxY = bounds.height - bubbleHeight
        val x = (bubbleX ?: (maxX - dp(8))).coerceIn(0, maxX)
        val y = (bubbleY ?: (maxY - dp(62))).coerceIn(0, maxY)
        bubbleX = x
        bubbleY = y
        val params = window.attributes
        params.gravity = Gravity.TOP or Gravity.LEFT
        params.x = bounds.left + x
        params.y = bounds.top + y
        params.width = bubbleWidth
        params.height = bubbleHeight
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) params.fitInsetsTypes = defaultFitInsets
        params.flags = (params.flags and WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH.inv()) or
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        window.attributes = params
    }

    fun onOutsideTouch() {
        when (presentation) {
            Presentation.COMPACT, Presentation.MEDIUM ->
                VoiceAssistantModule.emitOverlayEvent("GentleeFloatingChatOutside")
            Presentation.DOCK -> activity.finish()
            else -> Unit
        }
    }

    fun onReopen() {
        if (presentation == Presentation.BUBBLE) {
            VoiceAssistantModule.emitOverlayEvent("GentleeFloatingChatRestore")
        }
    }

    fun canDictate(): Boolean =
        presentation == Presentation.DOCK || presentation == Presentation.COMPACT || presentation == Presentation.MEDIUM

    private fun resetGesture() {
        drag = null
        window.decorView.removeCallbacks(armBubbleRemoval)
        dismissTarget.hide()
    }

    fun onPause() {
        resetGesture()
        if (presentation == Presentation.HANDOFF && animator?.isRunning == true) {
            changePresentation(Presentation.MEDIUM)
        }
    }

    // Raw screen coordinates are stable while the Activity window moves underneath a finger.
    fun handleTouch(event: MotionEvent, dispatch: (MotionEvent) -> Boolean): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                resetGesture()
                val inSheetHandle = canDictate() && event.y in 0f..dp(32).toFloat()
                if (presentation == Presentation.BUBBLE || inSheetHandle) {
                    animator?.cancel()
                    val bounds = bounds()
                    val imeVisible = keyboardInset > 0 && inSheetHandle
                    val startHeight = when {
                        !imeVisible -> renderedHeight
                        presentation == Presentation.MEDIUM -> medium(bounds.height)
                        else -> compact(bounds.height)
                    }
                    drag = Drag(
                        event.rawX, event.rawY, startHeight, bubbleX ?: 0, bubbleY ?: 0, bounds, imeVisible,
                    )
                    if (presentation == Presentation.BUBBLE) {
                        window.decorView.postDelayed(armBubbleRemoval, ViewConfiguration.getLongPressTimeout().toLong())
                    }
                }
            }
            MotionEvent.ACTION_MOVE -> {
                val current = drag ?: return dispatch(event)
                val dx = (event.rawX - current.rawX).toInt()
                val dy = (event.rawY - current.rawY).toInt()
                val isBubble = presentation == Presentation.BUBBLE
                val distance = if (isBubble) maxOf(kotlin.math.abs(dx), kotlin.math.abs(dy)) else kotlin.math.abs(dy)
                if (!current.moved && distance > touchSlop) {
                    current.moved = true
                    window.decorView.removeCallbacks(armBubbleRemoval)
                    val cancel = MotionEvent.obtain(event)
                    cancel.action = MotionEvent.ACTION_CANCEL
                    dispatch(cancel)
                    cancel.recycle()
                }
                if (!current.moved) return dispatch(event)
                if (isBubble) {
                    bubbleX = current.bubbleX + dx
                    bubbleY = current.bubbleY + dy
                    layoutBubble(current.bounds)
                    if (current.armed) dismissTarget.move(event.rawX, event.rawY)
                } else {
                    current.upwardTravel = current.rawY - event.rawY
                    if (current.startedWithKeyboard && !current.keyboardDismissRequested && dy < -touchSlop) {
                        current.keyboardDismissRequested = true
                        activity.getSystemService(InputMethodManager::class.java)
                            ?.hideSoftInputFromWindow(window.decorView.windowToken, 0)
                    }
                    layoutSheet(dragHeight(current, current.upwardTravel), current.bounds)
                }
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                val current = drag
                val cancelled = event.actionMasked == MotionEvent.ACTION_CANCEL
                val dropOnTarget = !cancelled && current?.moved == true && current.armed &&
                    dismissTarget.contains(event.rawX, event.rawY)
                resetGesture()
                if (dropOnTarget) {
                    GentleeAssistantOverlayActivity.finishCurrentOverlay()
                    return true
                }
                if (current?.moved == true) {
                    if (presentation != Presentation.BUBBLE) {
                        settle(current, event, cancelled || (keyboardInset > 0 && !current.keyboardDismissRequested))
                    }
                    return true
                }
                if (current?.armed == true) {
                    val cancel = MotionEvent.obtain(event)
                    cancel.action = MotionEvent.ACTION_CANCEL
                    dispatch(cancel)
                    cancel.recycle()
                    return true
                }
            }
        }
        return dispatch(event)
    }

    private fun dragHeight(drag: Drag, upwardTravel: Float): Int {
        val full = drag.bounds.height
        // A handle lifted by the IME starts closer to the status bar. Use
        // the available touch travel so hiding the IME cannot require a new drag.
        val scale = if (drag.startedWithKeyboard && upwardTravel > 0) {
            val availableTravel = (drag.rawY - drag.bounds.top - dp(12)).coerceAtLeast(dp(62).toFloat())
            ((full - drag.height) / availableTravel).coerceAtLeast(1f)
        } else 1f
        return (drag.height + upwardTravel * scale).toInt().coerceIn(compact(full), full)
    }

    private fun settle(drag: Drag, event: MotionEvent, cancelled: Boolean) {
        val full = drag.bounds.height
        val compact = compact(full)
        val medium = medium(full)
        val upwardTravel = drag.rawY - event.rawY
        val releaseHeight = dragHeight(drag, upwardTravel)
        val deliberateExpansion = releaseHeight >= full * 0.84f && upwardTravel >= dp(62)
        if (!cancelled && deliberateExpansion) {
            presentation = Presentation.HANDOFF
            activity.cancelDictation(interrupted = true)
            animateHeight(full) {
                VoiceAssistantModule.emitOverlayEvent("GentleeFloatingChatSnap", "handoff")
            }
            return
        }
        if (!cancelled) {
            presentation = if (releaseHeight >= (compact + medium) / 2) {
                Presentation.MEDIUM
            } else {
                Presentation.COMPACT
            }
        }
        val settledMedium = presentation == Presentation.MEDIUM
        VoiceAssistantModule.emitOverlayEvent(
            "GentleeFloatingChatSnap",
            if (settledMedium) "medium" else "compact",
        )
        animateHeight(if (settledMedium) medium else compact)
    }

    private fun animateHeight(target: Int, onSettled: (() -> Unit)? = null) {
        animator?.cancel()
        animator = ValueAnimator.ofInt(renderedHeight, target).apply {
            duration = 200
            interpolator = DecelerateInterpolator()
            addUpdateListener { layoutSheet(it.animatedValue as Int) }
            if (onSettled != null) {
                addListener(object : AnimatorListenerAdapter() {
                    private var cancelled = false
                    override fun onAnimationCancel(animation: Animator) { cancelled = true }
                    override fun onAnimationEnd(animation: Animator) {
                        if (!cancelled) onSettled()
                    }
                })
            }
            start()
        }
    }

    fun destroy() {
        resetGesture()
        animator?.cancel()
    }
}
