import { api, del, get, patch, post } from './api';
import type {
  AssignmentDetail, ChatTurn, Contact, EmergencyEvent, EventSummary, Organization, OrgReferral, Paged, Referral, Report, ResponderAssignment,
  ResponderProfile, SafetyPlanContent, ServiceCategory, Settings, SystemStatus, User,
} from '../types';

export const authService = {
  me: () => get<{ user: User }>('/auth/me').then((r) => r.user),
  login: (email: string, password: string) => post<{ user: User }>('/auth/login', { email, password }).then((r) => r.user),
  register: (body: Record<string, unknown>) => post<{ user: User }>('/auth/register', body).then((r) => r.user),
  logout: () => post('/auth/logout'),
  updateMe: (body: Partial<{ displayName: string; preferredLanguage: string; phone: string | null }>) =>
    patch<{ user: User }>('/auth/me', body).then((r) => r.user),
  changePassword: (currentPassword: string, newPassword: string) => post('/auth/change-password', { currentPassword, newPassword }),
  deleteAccount: (password: string) => post('/auth/delete-account', { password, confirm: 'DELETE' }),
  consents: () => get<{ id: string; type: string; granted: boolean; createdAt: string; revokedAt: string | null; subjectId: string | null }[]>('/consents'),
};

export const contactService = {
  list: () => get<Contact[]>('/contacts'),
  create: (body: Partial<Contact>) => post<Contact>('/contacts', body),
  update: (id: string, body: Partial<Contact>) => patch<Contact>(`/contacts/${id}`, body),
  remove: (id: string) => del(`/contacts/${id}`),
  startVerify: (id: string) => post<{ simulated: boolean; simulatedCode?: string }>(`/contacts/${id}/verify`),
  confirmVerify: (id: string, code: string) => post<Contact>(`/contacts/${id}/verify/confirm`, { code }),
};

export interface LocationPayload {
  lat?: number;
  lng?: number;
  areaLabel?: string;
  accuracyM?: number;
  source?: 'GPS' | 'NETWORK' | 'MANUAL';
  capturedAt?: string;
}

export const emergencyService = {
  activate: (body: { trigger: string; shareLocation: boolean; location?: LocationPayload; requestResponders?: boolean }) =>
    post<{ event: EmergencyEvent; duplicate: boolean; trackingLinkIssued?: boolean }>('/emergencies', body),
  active: () => get<EmergencyEvent | null>('/emergencies/active'),
  get: (id: string) => get<EmergencyEvent>(`/emergencies/${id}`),
  list: () => get<EventSummary[]>('/emergencies'),
  addLocation: (id: string, loc: LocationPayload) => post(`/emergencies/${id}/location`, loc),
  stopLocation: (id: string) => post<EmergencyEvent>(`/emergencies/${id}/location/stop`),
  cancel: (id: string) => post<EmergencyEvent>(`/emergencies/${id}/cancel`),
  resolve: (id: string) => post<EmergencyEvent>(`/emergencies/${id}/resolve`),
  uploadAudio: (id: string, blob: Blob, durationSec: number) => {
    const fd = new FormData();
    fd.append('audio', blob, `recording.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`);
    fd.append('durationSec', String(Math.round(durationSec)));
    return api.post(`/emergencies/${id}/audio`, fd).then((r) => r.data.data);
  },
  listAudio: () => get<{ id: string; eventId: string; mimeType: string; sizeBytes: number; durationSec: number | null; createdAt: string; retentionUntil: string }[]>('/audio'),
  audioBlob: (id: string) => api.get(`/audio/${id}`, { responseType: 'blob' }).then((r) => r.data as Blob),
  deleteAudio: (id: string) => del(`/audio/${id}`),
  track: (token: string) =>
    get<{ name: string | null; status: string; activatedAt: string; expiresAt: string; location: { lat: number | null; lng: number | null; area: string | null; isApproximate: boolean; accuracyM: number | null; capturedAt: string } | null }>(`/track/${token}`),
};

export const settingsService = {
  get: () => get<Settings>('/settings'),
  updateDevice: (body: Partial<Settings['device']>) => patch<Settings>('/settings/device', body),
  updateVoice: (body: Partial<{ enabled: boolean; phrase: string; language: string; microphoneGranted: boolean }>) => patch<Settings>('/settings/voice', body),
};

export const reportService = {
  list: () => get<Report[]>('/reports'),
  /** `idempotencyKey`: the same key on a retry returns the original result instead of creating a duplicate. */
  create: async (body: Record<string, unknown>, idempotencyKey?: string) =>
    (await api.post('/reports', body, idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined)).data
      .data as { id: string | null; referenceCode: string; accessKey: string | null; status: string; isAnonymous: boolean; createdAt: string },
  remove: (id: string) => del(`/reports/${id}`),
  lookup: (referenceCode: string, accessKey: string) =>
    post<{ referenceCode: string; category: string; status: string; createdAt: string; updatedAt: string }>('/reports/lookup', { referenceCode, accessKey }),
};

const ORG_CACHE_KEY = 'sh_org_cache';
export const orgService = {
  list: async (params: { q?: string; category?: ServiceCategory | ''; region?: string; city?: string; language?: string }) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
    const data = await get<Organization[]>('/organizations', clean);
    // Keep an offline copy of the full (unfiltered) directory for the offline safety page.
    if (!Object.keys(clean).length) localStorage.setItem(ORG_CACHE_KEY, JSON.stringify({ savedAt: new Date().toISOString(), data }));
    return data;
  },
  cached: (): { savedAt: string; data: Organization[] } | null => {
    try {
      return JSON.parse(localStorage.getItem(ORG_CACHE_KEY) ?? 'null');
    } catch {
      return null;
    }
  },
  regions: () => get<string[]>('/organizations/regions'),
  facets: () => get<{ regions: string[]; cities: string[] }>('/organizations/facets'),
  get: (id: string) => get<Organization>(`/organizations/${id}`),
};

export interface ReferralDraft {
  organizationId: string;
  message?: string;
  shareDisplayName: boolean;
  sharePhone: boolean;
  preferredContact: 'PLATFORM' | 'PHONE';
  reportId?: string;
}
export interface ReferralPreview {
  organization: { id: string; name: string; isDemo: boolean; verificationStatus: string };
  fields: { serviceCategory: ServiceCategory; displayName: string | null; phone: string | null; message: string | null; preferredContact: string; report: { referenceCode: string; category: string; incidentPeriod: string | null; region: string | null; description: string | null; includesDescription: boolean } | null };
  phoneAvailable: boolean;
  neverShared: string[];
}

export const referralService = {
  preview: (d: ReferralDraft) => post<ReferralPreview>('/referrals/preview', d),
  create: (d: ReferralDraft) => post<Referral>('/referrals', { ...d, consent: true }),
  list: () => get<Referral[]>('/referrals'),
  withdraw: (id: string) => post<Referral>(`/referrals/${id}/withdraw`),
};

export const orgPortalService = {
  profile: () => get<Organization>('/org/profile'),
  updateProfile: (body: Partial<Organization>) => patch<Organization>('/org/profile', body),
  referrals: (status?: string) => get<OrgReferral[]>('/org/referrals', status ? { status } : undefined),
  referral: (id: string) => get<OrgReferral>(`/org/referrals/${id}`),
  updateStatus: (id: string, status: string, note?: string) => patch<OrgReferral>(`/org/referrals/${id}`, { status, note }),
  staff: () => get<{ id: string; displayName: string; email: string; isActive: boolean; lastLoginAt: string | null }[]>('/org/staff'),
};

export const assistantService = {
  info: () => get<{ provider: 'curated' | 'anthropic' }>('/assistant'),
  chat: (messages: ChatTurn[], language: string) =>
    post<{ reply: string; suggestions: { labelKey: string; to: string }[]; crisis: boolean; source: 'curated' | 'ai'; fallback?: boolean }>(
      '/assistant/chat',
      { messages: messages.map((m) => ({ role: m.role, content: m.content })), language },
    ),
};

export const simulatorService = {
  ussd: (text: string) => post<{ response: string; simulated: true }>('/simulator/ussd', { text }),
  sms: (text: string) => post<{ reply: string; replyStatus: string; simulated: true }>('/simulator/sms', { text }),
  ivr: (digits: string) => post<{ say: string; gather: boolean; simulated: true }>('/simulator/ivr', { digits }),
};

export const systemService = { status: () => get<SystemStatus>('/system/status') };

export const publicReportService = {
  create: async (body: Record<string, unknown>, idempotencyKey?: string) =>
    (await api.post('/public/reports', body, idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined)).data
      .data as { referenceCode: string; accessKey: string; status: string; createdAt: string },
  lookup: (referenceCode: string, accessKey: string) =>
    post<{ referenceCode: string; category: string; status: string; createdAt: string; updatedAt: string }>('/public/reports/lookup', { referenceCode, accessKey }),
  withdraw: (referenceCode: string, accessKey: string) => post('/public/reports/withdraw', { referenceCode, accessKey }),
};

export const safetyPlanService = {
  get: () => get<{ plan: SafetyPlanContent; updatedAt: string | null }>('/safety-plan'),
  save: (plan: SafetyPlanContent) => api.put('/safety-plan', plan).then((r) => r.data.data as { plan: SafetyPlanContent; updatedAt: string }),
  remove: () => del('/safety-plan'),
};

export const responderService = {
  apply: (body: Record<string, unknown>) => post<{ userId: string; status: string }>('/responders/apply', body),
  me: () => get<ResponderProfile>('/responder/me'),
  update: (body: Partial<Pick<ResponderProfile, 'serviceAreas' | 'languages' | 'availabilityNotes'>>) => patch<ResponderProfile>('/responder/me', body),
  availability: (body: { available: boolean; hours?: number; lat?: number; lng?: number }) => post<ResponderProfile>('/responder/availability', body),
  assignments: () => get<ResponderAssignment[]>('/responder/assignments'),
  assignment: (id: string) => get<AssignmentDetail>(`/responder/assignments/${id}`),
  respond: (id: string, decision: 'ACCEPT' | 'DECLINE') => post<{ status: string }>(`/responder/assignments/${id}/respond`, { decision }),
  setStatus: (id: string, status: string) => patch<{ status: string }>(`/responder/assignments/${id}/status`, { status }),
};

export const adminService = {
  overview: () => get<Record<string, unknown>>('/admin/overview'),
  analytics: () => get<Record<string, unknown>>('/admin/analytics'),
  users: (params: { q?: string; role?: string; page: number }) => get<Paged<Record<string, unknown>>>('/admin/users', { ...params, pageSize: 25 }),
  setActive: (id: string, isActive: boolean, reason: string) => patch(`/admin/users/${id}/active`, { isActive, reason }),
  createStaff: (body: Record<string, unknown>) => post('/admin/users', body),
  orgs: () => get<(Organization & { referralCount: number; staffCount: number })[]>('/admin/organizations'),
  createOrg: (body: Record<string, unknown>) => post<Organization>('/admin/organizations', body),
  setVerification: (id: string, status: string, reason?: string) => patch<Organization>(`/admin/organizations/${id}/verification`, { status, reason }),
  referrals: (page = 1) => get<Paged<Record<string, unknown>>>('/admin/referrals', { page, pageSize: 25 }),
  emergencies: (page = 1) => get<Paged<Record<string, unknown>>>('/admin/emergencies', { page, pageSize: 25 }),
  reports: (page = 1) => get<Paged<Record<string, unknown>>>('/admin/reports', { page, pageSize: 25 }),
  systemHealth: () => get<Record<string, unknown>>('/admin/system-health'),
  responders: (page = 1, status?: string) =>
    get<Paged<ResponderProfile & { applicant: { email: string; displayName: string; isActive: boolean } }>>('/admin/responders', { page, pageSize: 25, ...(status ? { status } : {}) }),
  responder: (id: string) => get<ResponderProfile & { applicant: { email: string; displayName: string }; qualifications: string | null; reviewedAt: string | null; decisionReason: string | null }>(`/admin/responders/${id}`),
  reviewResponder: (id: string, body: { action: string; reason: string; trainingStatus?: string }) => post(`/admin/responders/${id}/review`, body),
  callbacks: (page = 1) =>
    get<Paged<{ id: string; phoneMasked: string; language: string; topic: string; channel: string; status: string; isSimulated: boolean; createdAt: string }>>('/admin/callbacks', { page, pageSize: 25 }),
  revealCallback: (id: string) => post<{ phone: string }>(`/admin/callbacks/${id}/reveal`),
  updateCallback: (id: string, status: string) => patch(`/admin/callbacks/${id}`, { status }),
  viewReport: (id: string, reason: string) => post<Record<string, unknown>>(`/admin/reports/${id}/view`, { reason }),
  reportStatus: (id: string, status: string) => patch(`/admin/reports/${id}/status`, { status }),
  auditLogs: (page: number, action?: string) =>
    get<{ items: Record<string, unknown>[]; total: number }>('/admin/audit-logs', { page, pageSize: 25, ...(action ? { action } : {}) }),
};
