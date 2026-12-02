# Testing

## Automated
**Backend — 41 integration tests** (`backend/tests`, Vitest + Supertest against a real MySQL test DB).
`npm test` applies migrations to `TEST_DATABASE_URL` (refuses unless the DB name ends in `_test`),
empties it and seeds fictional data.

| Suite | Covers |
|---|---|
| auth | registration (hashing, encrypted phone, consent), validation errors, duplicates, uniform login errors, logout revocation, protected routes, CSRF rejection, role permissions, deactivation sign-out |
| emergency | contact CRUD + verification + ownership; SOS creation; per-attempt statuses (delivered vs simulated failure); no DELIVERED without receipt; no-contacts FAILED; location only with consent, encrypted, token hashed, revoked on cancel; cancel follow-ups only to reached contacts; public tracking link lifecycle; duplicate-alert prevention; cross-user access; audio consent, magic-byte validation, owner-only download, deletion |
| reports & referrals | consent required; reference code format; encryption; anonymous unlinking + code/key lookup; cross-user/org access denied; admin metadata-only list; reason-required + audited sensitive view; referral consent; no automatic report attachment; org isolation; transition validation; withdrawal revokes access; demo orgs never verifiable; real org appears only after verification |
| gateways & assistant | gateway key; USSD menus in 4 languages; USSD alert (no location) for registered phones; honest unregistered message; SMS HELP/SAFE; delivery webhook idempotency; simulator uses own phone; curated assistant language, crisis-first guidance, no actions/pressure; analytics suppression + pseudonyms |

**Frontend — 16 unit tests** (`frontend/src/test`): every Amharic/Oromo/Tigrinya key present and
non-empty with matching placeholders; emergency numbers in every language; SOS single tap ignored,
triple tap and hold activate, rapid-tap opt-out respected; voice-phrase matching; demo orgs never
shown as verified; Quick Exit clears session storage and replaces history.

## Manual / browser walkthrough (performed)
Headless Chrome walkthrough as all three roles at 1366 px and 390 px: landing (EN/AM), registration,
directory, offline safety page, SOS via triple-tap → countdown → live statuses → “I’m safe”, contacts,
anonymous report, referral review/consent, assistant, settings, USSD simulator, org case accept,
admin pages, and role redirection. It found and we fixed: a settings refetch loop, an effect
returning a non-function, mobile header overflow, and grid card overflow.

## Not yet tested
Real SMS/USSD/push providers, native Android/iOS code (not compiled here), screen readers on
physical devices (VoiceOver/TalkBack), and translation quality with native speakers.
