# SafeHer — feature status (launch-readiness audit, 2026-12-05)

Two classifications are used for every feature:

- **A** = fully implemented and tested; **B** = implemented but needs external credentials or approval; **C** = simulation or demonstration only; **D** = not implemented.
- **READY** = implemented and tested within the stated scope; **NEEDS EXTERNAL VALIDATION** = needs an independent expert, authority or partner; **BLOCKED** = needs credentials, approval or infrastructure; **NOT IMPLEMENTED**.

"Tested" means the automated suites listed in `SAFEHER_PILOT_TEST_PLAN.md` (backend 108 integration tests, frontend 62 unit tests, end-to-end scenarios A–G, browser checks), all with fictional data. Nothing here has been tested with real survivors, real organisations, real telecom networks or by an independent security assessor.

## Survivor-facing features
| Feature | A–D | Status | Notes |
|---|---|---|---|
| Emergency guidance without an account (`/get-help`, `/safety`, landing danger box) | A | READY | Tap-to-call 991/907. Coverage of numbers needs official confirmation (see emergency numbers below). |
| Simple Help ("What do you need right now?") | A | READY | No login required. |
| Silent signals, Signal for Help guidance | A | READY | Shows text on the user's own screen only; sends nothing. |
| Anonymous reporting (no account) | A | READY | Code + one-time key; lookup lockout after 5 failures. |
| Confidential (linked) reporting | A | READY | Description encrypted at rest. |
| Report categories incl. digital violence, forced/child marriage | A | READY | Web only; USSD/SMS menus unchanged. |
| Encrypted report drafts + offline queue | A | READY | IndexedDB, AES-GCM, non-extractable key; explicit Submit; DB-backed duplicate prevention (24 h). |
| Report tracking / withdrawal | A | READY | |
| Support directory, Nearby Help | A (software) | NEEDS EXTERNAL VALIDATION | Software works; **all 9 listed organisations are fictional demo records**. No real, verified organisation exists yet. |
| Consent-based referrals (preview → consent → org) | A | READY (software) / NEEDS EXTERNAL VALIDATION (partners) | Preview shows every shared field (audit F2). Real delivery needs partner organisations. |
| Trusted contacts | A | READY | Verification codes are only delivered by the simulated SMS adapter today. |
| SOS (hold / triple tap / countdown / cancel / mark safe) | A (software) | BLOCKED for real delivery | Statuses are honest; alerts to contacts are **simulated** until an SMS/push provider is live. |
| SafeWord (voice phrase, foreground only) | A | READY within browser limits | Microphone only after the user presses Start; voice matches always get ≥ 5 s cancel countdown (launch audit); one-word phrases must match whole words. |
| Location sharing (opt-in, expiring link) | A | READY | Location only when the user ticks the option; link expires ≤ 12 h. |
| Verified responder network | A (software), C (dispatch) | NEEDS EXTERNAL VALIDATION | All responders are fictional; real vetting, training and supervision by partners required. |
| Safety plan (encrypted) | A | READY | |
| GBV awareness (`/learn`), SafeHer Kids (`/kids`) | A (software) | NEEDS EXTERNAL VALIDATION | Content is a draft: GBV, child-protection, legal and native-language review required. Non-English lesson text not yet written. |
| AI assistant | A (curated) / B (Claude) | READY (curated) / BLOCKED (Claude) | Curated answers by default; Claude path needs `ANTHROPIC_API_KEY` and a data-processing review; untested live. |
| Quick exit | A | READY | Honest note: does not erase history or protect against monitoring apps. |
| Account deletion | A | READY (Option B) / NEEDS EXTERNAL VALIDATION | Reports are kept and disclosed as such before confirmation; policy needs Ethiopian data-protection/legal review. |
| Four languages | A (structure) | NEEDS EXTERNAL VALIDATION | am/om/ti are drafts awaiting native-speaker review. |
| Offline (PWA) | A | READY | Shell, safety pages and prefetched pages work offline after one online visit. Alerts, referrals, report submission need a connection. |

## Channels and integrations
| Integration | A–D | Status | What "live" needs |
|---|---|---|---|
| Africa's Talking SMS | B | BLOCKED | Funded account, approved sender ID in Ethiopia, delivery-report callback; adapter written but never tested live. |
| SMS inbound keywords | C | BLOCKED | Shortcode/long code from a licensed aggregator. |
| USSD | C | BLOCKED | Shortcode via aggregator with Ethio telecom / Safaricom Ethiopia. Landing page now shows codes only in demo mode, labelled "simulator only". |
| IVR (voice menu) | C | BLOCKED | Voice provider + recorded local-language prompts. |
| Voice calls to contacts | C | BLOCKED | Voice provider adapter. |
| Push notifications (FCM) | B | BLOCKED | Firebase project + service account; APNs for iOS; untested. |
| Responder dispatch | C | NEEDS EXTERNAL VALIDATION | Partner organisations and an operating protocol. |
| Live location (browser GPS) | A | READY | Works in supporting browsers with permission; telecom network location **D / not implemented**. |
| Maps | A | READY | OpenStreetMap links; no third-party tiles loaded. |
| Claude AI | B | BLOCKED | API key + processing review. |
| Password reset | D | NOT IMPLEMENTED | Deferred until an email/SMS provider exists (owner decision P4). |
| Email / phone verification at registration | D | NOT IMPLEMENTED | Deferred (P3); registration currently reveals whether an email/phone is registered. |
| Telebirr / Mini App | D | NOT IMPLEMENTED | Requires official developer tools and approval. |
| Native Android/iOS | D (reference code only) | NOT IMPLEMENTED | Kotlin/Swift reference sources, never compiled. |

## Emergency numbers (shown in the app)
| Number | Shown as | Evidence | Coverage | Status |
|---|---|---|---|---|
| 991 | Police | UK FCDO, Australian Smartraveller, Czech MFA, ITU note | Listed as national | NEEDS EXTERNAL VALIDATION (confirm with Ethiopian Federal Police) |
| 907 | Ambulance | UK FCDO: "Ambulance (Addis Ababa): 907"; Czech MFA: Red Cross ambulance | **Confirmed for Addis Ababa only** | NEEDS EXTERNAL VALIDATION per region (Ethiopian Red Cross / regional health bureaus) |
| 939 | Fire | Czech MFA, ITU note | Not stated | NEEDS EXTERNAL VALIDATION |

The interface now states this coverage next to every set of call buttons (landing, `/get-help`, `/safety`, SOS page, offline dialog), in four languages.
