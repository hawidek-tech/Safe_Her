package et.safeher.app

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * Quick Settings tile ("SafeHer SOS") — an officially supported, user-added shortcut that is
 * reachable from the lock screen pull-down. Tapping it opens SafeHer's SOS page, where the
 * normal hold / triple-tap confirmation still applies (no silent alerts from a pocket tap).
 *
 * This replaces the impossible "triple power-button press" for third-party apps: Android does
 * not let ordinary apps intercept power-button presses.
 *
 * Reference source — NOT compiled in this repository (requires an Android Studio project).
 */
class SosTileService : TileService() {

    override fun onStartListening() {
        qsTile?.apply {
            state = Tile.STATE_INACTIVE
            label = getString(R.string.tile_label) // "SafeHer SOS"
            updateTile()
        }
    }

    override fun onClick() {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.APP_URL + "/dashboard/emergency"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (Build.VERSION.SDK_INT >= 34) {
            // Android 14+: must launch via PendingIntent from a tile.
            val pi = PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE)
            startActivityAndCollapse(pi)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(intent)
        }
    }
}
