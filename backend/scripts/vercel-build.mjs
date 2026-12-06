// Build step for the Vercel backend project (vercel.json -> buildCommand).
// 1. Generates the Prisma client for Vercel's Linux runtime and compiles TypeScript to dist/.
// 2. On PRODUCTION deployments only, applies pending migrations with `prisma migrate deploy`
//    (additive, never a reset). Preview deployments never touch the database schema.
//    Set SKIP_DB_MIGRATIONS=true to turn this off and run migrations by hand.
import { execSync } from 'node:child_process';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });

run('npx prisma generate');
run('npx tsc -p tsconfig.json');

if (process.env.VERCEL_ENV === 'production' && process.env.SKIP_DB_MIGRATIONS !== 'true') {
  if (!process.env.DATABASE_URL) {
    console.error('[vercel-build] DATABASE_URL is not set for Production; refusing to deploy without a database.');
    process.exit(1);
  }
  console.log('[vercel-build] applying pending migrations (prisma migrate deploy)');
  run('npx prisma migrate deploy');
} else {
  console.log(`[vercel-build] migrations skipped (VERCEL_ENV=${process.env.VERCEL_ENV ?? 'unset'})`);
}
