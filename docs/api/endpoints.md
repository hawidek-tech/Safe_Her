# API reference

Base path `/api`. Auth = httpOnly `sh_session` cookie. Every non-GET request (except `/gateways/*`)
must send `X-CSRF-Token` equal to the `sh_csrf` cookie (get one from `GET /auth/csrf`).
Responses: `{ "success": true, "data": … }` or `{ "success": false, "error": { "code", "message", "details"? } }`.

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | /health | public | |
| GET | /auth/csrf | public | issues CSRF cookie |
| POST | /auth/register | public | `{email,password,displayName,phone?,preferredLanguage,acceptTerms:true}` |
| POST | /auth/login · /auth/logout | public · any | logout revokes the server session |
| GET/PATCH | /auth/me | any | profile; phone returned masked only |
| POST | /auth/change-password · /auth/delete-account | any | delete requires `{password, confirm:"DELETE"}` |
| GET | /consents | any | consent history |
| GET/POST | /contacts | survivor | max 5 |
| PATCH/DELETE | /contacts/:id | survivor | owner only |
| POST | /contacts/:id/verify · /verify/confirm | survivor | 6-digit SMS code |
| POST | /emergencies | survivor | `{trigger, shareLocation, location?}` — 201 new / 200 duplicate |
| GET | /emergencies · /emergencies/active · /emergencies/:id | survivor | |
| POST | /emergencies/:id/location · /location/stop · /cancel · /resolve | survivor | |
| POST | /emergencies/:id/audio | survivor | multipart `audio`, requires AUDIO_RECORDING consent |
| GET/DELETE | /audio · /audio/:id | survivor | owner only, no admin access |
| GET | /track/:token | public | minimal location view while active & unexpired |
| GET | /settings · PATCH /settings/device · /settings/voice | survivor | |
| POST/GET | /reports · /reports/:id (GET, DELETE) | survivor | `consent:true` required; anonymous returns one-time `accessKey`. Optional `Idempotency-Key` header (see below) |
| POST | /reports/lookup | survivor | `{referenceCode, accessKey}` → status only |
| GET | /organizations · /organizations/regions · /organizations/:id | public | verified + flagged demo records |
| POST | /referrals/preview | survivor | exact fields that would be shared |
| POST/GET | /referrals · /referrals/:id · /referrals/:id/withdraw | survivor | create requires `consent:true` |
| GET/PATCH | /org/profile | org staff | own org only |
| GET | /org/referrals · /org/referrals/:id | org staff | detail view audited; SUBMITTED→PENDING on open |
| PATCH | /org/referrals/:id | org staff | validated transitions |
| GET | /assistant · POST /assistant/chat | any signed-in | not stored server-side |
| GET | /admin/overview · /admin/analytics | admin | aggregate only |
| GET/POST | /admin/users · PATCH /admin/users/:id/active | admin `users:manage` | reason required |
| GET/POST | /admin/organizations · PATCH …/:id/verification | admin `organizations:verify` | demo records can't be verified |
| GET | /admin/referrals · /admin/emergencies · /admin/reports | admin | metadata / pseudonyms |
| POST | /admin/reports/:id/view | admin `reports:read_sensitive` | `{reason}`, audited |
| PATCH | /admin/reports/:id/status | admin `reports:update` | audited |
| GET | /admin/audit-logs | admin `audit:read` | paginated |
| POST | /gateways/ussd | gateway key | form: `phoneNumber, text` → `text/plain` `CON …`/`END …` |
| POST | /gateways/sms/inbound · /gateways/sms/delivery | gateway key | keywords HELP/SOS/INFO/SERVICES/SAFE/CANCEL (+ እርዳታ, GARGAARSA, ሓገዝ) |
| POST | /simulator/ussd · /simulator/sms · /simulator/ivr | signed-in, `ENABLE_SIMULATOR` (never in production mode) | always uses the caller’s own phone |
| GET | /system/status | public | mode (demo/production) and which channels are simulated |
| POST | /public/reports · /public/reports/lookup · /public/reports/withdraw | public (auth limiter) | anonymous reporting without an account; lookup locks after 5 failures. `POST /public/reports` accepts `Idempotency-Key` |

**`Idempotency-Key` (report creation, optional).** 32–128 characters `[A-Za-z0-9_-]`; malformed → 400. A repeated request with the same key (sequential, concurrent, after an API restart, or on another instance) creates no new report and returns the original body with `201` and the header `Idempotent-Replayed: true` — including the one-time `accessKey`, so a retry after a lost response does not lose it. Receipts are stored in the `SubmissionReceipt` table for 24 h (lookup by HMAC with the server pepper; response AES-256-GCM-encrypted under a key derived from the raw client key and the pepper) and purged hourly. After 24 h the key is treated as new. If a concurrent claim cannot be resolved after 3 attempts the API returns `409 IN_PROGRESS` (retry is safe). Requests without the header behave exactly as before.

**Report categories** (`category`): `DOMESTIC_VIOLENCE`, `SEXUAL_VIOLENCE`, `HARASSMENT`, `CHILD_ABUSE`, `TRAFFICKING`, `PSYCHOLOGICAL_ABUSE`, `ECONOMIC_ABUSE`, `OTHER`, `DIGITAL_VIOLENCE`, `FORCED_CHILD_MARRIAGE` (last two added 2026-12-05; web only — USSD/SMS keypad numbering is unchanged, basic phones use "Other").
| GET | /organizations/facets | public | regions and cities. `/organizations` also accepts `city`, `language` |
| GET/PUT/DELETE | /safety-plan | survivor | encrypted private plan |
| POST | /responders/apply | public (auth limiter) | creates an untrusted RESPONDER_APPLICANT |
| GET/PATCH | /responder/me | any responder role | own profile / service areas |
| POST | /responder/availability | verified responders | `{available, hours?, lat?, lng?}` |
| GET | /responder/assignments · /responder/assignments/:id | verified responders | detail only while the caller's assignment is active |
| POST | /responder/assignments/:id/respond | verified responders | `{decision: ACCEPT|DECLINE}`; 409 if another responder won |
| PATCH | /responder/assignments/:id/status | verified responders | EN_ROUTE, SUPPORTING, COMPLETED, CANCELLED |
| GET | /admin/responders · /admin/responders/:id | admin `responders:verify` | paginated; viewing an application is audited |
| POST | /admin/responders/:id/review | admin `responders:verify` | START_REVIEW, VERIFY_IDENTITY, SET_TRAINING, APPROVE, REJECT, SUSPEND, REVOKE, RENEW + reason |
| GET | /admin/callbacks · POST /admin/callbacks/:id/reveal · PATCH /admin/callbacks/:id | admin `callbacks:manage` | numbers masked; reveal audited |
| GET | /admin/system-health | admin | DB latency, integration modes, queues |
| GET | /org/staff | org staff | own organisation only |
| POST | /gateways/ivr | gateway key | `{phoneNumber, digits}` → `{say, gather}` |

Admin list endpoints (`users`, `reports`, `referrals`, `emergencies`, `responders`, `callbacks`, `audit-logs`) accept `page` and `pageSize` (≤ 100) and return `{ items, total }`.
`POST /emergencies` also accepts `requestResponders` and `location.areaLabel` (manual area).

Realtime (Socket.IO, cookie-authenticated): `emergency:update`, `emergency:new`, `referral:new`,
`referral:update`, `responder:offer`, `responder:update`, `responder:application`, `callback:new`. Payloads carry IDs and statuses only.
Connections are closed when their session is revoked.
