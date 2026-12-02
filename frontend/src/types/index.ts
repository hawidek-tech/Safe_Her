export type Role = 'SURVIVOR' | 'ORG_STAFF' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  displayName: string;
  phoneMasked: string | null;
  hasPhone: boolean;
  preferredLanguage: 'en' | 'am' | 'om' | 'ti';
  role: Role;
  permissions: string[];
  organization: { id: string; name: string; isDemo: boolean; verificationStatus: string } | null;
  createdAt: string;
}

export type Channel = 'SMS' | 'PUSH' | 'VOICE';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  phoneMasked: string;
  relationship: string | null;
  channels: Channel[];
  canReceiveLocation: boolean;
  isActive: boolean;
  verified: boolean;
  hasDevice: boolean;
  createdAt: string;
}

export type EmergencyStatus = 'ACTIVATED' | 'PROCESSING' | 'NOTIFICATION_SENT' | 'DELIVERED' | 'FAILED' | 'CANCELLED' | 'RESOLVED';
export type AttemptStatus = 'QUEUED' | 'ACCEPTED' | 'SENT' | 'DELIVERED' | 'FAILED';
export type Trigger = 'BUTTON' | 'RAPID_PRESS' | 'VOICE' | 'SMS' | 'USSD' | 'SHORTCUT';

export interface NotificationAttempt {
  id: string;
  contactName: string;
  channel: Channel;
  purpose: 'ALERT' | 'CANCEL' | 'RESOLVE';
  status: AttemptStatus;
  isSimulated: boolean;
  error: string | null;
  queuedAt: string;
  acceptedAt: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
}

export interface EmergencyEvent {
  id: string;
  status: EmergencyStatus;
  trigger: Trigger;
  isSimulated: boolean;
  locationShared: boolean;
  shareExpiresAt: string | null;
  activatedAt: string;
  cancelledAt: string | null;
  resolvedAt: string | null;
  lastLocation: { coords: string; accuracyM: number | null; source: string; capturedAt: string } | null;
  notifications: NotificationAttempt[];
  audio: { id: string; mimeType: string; sizeBytes: number; durationSec: number | null; createdAt: string; retentionUntil: string }[];
}

export interface EventSummary {
  id: string;
  status: EmergencyStatus;
  trigger: Trigger;
  isSimulated: boolean;
  locationShared: boolean;
  activatedAt: string;
  cancelledAt: string | null;
  resolvedAt: string | null;
  notificationCount: number;
}

export interface Settings {
  device: {
    locationSharingMode: 'ASK' | 'ALWAYS' | 'NEVER';
    rapidPressEnabled: boolean;
    holdToActivateMs: number;
    cancelWindowSeconds: number;
    audioRecordingAllowed: boolean;
    shareNameInAlerts: boolean;
    highContrast: boolean;
    textScale: number;
    reducedMotion: boolean;
    readAloud: boolean;
  };
  voice: { enabled: boolean; phrase: string | null; language: string; microphoneGranted: boolean; lastActivatedAt: string | null };
  providers: Record<Channel, { provider: string; simulated: boolean }>;
}

export type ReportCategory =
  | 'DOMESTIC_VIOLENCE' | 'SEXUAL_VIOLENCE' | 'HARASSMENT' | 'CHILD_ABUSE' | 'TRAFFICKING' | 'PSYCHOLOGICAL_ABUSE' | 'ECONOMIC_ABUSE' | 'OTHER';
export const REPORT_CATEGORIES: ReportCategory[] = [
  'DOMESTIC_VIOLENCE', 'SEXUAL_VIOLENCE', 'HARASSMENT', 'CHILD_ABUSE', 'TRAFFICKING', 'PSYCHOLOGICAL_ABUSE', 'ECONOMIC_ABUSE', 'OTHER',
];
export type ReportStatus = 'RECEIVED' | 'UNDER_REVIEW' | 'SUPPORT_OFFERED' | 'CLOSED';

export interface Report {
  id: string;
  referenceCode: string;
  category: ReportCategory;
  description: string | null;
  incidentPeriod: string | null;
  region: string | null;
  isAnonymous: boolean;
  wantsFollowUp: boolean;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export type ServiceCategory = 'HEALTHCARE' | 'LEGAL' | 'COUNSELLING' | 'SHELTER' | 'CRISIS_CENTRE' | 'SOCIAL_SUPPORT' | 'EMERGENCY';
export const SERVICE_CATEGORIES: ServiceCategory[] = ['HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY'];

export interface Organization {
  id: string;
  name: string;
  category: ServiceCategory;
  description: string;
  region: string;
  city: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  operatingHours: string;
  languages: string[];
  verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'SUSPENDED';
  isDemo: boolean;
  acceptsReferrals: boolean;
  updatedAt: string;
}

export type ReferralStatus = 'SUBMITTED' | 'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'DECLINED' | 'WITHDRAWN';

export interface ReferralUpdate {
  status: ReferralStatus;
  note: string | null;
  actorRole: Role;
  createdAt: string;
}

export interface Referral {
  id: string;
  status: ReferralStatus;
  serviceCategory: ServiceCategory;
  organization: { id: string; name: string; isDemo: boolean; phone: string | null };
  shared: { displayName: boolean; phone: boolean; message: string | null; reportReference: string | null };
  preferredContact: 'PLATFORM' | 'PHONE';
  updates: ReferralUpdate[];
  createdAt: string;
  updatedAt: string;
}

export interface OrgReferral {
  id: string;
  caseCode: string;
  status: ReferralStatus;
  serviceCategory: ServiceCategory;
  preferredContact: 'PLATFORM' | 'PHONE';
  createdAt: string;
  updatedAt: string;
  shared?: {
    displayName: string | null;
    phone: string | null;
    message: string | null;
    report: { referenceCode: string; category: ReportCategory; incidentPeriod: string | null; region: string | null; description: string | null } | null;
  };
  updates?: ReferralUpdate[];
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  suggestions?: { labelKey: string; to: string }[];
  source?: 'curated' | 'ai';
  fallback?: boolean;
  crisis?: boolean;
}
