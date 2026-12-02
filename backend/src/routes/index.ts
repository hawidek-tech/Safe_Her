import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { asyncHandler as h, ApiError } from '../utils/http.js';
import { requireAuth, requirePermission, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  assistantLimiter,
  authLimiter,
  emergencyLimiter,
  gatewayLimiter,
  requireGatewayKey,
} from '../middleware/security.js';
import * as S from '../validators/schemas.js';
import * as auth from '../controllers/auth.controller.js';
import * as sv from '../controllers/survivor.controller.js';
import * as oa from '../controllers/org-admin.controller.js';
import * as gw from '../controllers/gateway.controller.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.AUDIO_MAX_BYTES, files: 1 } });
const id = validate(S.idParam, 'params');
const survivor = [requireAuth, requireRole('SURVIVOR')];

export function buildRoutes() {
  const r = Router();

  r.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }));

  // ---------- Auth ----------
  r.get('/auth/csrf', h(auth.csrf));
  r.post('/auth/register', authLimiter, validate(S.registerSchema), h(auth.register));
  r.post('/auth/login', authLimiter, validate(S.loginSchema), h(auth.login));
  r.post('/auth/logout', requireAuth, h(auth.logout));
  r.get('/auth/me', requireAuth, h(auth.me));
  r.patch('/auth/me', requireAuth, validate(S.profileSchema), h(auth.updateMe));
  r.post('/auth/change-password', requireAuth, authLimiter, validate(S.changePasswordSchema), h(auth.changePassword));
  r.post('/auth/delete-account', requireAuth, authLimiter, validate(S.deleteAccountSchema), h(auth.deleteMe));
  r.get('/consents', requireAuth, h(auth.consents));

  // ---------- Contacts ----------
  r.get('/contacts', ...survivor, h(sv.listContacts));
  r.post('/contacts', ...survivor, validate(S.contactSchema), h(sv.createContact));
  r.patch('/contacts/:id', ...survivor, id, validate(S.contactUpdateSchema), h(sv.updateContact));
  r.delete('/contacts/:id', ...survivor, id, h(sv.deleteContact));
  r.post('/contacts/:id/verify', ...survivor, id, h(sv.startVerification));
  r.post('/contacts/:id/verify/confirm', ...survivor, id, validate(S.verifyCodeSchema), h(sv.confirmVerification));

  // ---------- Emergency ----------
  r.post('/emergencies', emergencyLimiter, ...survivor, validate(S.activateSchema), h(sv.activate));
  r.get('/emergencies', ...survivor, h(sv.listEvents));
  r.get('/emergencies/active', ...survivor, h(sv.activeEvent));
  r.get('/emergencies/:id', ...survivor, id, h(sv.getEvent));
  r.post('/emergencies/:id/location', ...survivor, id, validate(S.locationSchema), h(sv.addLocation));
  r.post('/emergencies/:id/location/stop', ...survivor, id, h(sv.stopLocation));
  r.post('/emergencies/:id/cancel', ...survivor, id, h(sv.cancel));
  r.post('/emergencies/:id/resolve', ...survivor, id, h(sv.resolve));
  r.post('/emergencies/:id/audio', ...survivor, id, upload.single('audio'), h(sv.uploadAudio));
  r.get('/track/:token', h(sv.track));

  // ---------- Audio ----------
  r.get('/audio', ...survivor, h(sv.listAudio));
  r.get('/audio/:id', ...survivor, id, h(sv.downloadAudio));
  r.delete('/audio/:id', ...survivor, id, h(sv.deleteAudio));

  // ---------- Settings ----------
  r.get('/settings', ...survivor, h(sv.getSettings));
  r.patch('/settings/device', ...survivor, validate(S.deviceSettingsSchema), h(sv.updateDevice));
  r.patch('/settings/voice', ...survivor, validate(S.voiceSettingsSchema), h(sv.updateVoice));

  // ---------- Reports ----------
  r.post('/reports', ...survivor, validate(S.reportSchema), h(sv.createReport));
  r.get('/reports', ...survivor, h(sv.listReports));
  r.post('/reports/lookup', ...survivor, authLimiter, validate(S.anonymousLookupSchema), h(sv.lookupAnonymous));
  r.get('/reports/:id', ...survivor, id, h(sv.getReport));
  r.delete('/reports/:id', ...survivor, id, h(sv.deleteReport));

  // ---------- Organisations (public directory) ----------
  r.get('/organizations', validate(S.orgQuerySchema, 'query'), h(oa.listOrgs));
  r.get('/organizations/regions', h(oa.listRegions));
  r.get('/organizations/:id', id, h(oa.getOrg));

  // ---------- Referrals (survivor) ----------
  r.post('/referrals/preview', ...survivor, validate(S.referralBase), h(sv.previewReferral));
  r.post('/referrals', ...survivor, validate(S.referralSchema), h(sv.createReferral));
  r.get('/referrals', ...survivor, h(sv.listReferrals));
  r.get('/referrals/:id', ...survivor, id, h(sv.getReferral));
  r.post('/referrals/:id/withdraw', ...survivor, id, h(sv.withdrawReferral));

  // ---------- Organisation portal ----------
  const org = [requireAuth, requireRole('ORG_STAFF')];
  r.get('/org/profile', ...org, h(oa.myOrg));
  r.patch('/org/profile', ...org, validate(S.orgProfileSchema), h(oa.updateMyOrg));
  r.get('/org/referrals', ...org, h(oa.orgReferrals));
  r.get('/org/referrals/:id', ...org, id, h(oa.orgReferral));
  r.patch('/org/referrals/:id', ...org, id, validate(S.referralStatusSchema), h(oa.orgReferralStatus));

  // ---------- Assistant ----------
  r.get('/assistant', requireAuth, h(sv.assistantInfo));
  r.post('/assistant/chat', assistantLimiter, requireAuth, validate(S.chatSchema), h(sv.chat));

  // ---------- Admin ----------
  const adm = [requireAuth, requireRole('ADMIN'), requirePermission('admin:access')];
  r.get('/admin/overview', ...adm, h(oa.overview));
  r.get('/admin/analytics', ...adm, h(oa.analytics));
  r.get('/admin/users', ...adm, requirePermission('users:manage'), h(oa.users));
  r.post('/admin/users', ...adm, requirePermission('users:manage'), validate(S.staffUserSchema), h(oa.createStaff));
  r.patch('/admin/users/:id/active', ...adm, requirePermission('users:manage'), id, validate(S.userActiveSchema), h(oa.setUserActive));
  r.get('/admin/organizations', ...adm, h(oa.adminOrgs));
  r.post('/admin/organizations', ...adm, requirePermission('organizations:verify'), validate(S.orgCreateSchema), h(oa.adminCreateOrg));
  r.patch('/admin/organizations/:id/verification', ...adm, requirePermission('organizations:verify'), id, validate(S.verificationSchema), h(oa.adminVerifyOrg));
  r.get('/admin/referrals', ...adm, h(oa.adminReferrals));
  r.get('/admin/emergencies', ...adm, h(oa.adminEmergencies));
  r.get('/admin/reports', ...adm, h(oa.adminReports));
  r.post('/admin/reports/:id/view', ...adm, requirePermission('reports:read_sensitive'), id, validate(S.reasonSchema), h(oa.adminViewReport));
  r.patch('/admin/reports/:id/status', ...adm, requirePermission('reports:update'), id, validate(S.reportStatusSchema), h(oa.adminReportStatus));
  r.get('/admin/audit-logs', ...adm, requirePermission('audit:read'), validate(S.paginationSchema, 'query'), h(oa.auditLogs));

  // ---------- Telecom gateways (provider -> SafeHer) ----------
  r.post('/gateways/ussd', gatewayLimiter, requireGatewayKey, validate(S.ussdSchema), h(gw.ussd));
  r.post('/gateways/sms/inbound', gatewayLimiter, requireGatewayKey, validate(S.smsInboundSchema), h(gw.smsInbound));
  r.post('/gateways/sms/delivery', gatewayLimiter, requireGatewayKey, validate(S.smsDeliverySchema), h(gw.smsDelivery));

  // ---------- Feature-phone simulator (clearly labelled; disabled unless ENABLE_SIMULATOR=true) ----------
  const sim = [
    (_req: unknown, _res: unknown, next: (e?: unknown) => void) => (env.ENABLE_SIMULATOR ? next() : next(ApiError.notFound())),
    requireAuth,
  ];
  r.get('/simulator', ...sim, (_req, res) => res.json({ success: true, data: { enabled: true } }));
  r.post('/simulator/ussd', gatewayLimiter, ...sim, validate(S.simulatorUssdSchema), h(gw.simulateUssd));
  r.post('/simulator/sms', gatewayLimiter, ...sim, validate(S.simulatorSmsSchema), h(gw.simulateSms));

  return r;
}
