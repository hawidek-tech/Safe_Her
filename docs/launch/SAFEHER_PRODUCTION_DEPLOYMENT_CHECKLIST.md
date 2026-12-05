# SafeHer — production deployment checklist

Configuration details (env variables, proxy example, security headers) are in
[`docs/deployment/DEPLOYMENT.md`](../deployment/DEPLOYMENT.md). This checklist adds the operational steps needed before
real survivors use the system. **Nothing in this file has been executed against a production environment.**

## 1. Configuration (block deployment if any item fails)
- [ ] `NODE_ENV=production`, `APP_MODE=production`, `ENABLE_SIMULATOR=false` — the startup log must show no `[startup] WARNING`.
- [ ] `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `FRONTEND_ORIGIN` and `PUBLIC_APP_URL` use `https://` (startup warns otherwise).
- [ ] Frontend and API on the **same origin** (SameSite=Strict cookies).
- [ ] Proxy sends HSTS, CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (example in DEPLOYMENT.md); CSP tested in staging.
- [ ] Proxy access logs disabled or filtered so `/track/<token>` never appears (the API already redacts it).
- [ ] **Demo seed never run** in production; the directory contains only real, verified organisations (or is empty).
- [ ] Messaging providers configured, or the production startup warning "simulated messaging" is accepted in writing for a pilot that does not rely on alerts.

## 2. Secrets and keys
- [ ] Generate `JWT_SECRET` (≥ 48 random bytes), `DATA_ENCRYPTION_KEY` (32 bytes, base64), `HASH_PEPPER`, `GATEWAY_SHARED_SECRET`; store in a secret manager, never in files committed to version control.
- [ ] **Escrow `DATA_ENCRYPTION_KEY` and `HASH_PEPPER` separately from database backups** (two people, sealed/offline copy). Losing them makes encrypted report descriptions, phone numbers and locations unrecoverable and breaks phone lookups.
- [ ] Document who may access keys; rotate `JWT_SECRET` and `GATEWAY_SHARED_SECRET` if anyone leaves.
- [ ] Key rotation for `DATA_ENCRYPTION_KEY` is **not supported yet** (ciphertext is `v1`, single key) — plan a re-encryption migration before it is ever needed.

## 3. Database (least privilege)
Use two MySQL accounts. Example (replace names and passwords; run as a DBA, not by the app):
```sql
-- Runtime account: data access only, no schema changes, no access to other databases.
CREATE USER 'safeher_app'@'10.0.%' IDENTIFIED BY '<strong-unique-password>' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE ON safeher.* TO 'safeher_app'@'10.0.%';
-- Migration account: used only by `prisma migrate deploy` during releases.
CREATE USER 'safeher_migrate'@'10.0.%' IDENTIFIED BY '<different-password>' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON safeher.* TO 'safeher_migrate'@'10.0.%';
```
- [ ] Runtime uses `safeher_app` (no `CREATE/DROP`, no global privileges — the local development user currently has both).
- [ ] MySQL on a private network, TLS required, encryption at rest enabled on the volume/managed service.
- [ ] Schema changes only with `npx prisma migrate deploy` — **never** `migrate reset`, `db push` or the demo seed.
- [ ] Migrations to date are additive (5): `init`, `responders_safety_directory`, `ivr_trigger`, `report_categories_digital_forced_marriage`, `submission_receipts`.

## 4. Backup procedure (survivor data — treat backups as sensitive as the live database)
Backups contain report metadata in clear (category, region, incident period, dates) and encrypted fields; with the keys
they reveal report descriptions. Therefore:
- [ ] **Daily logical backup**, encrypted before it leaves the server, e.g.
  `mysqldump --single-transaction --routines --triggers --set-gtid-purged=OFF safeher | gzip | age -r <backup-public-key> > safeher-$(date +%F).sql.gz.age`
  (or `gpg --encrypt`). Use a dedicated read-only backup account with `SELECT, SHOW VIEW, TRIGGER, LOCK TABLES, EVENT` (and `RELOAD`/`PROCESS` if required by your MySQL version).
- [ ] Point-in-time recovery: binary logs retained ≥ 7 days on encrypted storage.
- [ ] Audio volume (`AUDIO_STORAGE_DIR`, already AES-GCM-encrypted per file) backed up at the same time as the database.
- [ ] Backups stored off-site, access-logged, restricted to named staff; the backup **private** key stored apart from the backups and apart from `DATA_ENCRYPTION_KEY`.
- [ ] Retention of backups ≤ the report retention period (730 days) and documented; expired backups destroyed.
- [ ] Never copy production backups to laptops, test databases or chat tools; never use production data for testing.

## 5. Restore procedure (practise before launch — **not yet drilled**)
1. Provision an isolated staging database (no internet exposure, no real users).
2. Decrypt the backup on the staging host; `gunzip | mysql safeher_restore`.
3. Point a staging API at it with the **same** `DATA_ENCRYPTION_KEY` and `HASH_PEPPER` (from escrow).
4. `npx prisma migrate status` → must report "Database schema is up to date".
5. Smoke test with a staff test account: login, admin report list (metadata), one reason-gated report view (audited), anonymous report lookup with a known test code.
6. Record time-to-restore; destroy the staging copy securely when done.

## 6. Runtime operations
- [ ] Single API instance, **or** shared rate-limit store + Socket.IO Redis adapter before scaling (duplicate-prevention receipts are already shared via the database).
- [ ] Hourly retention job runs on exactly one instance (purges expired audio, reports, receipts, sessions).
- [ ] Monitoring: `/api/health`, startup warnings, rising `FAILED` notification counts, 5xx rate, disk space for audio.
- [ ] `npm audit` reviewed at each release (current known items: prisma CLI and socket.io-client transitive advisories, not reachable at runtime — see security findings L5).
- [ ] Incident response contact list (technical lead, safeguarding lead, data-protection contact, partner organisations).
