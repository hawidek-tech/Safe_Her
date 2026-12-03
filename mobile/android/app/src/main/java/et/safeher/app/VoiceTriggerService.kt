package et.safeher.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Bundle
import android.os.IBinder
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Voice-phrase trigger as a FOREGROUND service of type "microphone".
 *
 * Platform rules this respects (and why "always listening in the background" is not promised):
 *  - Android 14+ requires FOREGROUND_SERVICE_MICROPHONE + RECORD_AUDIO, and the service may only be
 *    started while the app is visible (or from an allowed exemption). It cannot be started silently
 *    at boot.
 *  - A persistent, non-dismissable notification is shown the whole time the mic is in use, and the
 *    system privacy indicator (green dot) is visible. We do not hide either.
 *  - Recognition uses SpeechRecognizer; with EXTRA_PREFER_OFFLINE the device's on-device model is used
 *    when available. Only transcripts are compared to the phrase; no audio is stored.
 *  - Battery optimisation / OEM task killers may still stop the service; the UI must say so.
 *
 * On match, it calls the SafeHer API (POST /api/emergencies { trigger: "VOICE" }) using the user's
 * session token from encrypted storage — see ApiClient (not included).
 *
 * Requires app-provided helpers not included here: SosDispatcher (POST /api/emergencies with the
 * user's session from EncryptedSharedPreferences), R.drawable.ic_shield.
 * Reference source — NOT compiled in this repository.
 */
class VoiceTriggerService : Service() {

    private var recognizer: SpeechRecognizer? = null
    private lateinit var phrase: String
    private lateinit var language: String

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        phrase = intent?.getStringExtra(EXTRA_PHRASE)?.lowercase()?.trim().orEmpty()
        language = intent?.getStringExtra(EXTRA_LANGUAGE) ?: "en-US"
        if (phrase.split(" ").size < 2) {
            stopSelf()
            return START_NOT_STICKY
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        startListening()
        return START_NOT_STICKY // do not silently restart after the OS kills us
    }

    private fun startListening() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            stopSelf()
            return
        }
        recognizer = SpeechRecognizer.createSpeechRecognizer(this).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onResults(results: Bundle) = inspectResults(results)
                override fun onPartialResults(partial: Bundle) = inspectResults(partial)
                override fun onError(error: Int) = restartWithBackoff()
                override fun onEndOfSpeech() {}
                override fun onReadyForSpeech(p: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(v: Float) {}
                override fun onBufferReceived(b: ByteArray?) {}
                override fun onEvent(t: Int, b: Bundle?) {}
            })
            startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            })
        }
    }

    private fun inspectResults(bundle: Bundle) {
        val heard = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
        if (heard.any { it.lowercase().contains(phrase) }) {
            recognizer?.destroy()
            SosDispatcher.trigger(applicationContext, trigger = "VOICE") // POSTs to the API; shows result notification
            stopSelf()
        }
    }

    private val handler = android.os.Handler(android.os.Looper.getMainLooper())
    private var failures = 0

    /** Avoids a tight restart loop (battery drain) when recognition keeps failing; gives up after 5 tries. */
    private fun restartWithBackoff() {
        recognizer?.destroy()
        failures += 1
        if (failures > 5) {
            stopSelf()
            return
        }
        handler.postDelayed({ startListening() }, 1000L * failures)
    }

    private fun buildNotification(): Notification {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Voice activation", NotificationManager.IMPORTANCE_LOW))
        // Neutral wording: a glance at the lock screen should not reveal the app's purpose.
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_shield)
            .setContentTitle("SafeHer")
            .setContentText("Listening is on. Tap to stop.")
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        recognizer?.destroy()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_PHRASE = "phrase"
        const val EXTRA_LANGUAGE = "language"
        private const val CHANNEL = "voice"
        private const val NOTIFICATION_ID = 42
    }
}
