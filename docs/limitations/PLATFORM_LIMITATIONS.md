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

- Lazy-loaded pages are prefetched on idle after the first visit (skipped when the browser's Data Saver is on). Until that has happened once online, those pages cannot open offline; the app then shows offline-safe links instead of a blank page.
- Offline report drafts are sent only while SafeHer is open (no background sync); a submission is not "Submitted" until the server confirms it.

## Duplicate-submission receipts
Receipts are stored in the database (table `SubmissionReceipt`) and survive restarts and multiple instances. They are kept for **24 hours**: a retry of the same submission more than 24 h later (e.g. a device that stayed offline after a lost response) is treated as new and could create a second report.

## Account deletion (policy decision 2026-12-05 — to be reviewed by an Ethiopian data-protection/legal specialist)
Deleting an account removes sign-in, trusted contacts, alerts and their location data, recordings, safety plan, referrals and consent history. **Submitted reports are not deleted**: they are unlinked from the account and kept with their content (description, region, incident period) for the retention period, and authorised administrators can still open them through the reason-gated, audited view. Audit history is kept (actor removed). Survivors are told this before confirming and are pointed to delete reports first in My reports.

## Messaging
In demo mode every SMS, push, voice and IVR interaction is simulated. Real delivery depends on networks and can fail or be delayed. Push providers only confirm acceptance, so push is never shown as "Delivered".

## Responders
Demo responders are fictional. Real deployment needs partner-run vetting, training, supervision and a safeguarding policy. Responders support; they never investigate or confront.

## Languages
Non-English text is a draft pending native-speaker and GBV-sector review, especially legal and emergency guidance.

## Accessibility (WCAG 2.2 AA — partial)
Done: keyboard navigation, skip link, focus outlines, labelled controls, high contrast, text size up to 150%, reduced motion, read-aloud, 44 px+ targets, non-voice alternatives. Not yet done: a full manual screen-reader audit (VoiceOver/TalkBack) on devices, a formal contrast audit of every state, and captions (no video content exists).
