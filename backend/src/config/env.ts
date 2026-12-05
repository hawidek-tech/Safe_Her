import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** demo = fictional data + simulators allowed + DEMO banner. production = simulators refused. Never switched automatically. */
  APP_MODE: z.enum(['demo', 'production']).default('demo'),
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
  /** Number of proxies in front of the API (e.g. Vercel rewrite + Render = 2). Used only when TRUST_PROXY is on. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(1).max(5).default(1),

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

  /** Comma-separated extra SMS emergency keywords (case-insensitive), e.g. "HELPME,DANGER". */
  SMS_EMERGENCY_KEYWORDS: z.string().default(''),
  IVR_PROVIDER: z.enum(['simulated']).default('simulated'),

  // Responder network
  RESPONDER_MAX_OFFERS: z.coerce.number().int().min(1).max(10).default(3),
  RESPONDER_RADIUS_KM: z.coerce.number().min(1).max(200).default(15),
  RESPONDER_OFFER_TTL_MIN: z.coerce.number().min(1).max(120).default(10),
  RESPONDER_VERIFICATION_MONTHS: z.coerce.number().min(1).max(36).default(12),

  // AI assistant
  AI_PROVIDER: z.enum(['curated', 'anthropic']).default('curated'),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-opus-5-5'),

  // Storage / retention
  AUDIO_STORAGE_DIR: z.string().default('./storage/audio'),
  /**
   * local    = encrypted files on this server's disk (needs a persistent disk).
   * s3       = encrypted files in a private S3-compatible bucket (AWS S3, Cloudflare R2, MinIO…). Use on serverless hosts.
   * disabled = no persistent storage: uploads are refused, never silently lost.
   */
  AUDIO_STORAGE_MODE: z.enum(['local', 's3', 'disabled']).default('local'),
  S3_BUCKET: z.string().optional(),
  /** AWS region, or "auto" for Cloudflare R2. */
  S3_REGION: z.string().default('auto'),
  /** Custom endpoint for non-AWS providers, e.g. https://<account>.r2.cloudflarestorage.com. Empty for AWS. */
  S3_ENDPOINT: z.string().url().optional().or(z.literal('').transform(() => undefined)),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  /** Path-style URLs (needed by MinIO and some other self-hosted providers). */
  S3_FORCE_PATH_STYLE: bool,
  S3_PREFIX: z.string().default('audio/'),
  AUDIO_MAX_BYTES: z.coerce.number().default(10 * 1024 * 1024),
  AUDIO_RETENTION_DAYS: z.coerce.number().default(30),
  REPORT_RETENTION_DAYS: z.coerce.number().default(730),
  LOCATION_LINK_TTL_HOURS: z.coerce.number().default(12),
}).superRefine((e, ctx) => {
  if (e.AUDIO_STORAGE_MODE === 's3') {
    for (const k of ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const) {
      if (!e[k]) ctx.addIssue({ code: 'custom', path: [k], message: `${k} is required when AUDIO_STORAGE_MODE=s3` });
    }
  }
  // Vercel functions have a read-only, per-instance filesystem: local audio would fail or vanish.
  if (process.env.VERCEL && e.AUDIO_STORAGE_MODE === 'local') {
    ctx.addIssue({ code: 'custom', path: ['AUDIO_STORAGE_MODE'], message: 'local storage is not persistent on Vercel; use s3 or disabled' });
  }
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast with a readable message; never print the values themselves.
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;

// Production mode never runs the feature-phone simulator, whatever the flag says.
if (env.APP_MODE === 'production' && env.ENABLE_SIMULATOR) {
  console.warn('[config] APP_MODE=production: ENABLE_SIMULATOR ignored (simulator disabled).');
  env.ENABLE_SIMULATOR = false;
}
export const isDemo = env.APP_MODE === 'demo';
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
