import { api, del, get, patch, post } from './api';
import type {
  ChatTurn, Contact, EmergencyEvent, EventSummary, Organization, OrgReferral, Referral, Report, ServiceCategory, Settings, User,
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
  lat: number;
  lng: number;
  accuracyM?: number;
  source?: 'GPS' | 'NETWORK' | 'MANUAL';
  capturedAt?: string;
}

export const emergencyService = {
  activate: (body: { trigger: string; shareLocation: boolean; location?: LocationPayload }) =>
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
  track: (token: string) => get<{ name: string | null; status: string; activatedAt: string; expiresAt: string; location: { lat: number; lng: number; accuracyM: number | null; capturedAt: string } | null }>(`/track/${token}`),
};

export const settingsService = {
  get: () => get<Settings>('/settings'),
  updateDevice: (body: Partial<Settings['device']>) => patch<Settings>('/settings/device', body),
  updateVoice: (body: Partial<{ enabled: boolean; phrase: string; language: string; microphoneGranted: boolean }>) => patch<Settings>('/settings/voice', body),
};

export const reportService = {
  list: () => get<Report[]>('/reports'),
  create: (body: Record<string, unknown>) =>
    post<{ id: string | null; referenceCode: string; accessKey: string | null; status: string; isAnonymous: boolean; createdAt: string }>('/reports', body),
  remove: (id: string) => del(`/reports/${id}`),
  lookup: (referenceCode: string, accessKey: string) =>
    post<{ referenceCode: string; category: string; status: string; createdAt: string; updatedAt: string }>('/reports/lookup', { referenceCode, accessKey }),
};

const ORG_CACHE_KEY = 'sh_org_cache';
export const orgService = {
  list: async (params: { q?: string; category?: ServiceCategory | ''; region?: string }) => {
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
  fields: { serviceCategory: ServiceCategory; displayName: string | null; phone: string | null; message: string | null; preferredContact: string; report: { referenceCode: string; category: string; includesDescription: boolean } | null };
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
};

export const adminService = {
  overview: () => get<Record<string, unknown>>('/admin/overview'),
  analytics: () => get<Record<string, unknown>>('/admin/analytics'),
  users: (params?: { q?: string; role?: string }) => get<Record<string, unknown>[]>('/admin/users', params),
  setActive: (id: string, isActive: boolean, reason: string) => patch(`/admin/users/${id}/active`, { isActive, reason }),
  createStaff: (body: Record<string, unknown>) => post('/admin/users', body),
  orgs: () => get<(Organization & { referralCount: number; staffCount: number })[]>('/admin/organizations'),
  createOrg: (body: Record<string, unknown>) => post<Organization>('/admin/organizations', body),
  setVerification: (id: string, status: string, reason?: string) => patch<Organization>(`/admin/organizations/${id}/verification`, { status, reason }),
  referrals: () => get<Record<string, unknown>[]>('/admin/referrals'),
  emergencies: (status?: string) => get<Record<string, unknown>[]>('/admin/emergencies', status ? { status } : undefined),
  reports: () => get<Record<string, unknown>[]>('/admin/reports'),
  viewReport: (id: string, reason: string) => post<Record<string, unknown>>(`/admin/reports/${id}/view`, { reason }),
  reportStatus: (id: string, status: string) => patch(`/admin/reports/${id}/status`, { status }),
  auditLogs: (page: number, action?: string) =>
    get<{ items: Record<string, unknown>[]; total: number }>('/admin/audit-logs', { page, pageSize: 25, ...(action ? { action } : {}) }),
};
