package com.gentlee.voice

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.content.Context
import android.app.Activity
import android.graphics.PixelFormat
import android.os.Build
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowManager

/** A temporary, non-interactive panel attached to the existing bubble Activity. */
internal class BubbleDismissTarget(private val context: Context) {
    private val wm get() = context.getSystemService(WindowManager::class.java)
    private val density get() = context.resources.displayMetrics.density
    private val location = IntArray(2)
    private var target: TargetView? = null
    private var hovering = false

    fun show(left: Int, top: Int, width: Int, height: Int): Boolean {
        hide()
        val size = minOf((96 * density).toInt(), width, height)
        val view = TargetView().apply { importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }
        val params = WindowManager.LayoutParams(
            size, size, if (context is Activity) WindowManager.LayoutParams.TYPE_APPLICATION_PANEL
                else WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
            PixelFormat.TRANSLUCENT,
        ).apply {
            title = "Gentlee bubble removal"
            gravity = Gravity.TOP or Gravity.LEFT
            if (context is Activity) token = context.window.decorView.windowToken
            x = left + (width - size) / 2
            y = top + (height - size - (26 * density).toInt()).coerceAtLeast(0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) fitInsetsTypes = 0
        }
        return try {
            wm.addView(view, params)
            target = view
            true
        } catch (_: WindowManager.BadTokenException) {
            false
        }
    }

    fun contains(rawX: Float, rawY: Float): Boolean {
        val view = target?.takeIf { it.isAttachedToWindow && it.width > 0 } ?: return false
        view.getLocationOnScreen(location)
        val radius = view.width / 2f
        val dx = rawX - (location[0] + radius)
        val dy = rawY - (location[1] + radius)
        return dx * dx + dy * dy <= radius * radius
    }

    fun move(rawX: Float, rawY: Float) {
        val nowHovering = contains(rawX, rawY)
        if (nowHovering == hovering) return
        hovering = nowHovering
        if (nowHovering) target?.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
        target?.invalidate()
    }

    fun hide() {
        target?.let { wm.removeViewImmediate(it) }
        target = null
        hovering = false
    }

    private inner class TargetView : View(context) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeCap = Paint.Cap.ROUND }
        private val idleBlue = Color.rgb(225, 238, 253)
        private val hoverBlue = Color.rgb(109, 165, 227)
        private val ink = Color.rgb(22, 24, 29)

        override fun onDraw(canvas: Canvas) {
            val center = width / 2f
            paint.color = if (hovering) hoverBlue else idleBlue
            canvas.drawCircle(center, center, center * if (hovering) 1f else 0.91f, paint)
            paint.color = ink
            paint.strokeWidth = density * 2.6f
            val arm = center * 0.21f
            canvas.drawLine(center - arm, center - arm, center + arm, center + arm, paint)
            canvas.drawLine(center + arm, center - arm, center - arm, center + arm, paint)
        }
    }
}
