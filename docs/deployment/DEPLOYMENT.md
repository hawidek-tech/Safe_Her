# Deployment guide

## Modes
`APP_MODE=demo` uses fictional data, simulators, and the DEMO banner. `APP_MODE=production` refuses the simulator and warns at startup if messaging is simulated. **The mode never switches automatically.**

## Production checklist
1. **Secrets:** generate `JWT_SECRET` (48 random bytes), `DATA_ENCRYPTION_KEY` (32 bytes, base64), `HASH_PEPPER` and `GATEWAY_SHARED_SECRET`. Store them in a secret manager, never in git. **Back up the encryption key separately; losing it makes encrypted fields unrecoverable.**
2. **Database:** MySQL 8+, TLS, private network, automated encrypted backups with tested restores. Apply schema with `npx prisma migrate deploy` (never `migrate reset` or `db push` on production). **Do not run the demo seed in production.**
3. **Backend:** `npm ci && npm run build && npm start` behind HTTPS. Set `NODE_ENV=production`, `APP_MODE=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=true` (behind a proxy), `ENABLE_SIMULATOR=false`, `FRONTEND_ORIGIN`, `PUBLIC_APP_URL`.
4. **Frontend:** `npm ci && npm run build`; serve `frontend/dist` on the **same origin** as `/api` and `/socket.io` (SameSite=Strict cookie). SPA fallback to `index.html`. Long-cache `/assets/*`; no-cache `index.html` and `sw.js`.
5. **Storage:** persistent encrypted volume for `AUDIO_STORAGE_DIR`, or an S3-compatible adapter implementing `SecureStorage`.
6. **Scaling:** more than one API instance needs a shared rate-limit store (e.g. Redis via `rate-limit-redis`) and the Socket.IO Redis adapter. Report idempotency receipts are already shared through the database (`SubmissionReceipt`). Retention jobs should then run on exactly one instance.
7. **Gateways:** configure provider callbacks with the `X-Gateway-Key` header and restrict by provider IP ranges at the proxy.
8. **Monitoring:** use `/api/health` for liveness and the admin System health page. Alert on startup warnings and on rising FAILED notification counts.
9. **Governance:** a data-protection impact assessment, partner agreements, a responder vetting procedure, and human oversight of the call-back queue.

## Example reverse proxy (Caddy)
```
safeher.example.org {
  encode zstd gzip
  handle /api/* { reverse_proxy 127.0.0.1:4000 }
  handle /socket.io/* { reverse_proxy 127.0.0.1:4000 }
  handle { root * /srv/safeher/frontend/dist; try_files {path} /index.html; file_server }
  # Security headers for the frontend (the API sets its own via helmet). Test the CSP in staging first.
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    X-Content-Type-Options "nosniff"
    Referrer-Policy "no-referrer"
    Permissions-Policy "camera=(), microphone=(self), geolocation=(self)"
    -Server
  }
  # Access logs: /track/<token> is a live-location secret. Either disable proxy access logs or add a URI filter
  # that replaces the token (check the log-filter syntax for your Caddy version). The API already redacts it.
}
```
`microphone=(self)` is only needed for the optional SafeWord feature; `geolocation=(self)` for user-initiated location sharing. Neither is requested automatically.

## Backup & recovery
- Daily logical backups (`mysqldump --single-transaction`) encrypted at rest, plus point-in-time binlogs.
- Store backups of the audio volume together with the database snapshot of the same time.
- Restore drill: restore into a staging DB, run `prisma migrate status`, then smoke-test login and report lookup.
- Migrations are additive. Roll back by restoring a backup, not by editing migration history.
