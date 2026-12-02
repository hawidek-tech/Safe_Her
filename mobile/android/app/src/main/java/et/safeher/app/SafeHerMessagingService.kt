package et.safeher.app

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * Firebase Cloud Messaging receiver for EMERGENCY CONTACTS who install the app.
 *
 * - The server sends a generic notification ("SafeHer — open the app"); no names, locations or
 *   GBV wording appear on the lock screen.
 * - onNewToken registers the device token with the backend so the contact's PUSH channel works
 *   (backend field EmergencyContact.pushToken; registration endpoint to be added with contact accounts).
 * - FCM only confirms acceptance, never handset delivery, so the backend never marks push "DELIVERED".
 *
 * Reference source — NOT compiled in this repository (needs google-services.json).
 */
class SafeHerMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        ApiClient.registerPushToken(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // Data-only messages could carry an event id; we fetch details over HTTPS after the user opens the app.
        NotificationHelper.showGeneric(applicationContext)
    }
}
