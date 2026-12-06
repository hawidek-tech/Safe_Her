export type Role = 'SURVIVOR' | 'ORG_STAFF' | 'ADMIN' | 'RESPONDER_APPLICANT' | 'VERIFIED_VOLUNTEER' | 'SUPPORT_WORKER';
export const RESPONDER_ROLES: Role[] = ['RESPONDER_APPLICANT', 'VERIFIED_VOLUNTEER', 'SUPPORT_WORKER'];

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
export type Trigger = 'BUTTON' | 'RAPID_PRESS' | 'VOICE' | 'SMS' | 'USSD' | 'SHORTCUT' | 'IVR';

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
  lastLocation: { coords: string | null; area: string | null; isApproximate: boolean; accuracyM: number | null; source: string; capturedAt: string } | null;
  notifications: NotificationAttempt[];
  responderAssist: boolean;
  responders: {
    offered: number;
    assigned: { id: string; status: string; firstName: string; type: 'VOLUNTEER' | 'SUPPORT_WORKER'; organization: string | null; isSimulated: boolean; respondedAt: string | null }[];
  };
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
    responderAssistEnabled: boolean;
  };
  voice: { enabled: boolean; phrase: string | null; language: string; microphoneGranted: boolean; lastActivatedAt: string | null };
  providers: Record<Channel, { provider: string; simulated: boolean }>;
}

export type ReportCategory =
  | 'DOMESTIC_VIOLENCE' | 'SEXUAL_VIOLENCE' | 'HARASSMENT' | 'CHILD_ABUSE' | 'TRAFFICKING' | 'PSYCHOLOGICAL_ABUSE' | 'ECONOMIC_ABUSE'
  | 'DIGITAL_VIOLENCE' | 'FORCED_CHILD_MARRIAGE' | 'OTHER';
export const REPORT_CATEGORIES: ReportCategory[] = [
  'DOMESTIC_VIOLENCE', 'SEXUAL_VIOLENCE', 'HARASSMENT', 'CHILD_ABUSE', 'TRAFFICKING', 'PSYCHOLOGICAL_ABUSE', 'ECONOMIC_ABUSE',
  'DIGITAL_VIOLENCE', 'FORCED_CHILD_MARRIAGE', 'OTHER',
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

export type ServiceCategory = 'HEALTHCARE' | 'LEGAL' | 'COUNSELLING' | 'SHELTER' | 'CRISIS_CENTRE' | 'SOCIAL_SUPPORT' | 'EMERGENCY' | 'GBV_ORGANIZATION';
export const SERVICE_CATEGORIES: ServiceCategory[] = ['HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY', 'GBV_ORGANIZATION'];

export interface Organization {
  id: string;
  name: string;
  category: ServiceCategory;
  description: string;
  region: string;
  city: string;
  address: string | null;
  addressPublic: boolean;
  latitude: number | null;
  longitude: number | null;
  accessibilityInfo: string | null;
  hoursVerified: boolean;
  lastVerifiedAt: string | null;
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

export interface SystemStatus {
  mode: 'demo' | 'production';
  simulated: { sms: boolean; push: boolean; voice: boolean; ivr: boolean; dispatch: boolean };
  simulatorEnabled: boolean;
  assistant: 'curated' | 'anthropic';
  /** false when the server has no persistent storage: audio recording is unavailable. */
  audioAvailable?: boolean;
}

export type ResponderStatus = 'APPLIED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'REVOKED';
export type TrainingStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export interface ResponderProfile {
  id: string;
  type: 'VOLUNTEER' | 'SUPPORT_WORKER';
  status: ResponderStatus;
  organization: { id: string; name: string; isDemo: boolean } | null;
  trainingStatus: TrainingStatus;
  trainingCompletedAt: string | null;
  serviceAreas: string[];
  languages: string[];
  availabilityNotes: string | null;
  identityVerified: boolean;
  verificationExpiresAt: string | null;
  decisionReason: string | null;
  isAvailable: boolean;
  availableUntil: string | null;
  createdAt: string;
}
export type AssignmentStatus = 'OFFERED' | 'ACCEPTED' | 'DECLINED' | 'EN_ROUTE' | 'SUPPORTING' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';
export interface ResponderAssignment {
  id: string;
  status: AssignmentStatus;
  distanceKm: number | null;
  language: string;
  isSimulated: boolean;
  offeredAt: string;
  respondedAt: string | null;
  closedAt: string | null;
  expiresAt: string | null;
}
export interface AssignmentDetail {
  id: string;
  status: AssignmentStatus;
  alias: string | null;
  language: string;
  activatedAt: string;
  eventStatus: EmergencyStatus;
  location: { coords: string | null; area: string | null; isApproximate: boolean; accuracyM: number | null; capturedAt: string } | null;
  distanceKm: number | null;
  isSimulated: boolean;
}
export interface SafetyPlanContent {
  safePlaces: string[];
  importantDocuments: string[];
  codeWord: string;
  communication: string;
  emergencySteps: string;
  followUp: string;
  notes: string;
}
export interface Paged<T> {
  items: T[];
  total: number;
}
