# SafeHer mobile integrations (reference source)

The demonstrable release of SafeHer is the **responsive web app** (installable as a PWA, works on
any smartphone browser) plus the **SMS/USSD gateway** for basic phones. Native code is only needed
for capabilities a website cannot use. The files here are **reference implementations that have
not been compiled or device-tested in this repository** — there is no Android Studio or Xcode
project yet. Treat them as a starting point for a thin native wrapper.

| Capability | Web app (works now) | Android (Kotlin, reference) | iOS (Swift, reference) |
|---|---|---|---|
| SOS button (hold / triple-tap) | ✅ | via wrapper | via wrapper |
| Hardware shortcut | ❌ not possible | Quick Settings tile → SOS page (`SosTileService.kt`) | App Intent for Shortcuts / Action Button (`SOSIntent.swift`) |
| "Triple power-button press" | ❌ | ❌ not available to third-party apps | ❌ not available to third-party apps |
| OS emergency SOS (calls emergency services) | — | Settings → Safety & emergency → Emergency SOS | Settings → Emergency SOS |
| Voice phrase | ✅ foreground tab only (Web Speech API, browser support varies) | Foreground service type `microphone` with persistent notification (`VoiceTriggerService.kt`) | Foreground only |
| Background "always listening" | ❌ | ❌ not promised — OS restricts it and kills services | ❌ |
| Push to contacts | — | FCM (`SafeHerMessagingService.kt`) | APNs (adapter to add server-side) |
| Location | ✅ Geolocation API with permission | fused location (future) | Core Location (future) |

## What is required to build
- Android: Android Studio project, `minSdk 26`, Firebase project + `google-services.json`,
  `BuildConfig.APP_URL`, an `ApiClient` storing the session token in EncryptedSharedPreferences,
  and Play Store review of the foreground-service-type declaration.
- iOS: Xcode project (iOS 16+), App Intents capability, APNs key (.p8) for push.

## Honesty rules carried into native code
- No silent recording; the microphone indicator and a notification are always visible.
- Lock-screen notifications use neutral text ("SafeHer") — no names, locations or GBV wording.
- Push "delivered" is never claimed: FCM/APNs only confirm acceptance.

## Helpers a real build must provide
The reference files call app-level pieces that are intentionally not included (they depend on the
chosen wrapper architecture): `ApiClient` (HTTPS client + push-token registration), `SosDispatcher`
(POST `/api/emergencies` with the stored session), `NotificationHelper` (neutral notification),
`BuildConfig.APP_URL`, and drawable/string resources. Audit fixes applied: the voice service no longer
shadows Kotlin's `check()` and restarts recognition with a capped backoff instead of a tight loop.

## iOS note
`OpenSOSIntent` opens the SOS **web** page (in Safari or the installed PWA). A native wrapper would
instead route the URL to its own web view. iOS does not allow background keyword listening, so
SafeWord works only while SafeHer is open in the foreground.
