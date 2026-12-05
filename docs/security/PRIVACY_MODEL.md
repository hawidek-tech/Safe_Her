# Privacy model

## Principles
Data minimisation · explicit, per-purpose consent · revocable sharing · least-privilege access · survivor autonomy · no automatic disclosure.

## Who can see what
| Data | Survivor | Trusted contact | Organisation | Responder | Admin |
|---|---|---|---|---|---|
| Account email / display name | ✓ | display name in alerts (optional) | display name only if consented in a referral | first name only, after accepting | email + name (user management) |
| Phone | ✓ | — | only if consented in a referral | — | masked only (call-backs: reveal is audited) |
| Trusted contacts | ✓ | — | — | — | — |
| Report text | ✓ (linked) / code+key (anonymous) | — | only if the survivor attaches it to a referral | — | only with `reports:read_sensitive` + recorded reason |
| Location / area | ✓ | expiring link, only if allowed per contact and per alert | — | only the assigned responder, only while active | never (pseudonymous event list) |
| Audio | owner only | — | — | — | — |
| Safety plan | owner only | — | — | — | — |
| Analytics | — | — | — | — | aggregates; regional counts < 5 suppressed |

## Consent records
`ConsentRecord` types: TERMS_PRIVACY, LOCATION_SHARING (per alert), AUDIO_RECORDING, VOICE_ACTIVATION, REPORT_SUBMISSION (linked reports only), REFERRAL_SHARE (per referral, listing the fields shared), RESPONDER_ASSIST (setting + per alert). Revocation writes a new row and marks earlier grants revoked.

## Revocation effects
- **Stop location / cancel / resolve:** the share token is deleted, so the public link and the responder's details access end immediately.
- **Withdraw a referral:** shared name, phone, message and attached report are removed from the organisation's view. Status updates the organisation already wrote remain. The organisation is told it may already hold what it read, and any legal retention is its own obligation.
- **Disable responder assistance:** no future offers.
- **Delete account:** cascades contacts, events, locations, audio files, consents and the safety plan. Linked reports are detached (they become anonymous statistics).

## Retention
Audio: 30 days · reports: 730 days · location links: ≤ 12 h · duplicate-submission receipts: 24 h · expired sessions purged · expired responder offers closed (hourly job). All configurable except the 24 h receipt period.

**Account deletion:** submitted reports are **not** deleted with the account. They are unlinked and kept with their content for the retention period; authorised administrators can open content only with a recorded, audited reason. Users are told this before confirming and must acknowledge it. Policy to be reviewed by an Ethiopian data-protection/legal specialist before launch.

## Anonymous channels
- Public web reports: no account and no consent row; withdrawable with code + key.
- USSD/SMS reports: category only, with a numeric reference and 6-digit PIN. **Limitation:** the PIN appears on the phone screen, and SMS replies may stay in the inbox. This is explained in the UI copy.

## Report drafts on the device
- Saved only when the user presses **Save draft** (no silent autosave). One draft per owner (public form, or one account).
- Stored in IndexedDB, encrypted with AES-256-GCM under a **non-extractable** Web Crypto key. Nothing goes to localStorage.
- Expire 7 days after the last change; purged on load. Deleted by the user at any time (with confirmation).
- A draft is never sent on its own. Pressing **Submit** is the confirmation: it creates an idempotency key reused on every retry. Offline, the status is "Waiting to sync" and it is sent when the connection returns while SafeHer is open.
- After a successful send the report text is removed from the device immediately; only the one-time reference code/key stays (encrypted) until the user presses **Done**.
- Limit: this protects against reading storage as plain text; it does **not** protect against someone who can use the same browser profile and open SafeHer. The UI says so.

## External processors
None in demo mode. Production candidates (SMS, push, AI) each need a data-processing agreement. The AI assistant must not receive report content without explicit informed consent.
