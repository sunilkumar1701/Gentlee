package com.gentlee.voice

import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.MotionEvent
import android.view.ViewTreeObserver
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/** Private transparent Activity opened by the Quick Settings tile. */
class GentleeAssistantOverlayActivity : ReactActivity() {
    companion object {
        const val ACTION_RESTORE_FLOATING_CHAT = "com.gentlee.action.RESTORE_FLOATING_CHAT"
        @Volatile var currentOverlayActivity: GentleeAssistantOverlayActivity? = null

        fun finishCurrentOverlay() {
            currentOverlayActivity?.let { activity ->
                activity.runOnUiThread {
                    if (!activity.isFinishing && !activity.isDestroyed) {
                        activity.finish()
                        @Suppress("DEPRECATION")
                        activity.overridePendingTransition(0, android.R.anim.fade_out)
                    }
                }
            }
        }
    }

    private val overlayWindow by lazy { FloatingChatWindow(this) }
    private val dictation by lazy { OverlayDictation(this) }
    private var acceptedTile = false
    private var resumed = false
    private val legacyInsetsListener = ViewTreeObserver.OnGlobalLayoutListener {
        overlayWindow.onInsetsChanged()
    }

    override fun getMainComponentName(): String = "GentleeAssistantOverlay"

    override fun createReactActivityDelegate(): ReactActivityDelegate =
        object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
            override fun getLaunchOptions(): Bundle? =
                Bundle().apply { putBoolean("startInChat", intent?.action == ACTION_RESTORE_FLOATING_CHAT) }
            override fun getMainComponentName(): String? =
                if (acceptedTile) super.getMainComponentName() else null
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        acceptedTile = savedInstanceState == null &&
            intent?.action in listOf(GentleeTileService.ACTION_OPEN_FLOATING_ASSISTANT, ACTION_RESTORE_FLOATING_CHAT)
        super.onCreate(savedInstanceState)
        if (!acceptedTile) {
            finish()
            return
        }
        setIntent(Intent())
        currentOverlayActivity = this
        window.setBackgroundDrawableResource(android.R.color.transparent)
        val decor = window.decorView
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            decor.setOnApplyWindowInsetsListener { view, insets ->
                view.post { if (!isDestroyed) overlayWindow.onInsetsChanged() }
                view.onApplyWindowInsets(insets)
            }
        } else {
            decor.viewTreeObserver.addOnGlobalLayoutListener(legacyInsetsListener)
        }
        if (acceptedTile) overlayWindow.refresh()
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (acceptedTile) overlayWindow.refresh()
    }

    override fun onResume() {
        super.onResume()
        if (!acceptedTile) return
        AgentOverlayWindow.dismiss()
        resumed = true
        currentOverlayActivity = this
        overlayWindow.refresh()
    }

    override fun onPause() {
        resumed = false
        if (acceptedTile) {
            cancelDictation(interrupted = true)
            overlayWindow.onPause()
        }
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus && acceptedTile) cancelDictation(interrupted = true)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        if (acceptedTile && intent?.action in listOf(GentleeTileService.ACTION_OPEN_FLOATING_ASSISTANT, ACTION_RESTORE_FLOATING_CHAT)) {
            overlayWindow.onReopen()
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (acceptedTile) window.decorView.post { overlayWindow.refresh() }
    }

    fun updateWindowHeight(heightDp: Int) = overlayWindow.showDock(heightDp)

    fun setChatPresentation(presentation: String): Boolean {
        if (presentation == "bubble") cancelDictation(interrupted = true)
        return overlayWindow.showChat(presentation)
    }

    fun startDictation(id: Int) {
        check(resumed && !isFinishing && overlayWindow.canDictate()) {
            "Bring the floating chat forward to use dictation."
        }
        dictation.start(id)
    }

    fun confirmDictation(id: Int) = dictation.confirm(id)

    fun cancelDictation(id: Int? = null, interrupted: Boolean = false) =
        dictation.cancel(id, interrupted)

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (!acceptedTile) return super.dispatchTouchEvent(event)
        if (event.actionMasked == MotionEvent.ACTION_OUTSIDE) {
            overlayWindow.onOutsideTouch()
            return true
        }
        return overlayWindow.handleTouch(event) { super.dispatchTouchEvent(it) }
    }

    override fun onDestroy() {
        if (acceptedTile) {
            cancelDictation()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                window.decorView.setOnApplyWindowInsetsListener(null)
            } else {
                window.decorView.viewTreeObserver.removeOnGlobalLayoutListener(legacyInsetsListener)
            }
            overlayWindow.destroy()
        }
        if (currentOverlayActivity == this) currentOverlayActivity = null
        super.onDestroy()
    }
}
