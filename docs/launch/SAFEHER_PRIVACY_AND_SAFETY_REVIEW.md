# SafeHer — privacy and survivor-safety review (launch-readiness audit, 2026-12-05)

Detailed data handling is in [`docs/security/PRIVACY_MODEL.md`](../security/PRIVACY_MODEL.md); threats in
[`docs/security/THREAT_MODEL.md`](../security/THREAT_MODEL.md). This review walks the survivor journey and checks
each promise the interface makes against what the code actually does. No retention policy was changed.

## The ten required checks
| # | Requirement | Result | Evidence |
|---|---|---|---|
| 1 | Never forced to register for emergency guidance | **Met** | `/get-help`, `/safety`, landing danger box, silent signals are public; tests assert no network calls and no login redirect. SOS alerts to contacts need an account (they need saved contacts) — stated on `/get-help`. |
| 2 | Referral information shared only with explicit consent | **Met** | Consent checkbox + server-side `consent: true`; consent recorded; withdrawal revokes organisation access (e2e C). |
| 3 | Users understand exactly what is shared | **Met (after F2)** | Preview lists every field the organisation receives, including an attached report's full description, region and incident period; test asserts preview = what the organisation sees. |
| 4 | SOS/SafeWord never falsely promise dispatch | **Met** | "SafeHer does not contact police automatically"; contact alerts say only "has asked for help"; "Delivered" only after a delivery receipt; simulation labelled; demo responders labelled fictional. |
| 5 | SafeWord never activates without intended action | **Met** | Listening starts only on the user's button press; visible indicator; saved phrase required; one-word phrases match whole words only. |
| 6 | Microphone access explained and user-controlled | **Met** | Settings explain foreground-only listening, no recording stored; browser permission prompt; no automatic microphone start (browser check). |
| 7 | Cancellation works before an alert is sent | **Met (after L2)** | "Don't send" countdown; voice triggers always ≥ 5 s even if the setting is 0; cancel and "I'm safe" after sending notify contacts. |
| 8 | No sensitive data in notifications, storage or logs | **Met within scope** | SMS texts contain no violence details or report content; drafts encrypted in IndexedDB (key not stored in clear, F3); nothing sensitive in localStorage; logs redact location tokens and DB arguments (F4/F7). Push notification text is not yet implemented live. |
| 9 | Quick exit makes no false promises | **Met** | "Quick exit takes you to a neutral website. It does not delete your browser history or protect against monitoring apps." Browser history still shows SafeHer pages (documented). |
| 10 | Retention and deletion disclosures match the backend | **Met (Option B)** | Account deletion explains that submitted reports are kept up to 2 years with their content and audited admin access; acknowledgement required; tests pin the behaviour. |

## Journey review — remaining risks
| Area | Risk | Mitigation today | Needed |
|---|---|---|---|
| Shared devices | Browser history and the PWA icon reveal SafeHer; an unattended session lasts up to 8 h; an encrypted draft can be opened by anyone who can use the same browser and open SafeHer. | Quick exit; draft privacy note; drafts expire after 7 days; drafts removed on account deletion. | Idle session timeout; user testing of discreet-use guidance with survivors. |
| Trusted contacts | Contacts' phone numbers are stored (encrypted); verification codes go through the simulated SMS adapter. | Encrypted, user-managed, max 5. | Live SMS provider before contacts can be verified for real. |
| Location | Shared only when the user ticks it for that alert; expiring link (≤ 12 h); link token redacted from logs. | — | Proxy access logs must also exclude `/track/<token>` (deployment checklist). |
| Reports | Description encrypted; category, region, incident period, timestamps are **not** encrypted; kept up to 2 years, also after account deletion (Option B). | Reason-gated, audited admin access; region removed from admin list (F5). | Ethiopian data-protection/legal review of retention and Option B. |
| Anonymous reports | One-time access key shown once; replay protected; lookup lockout. | Duplicate-prevention receipts encrypted, 24 h. | Users must be told to store code/key safely (done in UI). |
| Referrals | Real organisations not yet onboarded; all listings are demo. | Demo labels; no tap-to-call on demo listings. | Partner agreements, verification, data-sharing agreements. |
| Children (`/kids`) | Content not yet reviewed by child-protection professionals. | No personal data asked; no free text stored; progress (age band + finished games) on device only; no leaderboards; trusted-adult guidance. | Child-protection specialist review before any promotion to children or schools. |
| Awareness (`/learn`) | Draft content, English only for lessons; legal statement on child marriage needs legal confirmation. | Visible "draft / review" notes; no tracking of reading. | GBV specialist + legal + native-language review. |
| Emergency numbers | Coverage outside Addis Ababa unconfirmed. | Coverage note beside every call button. | Official confirmation (see feature status). |
| Basic phones | Not available on real phones. | UI now says so; codes only in demo mode. | Telecom partnership. |

## Specialist reviews required (not claimed as done)
- Ethiopian data-protection / legal: retention, account-deletion Option B, consent texts, legal statements on `/learn`.
- GBV specialists (Ethiopian): survivor journey, safety-plan text, awareness content, referral process.
- Child-protection professionals: all `/kids` games and the parent/teacher corner.
- Native speakers (Amharic, Afaan Oromoo, Tigrinya): all interface text, safety-critical messages first (SOS, emergency numbers, Quick exit, consent, deletion).
- Accessibility: screen-reader testing on Android (TalkBack) with Ethiopic scripts.
