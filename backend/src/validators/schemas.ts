import { z } from 'zod';

const lang = z.enum(['en', 'am', 'om', 'ti']);
const uuid = z.string().uuid();
const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional();

export const idParam = z.object({ id: uuid });

// ---------- Auth ----------
export const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Use letters and at least one number');

export const registerSchema = z.object({
  email: z.string().trim().email().max(191),
  password,
  displayName: trimmed(1, 80),
  phone: z.string().trim().max(20).optional().or(z.literal('').transform(() => undefined)),
  preferredLanguage: lang.default('en'),
  acceptTerms: z.literal(true, { message: 'Please accept the privacy terms to continue' }),
});

export const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(128) });

export const profileSchema = z.object({
  displayName: trimmed(1, 80).optional(),
  preferredLanguage: lang.optional(),
  phone: z.string().trim().max(20).nullable().optional(),
});

export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });
export const deleteAccountSchema = z.object({ password: z.string().min(1), confirm: z.literal('DELETE') });

// ---------- Contacts ----------
const channel = z.enum(['SMS', 'PUSH', 'VOICE']);
export const contactSchema = z.object({
  name: trimmed(1, 60),
  phone: trimmed(7, 20),
  relationship: optionalText(40),
  channels: z.array(channel).min(1).max(3).transform((a) => [...new Set(a)]),
  canReceiveLocation: z.boolean().default(false),
  isActive: z.boolean().optional(),
});
export const contactUpdateSchema = contactSchema.partial();
export const verifyCodeSchema = z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') });

// ---------- Emergency ----------
export const locationSchema = z
  .object({
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    areaLabel: z.string().trim().max(120).optional(),
    accuracyM: z.number().min(0).max(100000).optional(),
    source: z.enum(['GPS', 'NETWORK', 'MANUAL']).optional(),
    capturedAt: z.string().datetime().optional(),
  })
  .refine((l) => (typeof l.lat === 'number') === (typeof l.lng === 'number'), 'Provide both latitude and longitude')
  .refine((l) => typeof l.lat === 'number' || !!l.areaLabel, 'Provide coordinates or an area');
export const activateSchema = z.object({
  trigger: z.enum(['BUTTON', 'RAPID_PRESS', 'VOICE', 'SHORTCUT']).default('BUTTON'),
  shareLocation: z.boolean().default(false),
  location: locationSchema.optional(),
  requestResponders: z.boolean().default(false),
});

// ---------- Settings ----------
export const deviceSettingsSchema = z.object({
  locationSharingMode: z.enum(['ASK', 'ALWAYS', 'NEVER']).optional(),
  rapidPressEnabled: z.boolean().optional(),
  holdToActivateMs: z.number().int().min(1000).max(5000).optional(),
  cancelWindowSeconds: z.number().int().min(0).max(60).optional(),
  audioRecordingAllowed: z.boolean().optional(),
  shareNameInAlerts: z.boolean().optional(),
  highContrast: z.boolean().optional(),
  textScale: z.number().int().min(90).max(150).optional(),
  reducedMotion: z.boolean().optional(),
  readAloud: z.boolean().optional(),
  responderAssistEnabled: z.boolean().optional(),
});
/** SafeWord rules (mirrored in frontend/src/utils/safeword.ts). */
export const SAFEWORD_MAX_LENGTH = 60;
export const SAFEWORD_MIN_WORDS = 2;
export const SAFEWORD_LANGUAGES = ['en-US', 'am-ET', 'om-ET', 'ti-ET'] as const;
/** Leading/trailing spaces removed, any run of whitespace collapsed to one space. */
export const normalizeSafeWord = (v: string) => v.trim().replace(/\s+/g, ' ');

export const voiceSettingsSchema = z
  .object({
    enabled: z.boolean().optional(),
    // '' clears the saved phrase. Otherwise: >= 2 words and <= 60 characters AFTER normalisation.
    phrase: z
      .string()
      .transform(normalizeSafeWord)
      .pipe(
        z
          .string()
          .max(SAFEWORD_MAX_LENGTH, `Your SafeWord can be at most ${SAFEWORD_MAX_LENGTH} characters`)
          .refine(
            (v) => v === '' || v.split(' ').length >= SAFEWORD_MIN_WORDS,
            'Use at least two words so your SafeWord is not triggered by accident',
          ),
      )
      .optional(),
    language: z.enum(SAFEWORD_LANGUAGES, { message: 'This recognition language is not supported' }).optional(),
    microphoneGranted: z.boolean().optional(),
  })
  .strict();

// ---------- Reports ----------
export const reportCategory = z.enum([
  'DOMESTIC_VIOLENCE', 'SEXUAL_VIOLENCE', 'HARASSMENT', 'CHILD_ABUSE', 'TRAFFICKING', 'PSYCHOLOGICAL_ABUSE', 'ECONOMIC_ABUSE', 'OTHER',
]);
export const reportSchema = z.object({
  category: reportCategory,
  description: optionalText(5000),
  incidentPeriod: z.enum(['today', 'this_week', 'this_month', 'earlier', 'ongoing', 'prefer_not']).optional(),
  region: optionalText(60),
  anonymous: z.boolean().default(false),
  wantsFollowUp: z.boolean().default(false),
  consent: z.literal(true, { message: 'Please review and confirm the consent information' }),
});
export const anonymousLookupSchema = z.object({ referenceCode: trimmed(6, 20), accessKey: trimmed(6, 40) });

// ---------- Organisations ----------
export const serviceCategory = z.enum(['HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY', 'GBV_ORGANIZATION']);
export const orgQuerySchema = z.object({
  q: optionalText(80),
  category: serviceCategory.optional(),
  region: optionalText(60),
  city: optionalText(60),
  language: lang.optional(),
});
export const orgProfileSchema = z.object({
  description: trimmed(10, 2000).optional(),
  address: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().max(120).nullable().optional().or(z.literal('').transform(() => null)),
  website: z.string().trim().url().max(200).nullable().optional().or(z.literal('').transform(() => null)),
  operatingHours: trimmed(2, 120).optional(),
  languages: z.array(lang).min(1).optional(),
  acceptsReferrals: z.boolean().optional(),
  addressPublic: z.boolean().optional(),
  accessibilityInfo: z.string().trim().max(255).nullable().optional(),
});
export const orgCreateSchema = z.object({
  name: trimmed(2, 160),
  category: serviceCategory,
  description: trimmed(10, 2000),
  region: trimmed(2, 60),
  city: trimmed(2, 60),
  address: optionalText(255),
  phone: optionalText(40),
  email: z.string().trim().email().optional().or(z.literal('').transform(() => undefined)),
  website: z.string().trim().url().optional().or(z.literal('').transform(() => undefined)),
  operatingHours: trimmed(2, 120),
  languages: z.array(lang).min(1),
  isDemo: z.boolean().default(false),
  addressPublic: z.boolean().default(true),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accessibilityInfo: optionalText(255),
  hoursVerified: z.boolean().default(false),
});
export const verificationSchema = z.object({
  status: z.enum(['UNVERIFIED', 'PENDING', 'VERIFIED', 'SUSPENDED']),
  reason: optionalText(255),
});

// ---------- Referrals ----------
export const referralBase = z.object({
  organizationId: uuid,
  message: optionalText(1000),
  shareDisplayName: z.boolean().default(false),
  sharePhone: z.boolean().default(false),
  preferredContact: z.enum(['PLATFORM', 'PHONE']).default('PLATFORM'),
  reportId: uuid.optional(),
});
export const referralSchema = referralBase.extend({
  consent: z.literal(true, { message: 'Please confirm you agree to share this information' }),
});
export const referralStatusSchema = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED']),
  note: optionalText(1000),
});

// ---------- Assistant ----------
export const chatSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: trimmed(1, 2000) }))
    .min(1)
    .max(20)
    .refine((m) => m[m.length - 1].role === 'user', 'Last message must be from the user'),
  language: lang.default('en'),
});

// ---------- Admin ----------
export const reasonSchema = z.object({ reason: trimmed(5, 255) });
export const userActiveSchema = z.object({ isActive: z.boolean(), reason: trimmed(5, 255) });
export const staffUserSchema = z.object({
  email: z.string().trim().email(),
  displayName: trimmed(1, 80),
  password,
  role: z.enum(['ORG_STAFF', 'ADMIN']),
  organizationId: uuid.optional(),
});
export const reportStatusSchema = z.object({ status: z.enum(['RECEIVED', 'UNDER_REVIEW', 'SUPPORT_OFFERED', 'CLOSED']) });
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  action: optionalText(80),
  q: optionalText(80),
  role: z.enum(['SURVIVOR', 'ORG_STAFF', 'ADMIN', 'RESPONDER_APPLICANT', 'VERIFIED_VOLUNTEER', 'SUPPORT_WORKER']).optional(),
  status: optionalText(30),
  category: optionalText(30),
});

// ---------- Gateways ----------
export const ussdSchema = z.object({
  sessionId: z.string().max(100).optional(),
  serviceCode: z.string().max(30).optional(),
  phoneNumber: trimmed(7, 20),
  text: z.string().max(200).default(''),
});
export const smsInboundSchema = z.object({ from: trimmed(7, 20), text: z.string().max(480) });
export const smsDeliverySchema = z.object({
  id: z.string().max(120),
  status: z.string().max(40),
  failureReason: z.string().max(200).optional(),
});
export const simulatorUssdSchema = z.object({ text: z.string().max(200).default('') });
export const simulatorSmsSchema = z.object({ text: z.string().max(480) });

// ---------- Responders ----------
export const responderApplySchema = z.object({
  email: z.string().trim().email().max(191),
  password,
  displayName: trimmed(1, 80),
  type: z.enum(['VOLUNTEER', 'SUPPORT_WORKER']),
  organizationId: uuid.optional(),
  qualifications: trimmed(20, 2000),
  trainingStatus: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']),
  serviceAreas: z.array(trimmed(2, 60)).min(1).max(10),
  languages: z.array(lang).min(1),
  availabilityNotes: optionalText(255),
  agreeConfidentiality: z.literal(true, { message: 'You must agree to the confidentiality rules' }),
  agreeBoundaries: z.literal(true, { message: 'You must agree to the safety boundaries' }),
});
export const responderUpdateSchema = z.object({
  serviceAreas: z.array(trimmed(2, 60)).min(1).max(10).optional(),
  languages: z.array(lang).min(1).optional(),
  availabilityNotes: optionalText(255),
});
export const availabilitySchema = z.object({
  available: z.boolean(),
  hours: z.number().min(0.5).max(12).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export const respondSchema = z.object({ decision: z.enum(['ACCEPT', 'DECLINE']) });
export const assignmentStatusSchema = z.object({ status: z.enum(['EN_ROUTE', 'SUPPORTING', 'COMPLETED', 'CANCELLED']) });
export const responderReviewSchema = z.object({
  action: z.enum(['START_REVIEW', 'VERIFY_IDENTITY', 'SET_TRAINING', 'APPROVE', 'REJECT', 'SUSPEND', 'REVOKE', 'RENEW']),
  reason: trimmed(5, 255),
  trainingStatus: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']).optional(),
  trainingCompletedAt: z.string().datetime().optional(),
});

// ---------- Safety plan & callbacks ----------
const listOf = (max: number) => z.array(z.string().trim().max(200)).max(max).default([]);
export const safetyPlanSchema = z.object({
  safePlaces: listOf(10),
  importantDocuments: listOf(15),
  codeWord: z.string().trim().max(60).default(''),
  communication: z.string().trim().max(1000).default(''),
  emergencySteps: z.string().trim().max(2000).default(''),
  followUp: z.string().trim().max(1000).default(''),
  notes: z.string().trim().max(2000).default(''),
});
export const callbackStatusSchema = z.object({ status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']) });
export const ivrSchema = z.object({ phoneNumber: trimmed(7, 20), digits: z.string().max(40).default('') });
export const simulatorIvrSchema = z.object({ digits: z.string().max(40).default('') });
