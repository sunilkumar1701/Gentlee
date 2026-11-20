package com.gentlee.voice

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.util.Log
import com.gentlee.MainActivity
import com.gentlee.R

/**
 * GentleeTileService
 *
 * Implements Method 1: Android Quick Settings tile ("Gentlee Assistant").
 *
 * Tapping the tile opens the dedicated Voice Assistant overlay activity.
 * Uses the official TileService lifecycle and startActivityAndCollapse.
 */
class GentleeTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        val tile = qsTile ?: return
        tile.state = Tile.STATE_INACTIVE
        tile.label = getString(R.string.quick_settings_tile_label)
        tile.updateTile()
    }

    override fun onClick() {
        super.onClick()
        if (MainActivity.isForegroundForTile()) {
            Log.d(TAG, "Ignored tile while the main app was foreground")
            return
        }
        val now = SystemClock.elapsedRealtime()
        if (now - lastLaunch < 650) return
        lastLaunch = now
        Log.d(TAG, "Opening assistant from the Quick Settings tile")

        val launchIntent = Intent(this, GentleeAssistantOverlayActivity::class.java).apply {
            action = ACTION_OPEN_FLOATING_ASSISTANT
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
            )
        }

        // Android 14+ (API 34+) requires PendingIntent; earlier APIs take Intent directly
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val pendingIntent = PendingIntent.getActivity(
                this,
                REQUEST_CODE_TILE,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            startActivityAndCollapse(pendingIntent)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(launchIntent)
        }
    }

    companion object {
        const val ACTION_OPEN_FLOATING_ASSISTANT = "com.gentlee.action.OPEN_FLOATING_ASSISTANT"
        private const val TAG = "GentleeTileService"
        private const val REQUEST_CODE_TILE = 9011
        private var lastLaunch = -650L
    }
}

