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
| POST/GET | /reports · /reports/:id (GET, DELETE) | survivor | `consent:true` required; anonymous returns one-time `accessKey` |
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
| POST | /simulator/ussd · /simulator/sms | signed-in, `ENABLE_SIMULATOR` | always uses the caller’s own phone |

Realtime (Socket.IO, cookie-authenticated): `emergency:update`, `emergency:new`, `referral:new`,
`referral:update` — payloads carry IDs and statuses only.
