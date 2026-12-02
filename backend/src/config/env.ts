import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  PUBLIC_APP_URL: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  SESSION_TTL_HOURS: z.coerce.number().default(8),
  /** base64-encoded 32-byte key for AES-256-GCM field encryption */
  DATA_ENCRYPTION_KEY: z.string().min(40, 'DATA_ENCRYPTION_KEY must be a base64 32-byte key'),
  /** secret for keyed lookup hashes (phone numbers, IPs) */
  HASH_PEPPER: z.string().min(16),
  COOKIE_SECURE: bool,
  TRUST_PROXY: bool,

  // Gateways
  GATEWAY_SHARED_SECRET: z.string().min(16),
  ENABLE_SIMULATOR: bool,
  SMS_PROVIDER: z.enum(['simulated', 'africastalking']).default('simulated'),
  AT_USERNAME: z.string().optional(),
  AT_API_KEY: z.string().optional(),
  AT_SENDER_ID: z.string().optional(),
  PUSH_PROVIDER: z.enum(['simulated', 'fcm']).default('simulated'),
  FCM_PROJECT_ID: z.string().optional(),
  FCM_ACCESS_TOKEN: z.string().optional(),

  // AI assistant
  AI_PROVIDER: z.enum(['curated', 'anthropic']).default('curated'),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-opus-5-5'),

  // Storage / retention
  AUDIO_STORAGE_DIR: z.string().default('./storage/audio'),
  AUDIO_MAX_BYTES: z.coerce.number().default(10 * 1024 * 1024),
  AUDIO_RETENTION_DAYS: z.coerce.number().default(30),
  REPORT_RETENTION_DAYS: z.coerce.number().default(730),
  LOCATION_LINK_TTL_HOURS: z.coerce.number().default(12),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast with a readable message; never print the values themselves.
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
