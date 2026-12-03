package com.gentlee.voice

import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.ImageView
import com.gentlee.R

/** Persistent bubble opening the existing floating chat sheet. */
internal object AgentOverlayWindow {
    private var manager: WindowManager? = null
    private var bubble: View? = null
    private var context: Context? = null
    private var dismissTarget: BubbleDismissTarget? = null

    fun isVisible() = bubble != null
    fun launchContext(): Context? = context?.takeIf { isVisible() }

    fun show(context: Context): Boolean {
        if (isVisible()) return true
        val app = context.applicationContext
        if (Build.VERSION.SDK_INT < 26 || !Settings.canDrawOverlays(app)) return false
        return try {
            val density = app.resources.displayMetrics.density
            val size = (62 * density).toInt()
            val icon = ImageView(app).apply {
                setImageResource(R.mipmap.ic_launcher_round)
                scaleType = ImageView.ScaleType.FIT_CENTER
                contentDescription = "Restore Gentlee chat"
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(0xffeaf4ff.toInt())
                    setStroke((density * 1.5f).toInt(), 0xff6da5e3.toInt())
                }
                elevation = 8 * density
            }
            val p = WindowManager.LayoutParams(size, size,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT).apply {
                gravity = Gravity.TOP or Gravity.START
                x = (app.resources.displayMetrics.widthPixels - size - 8 * density).toInt()
                y = (app.resources.displayMetrics.heightPixels / 2f).toInt()
                title = "Gentlee floating chat"
            }
            val wm = app.getSystemService(WindowManager::class.java)
            val target = BubbleDismissTarget(app)
            dismissTarget = target
            val slop = ViewConfiguration.get(app).scaledTouchSlop
            var downX = 0f; var downY = 0f; var originX = 0; var originY = 0; var moved = false
            var armed = false
            val arm = Runnable {
                if (!moved && bubble === icon) {
                    armed = target.show(0, 0, app.resources.displayMetrics.widthPixels,
                        app.resources.displayMetrics.heightPixels)
                }
            }
            icon.setOnTouchListener { _, event ->
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        downX = event.rawX; downY = event.rawY
                        originX = p.x; originY = p.y; moved = false; armed = false
                        icon.postDelayed(arm, ViewConfiguration.getLongPressTimeout().toLong())
                        true
                    }
                    MotionEvent.ACTION_MOVE -> {
                        val dx = (event.rawX - downX).toInt()
                        val dy = (event.rawY - downY).toInt()
                        if (kotlin.math.abs(dx) > slop || kotlin.math.abs(dy) > slop) {
                            moved = true
                            icon.removeCallbacks(arm)
                        }
                        if (moved) {
                            p.x = (originX + dx).coerceIn(0, app.resources.displayMetrics.widthPixels - size)
                            p.y = (originY + dy).coerceIn(0, app.resources.displayMetrics.heightPixels - size)
                            runCatching { wm.updateViewLayout(icon, p) }
                            if (armed) target.move(event.rawX, event.rawY)
                        }
                        true
                    }
                    MotionEvent.ACTION_UP -> {
                        icon.removeCallbacks(arm)
                        val remove = armed && moved && target.contains(event.rawX, event.rawY)
                        target.hide()
                        if (remove) {
                            dismiss()
                            GentleeAssistantOverlayActivity.finishCurrentOverlay()
                        }
                        else if (!moved && !armed) {
                            val intent = Intent(app, GentleeAssistantOverlayActivity::class.java).apply {
                                action = GentleeAssistantOverlayActivity.ACTION_RESTORE_FLOATING_CHAT
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                            }
                            try {
                                app.startActivity(intent)
                                dismiss()
                            } catch (_: RuntimeException) {
                                // Keep the bubble available if Android declines the foreground transition.
                            }
                        }
                        true
                    }
                    MotionEvent.ACTION_CANCEL -> { icon.removeCallbacks(arm); target.hide(); true }
                    else -> true
                }
            }
            wm.addView(icon, p)
            manager = wm; bubble = icon; this.context = app
            true
        } catch (_: RuntimeException) {
            dismiss()
            false
        }
    }

    fun dismiss() {
        dismissTarget?.hide()
        dismissTarget = null
        bubble?.let { runCatching { manager?.removeViewImmediate(it) } }
        bubble = null; manager = null; context = null
    }
}
