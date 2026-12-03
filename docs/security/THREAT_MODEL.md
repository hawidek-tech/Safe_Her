# Threat model

## Assets
Survivor identity, location, report text, contacts, audio, safety plan, responder identities, and the integrity of the alert path.

## Adversaries and scenarios
| # | Adversary | Scenario | Mitigations | Residual risk |
|---|---|---|---|---|
| T1 | Abuser with physical access to the survivor's phone | Opens SafeHer and reads history | Quick Exit (Esc×2); sessions expire; neutral notification text; safety-plan warning; delete account | **High:** an unlocked, signed-in device exposes data. Quick Exit does not erase history. Documented in the UI. |
| T2 | Abuser monitoring with stalkerware | Sees screens and messages | Digital-safety guidance; advice to use a safer device | **High:** cannot be prevented by an app |
| T3 | Abuser knows the survivor's email | Password guessing | bcrypt, auth rate limit, uniform errors | Medium: no 2FA yet |
| T4 | Malicious or impersonating responder | Applies to reach survivors | Applicants untrusted; identity + training verification; expiry; suspension; offers reveal only rounded distance; details only to one accepted responder while active; all access audited; boundaries agreement | Medium: depends on the quality of offline vetting by partner organisations |
| T5 | Insider admin | Browses reports or locations | Metadata-only lists; reason-gated, audited content view; no location or audio access; pseudonymous events | Medium: audit is post-hoc; separation of duties needed |
| T6 | Organisation staff | Reads referrals beyond scope | Org-scoped queries; detail views audited; withdrawal removes data | Low–medium |
| T7 | External attacker | CSRF/XSS/SQLi | CSRF tokens, SameSite, CSP, Zod, Prisma | Low |
| T8 | Attacker with the database dump | Reads sensitive fields | Field encryption; key outside the DB | Medium: key in env; KMS needed |
| T9 | Spoofed telecom callbacks | Fake SOS or delivery receipts | Shared gateway key (constant-time); USSD/SMS only act for the phone's own account | Medium: add IP allow-lists and HMAC signatures from the provider |
| T10 | Denial of service on SOS | Flooding from shared NAT IPs | SOS exempt from the general limiter; per-session keys; per-user SOS cap | Medium: infrastructure-level DDoS protection needed |
| T11 | Duplicate or conflicting dispatch | Many presses; two responders accept | Row locks; idempotent activation; single acceptance | Low |
| T12 | Location over-exposure | A link is forwarded | Unguessable token, expiry, revocation on close; minimal page | Medium: anyone holding the link before expiry can view it |
| T13 | AI provider data leakage | Survivor text sent to a third party | Curated provider by default; crisis replies never generated | Low in demo; needs review if enabled |
| T14 | False sense of safety | Survivor relies on simulated delivery | "Simulated" badges, DEMO banner, honest statuses, 991/907 always shown | Low |

## Out of scope / not addressed
Nation-state surveillance, legal compulsion of data (needs a legal policy), and device compromise beyond guidance.
