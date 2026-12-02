import 'dotenv/config';
import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

/**
 * Prepares the isolated test database: applies migrations (non-destructive),
 * empties every table, then seeds fictional reference data.
 * Guarded so it can only ever run against a database whose name ends in "_test".
 */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/\/[\w-]+_test(\?|$)/.test(url)) {
    throw new Error('TEST_DATABASE_URL must point to a database whose name ends in "_test"');
  }
  const env = { ...process.env, DATABASE_URL: url };
  execSync('npx prisma migrate deploy', { stdio: 'ignore', env });

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT TABLE_NAME AS name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of tables) await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t.name}\``);
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
  await prisma.$disconnect();

  execSync('npx tsx prisma/seed.ts', { stdio: 'ignore', env });
}
