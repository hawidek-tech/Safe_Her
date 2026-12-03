# Security review (2026-12-03)

Scope: backend API, realtime, database, frontend, gateways. Method: code review, targeted probes, and 69 backend integration tests plus 7 browser end-to-end scenarios. **No external penetration test has been performed.**

| Area | Implementation | Verified by |
|---|---|---|
| Password storage | bcrypt, cost 12; timing equaliser for unknown emails | `auth.test.ts` |
| Sessions | JWT (HS256) in httpOnly, SameSite=Strict, Secure (prod) cookie, bound to a revocable `Session` row; 8 h TTL | logout/deactivation tests |
| Session revocation | logout, password change, deactivation and responder role changes revoke sessions and disconnect sockets | tests (HTTP); sockets by review |
| CSRF | double-submit token on every state-changing request (gateways use a shared key) | `auth.test.ts` |
| Authorisation | role middleware + permission strings + ownership in every query (`where: {id, userId}` / `organizationId`) | cross-user and cross-org tests |
| Responder trust | applicants have no data access; approval requires verified identity and completed training; verification expires; offers reveal no details; only the accepting responder sees details, only while active | `responders.test.ts`, e2e E |
| Input validation | Zod on body/query/params, page size capped at 100 | validation tests |
| SQL injection | Prisma parameterisation; the two raw queries use tagged templates | review |
| XSS | React escaping; no `dangerouslySetInnerHTML`; strict API CSP | review |
| Rate limiting | general (per session or IP; SOS and gateways exempt), auth, SOS, gateway, assistant | A-17 test |
| Brute force | contact code: 5 attempts; anonymous report lookup: lock after 5 failures for 15 min; auth limiter | hardening tests |
| Uploads | memory multer, 10 MB cap, MIME allow-list + magic-byte check, AES-256-GCM at rest, random keys | `emergency.test.ts` |
| Encryption | AES-256-GCM (Node `crypto`) for phones, contacts, report text, referral fields, coordinates, areas, voice phrase, qualifications, safety plans, audio; HMAC-SHA256 for lookups | storage assertions in tests |
| Key management | `DATA_ENCRYPTION_KEY` from the environment; no rotation tooling yet | gap — see threat model |
| Headers / CORS | Helmet (CSP, no-referrer, frame-ancestors none); CORS restricted to `FRONTEND_ORIGIN` with credentials | review |
| Errors | central handler; 500s return a generic message; stack traces only in non-production server logs | review |
| Logging | method, path, status and timing only — no bodies, queries or IPs; audit IPs hashed | review |
| Audit | admin sensitive access with reason; responder reviews; callback number reveals; referral views; emergency lifecycle (actor null) | tests |
| Secrets | `.env` git-ignored; `.env.example` placeholders only; server refuses weak secrets | git history check |
| Concurrency | SOS activation and responder acceptance use row locks | race tests |

## Residual risks
1. No key rotation or KMS. An `.env` leak exposes encrypted fields. **Mitigation before launch:** KMS-wrapped data key, rotation job.
2. In-memory rate limits (single instance).
3. Sockets: revocation disconnect is not covered by automated tests.
4. The live SMS, FCM and Africa's Talking adapters are untested against real providers.
5. The AI provider (if enabled) would receive chat text. It is off by default; enabling it requires a data-processing review.
6. No penetration test, dependency scanning pipeline, or WAF yet.
