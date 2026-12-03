# Platform limitations (what SafeHer does NOT claim)

## Hardware buttons
- No third-party Android or iOS app can intercept triple presses of the power button. SafeHer offers in-app hold or triple-tap, an Android Quick Settings tile (reference code), and an iOS App Intent for Shortcuts / the Action Button (iPhone 15 Pro and later). The phone's own Emergency SOS (5 presses on Android; side-button on iPhone) calls emergency services, not SafeHer contacts.
- Feature phones: the red/end-call key hangs up or powers off. No device-specific button trigger is implemented. USSD, SMS and IVR are the general pathways.

## Voice (SafeWord)
- Browsers: the Web Speech API works only while the page is open and visible. Listening stops when the screen locks or the tab is hidden. Chrome may process speech on vendor servers. Amharic, Afaan Oromoo and Tigrinya recognition is limited in most browsers.
- Android native: requires a foreground service with a persistent notification and the system microphone indicator. It can be killed by battery optimisation. It is never started silently.
- iOS: no background keyword listening.
- **Not invisible:** microphone indicators, notifications and network activity can reveal use.

## Location
- Feature phones are assumed to have no GPS; their alerts carry no location.
- Network, telecom and manual-area locations are flagged approximate and never shown as precise.
- Location keeps updating only while the SafeHer page stays open.

## Offline
Safety information, emergency numbers and the last saved directory work offline after one online visit (production build). Alerts, location sharing, referrals, the assistant and responder requests need a connection.

## Messaging
In demo mode every SMS, push, voice and IVR interaction is simulated. Real delivery depends on networks and can fail or be delayed. Push providers only confirm acceptance, so push is never shown as "Delivered".

## Responders
Demo responders are fictional. Real deployment needs partner-run vetting, training, supervision and a safeguarding policy. Responders support; they never investigate or confront.

## Languages
Non-English text is a draft pending native-speaker and GBV-sector review, especially legal and emergency guidance.

## Accessibility (WCAG 2.2 AA — partial)
Done: keyboard navigation, skip link, focus outlines, labelled controls, high contrast, text size up to 150%, reduced motion, read-aloud, 44 px+ targets, non-voice alternatives. Not yet done: a full manual screen-reader audit (VoiceOver/TalkBack) on devices, a formal contrast audit of every state, and captions (no video content exists).
