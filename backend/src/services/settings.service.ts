import { prisma } from '../db/prisma.js';
import { decryptOpt, encrypt } from '../utils/crypto.js';
import { recordConsent } from './consent.service.js';
import { notificationProviders } from './notification.service.js';

export async function getSettings(userId: string) {
  const [device, voice] = await Promise.all([
    prisma.deviceSettings.upsert({ where: { userId }, create: { userId }, update: {} }),
    prisma.voiceTriggerSettings.upsert({ where: { userId }, create: { userId }, update: {} }),
  ]);
  return {
    device: {
      locationSharingMode: device.locationSharingMode,
      rapidPressEnabled: device.rapidPressEnabled,
      holdToActivateMs: device.holdToActivateMs,
      cancelWindowSeconds: device.cancelWindowSeconds,
      audioRecordingAllowed: device.audioRecordingAllowed,
      shareNameInAlerts: device.shareNameInAlerts,
      highContrast: device.highContrast,
      textScale: device.textScale,
      reducedMotion: device.reducedMotion,
      readAloud: device.readAloud,
      responderAssistEnabled: device.responderAssistEnabled,
    },
    voice: {
      enabled: voice.enabled,
      phrase: decryptOpt(voice.phraseEnc),
      language: voice.language,
      microphoneGranted: voice.microphoneGranted,
      lastActivatedAt: voice.lastActivatedAt,
    },
    providers: notificationProviders(),
  };
}

export type DeviceSettingsInput = Partial<Awaited<ReturnType<typeof getSettings>>['device']>;

export async function updateDeviceSettings(userId: string, data: DeviceSettingsInput) {
  const before = await prisma.deviceSettings.upsert({ where: { userId }, create: { userId }, update: {} });
  await prisma.deviceSettings.update({ where: { userId }, data });
  if (data.audioRecordingAllowed !== undefined && data.audioRecordingAllowed !== before.audioRecordingAllowed) {
    await recordConsent(userId, 'AUDIO_RECORDING', data.audioRecordingAllowed);
  }
  if (data.responderAssistEnabled !== undefined && data.responderAssistEnabled !== before.responderAssistEnabled) {
    await recordConsent(userId, 'RESPONDER_ASSIST', data.responderAssistEnabled);
  }
  return getSettings(userId);
}

export async function updateVoiceSettings(
  userId: string,
  data: { enabled?: boolean; phrase?: string; language?: string; microphoneGranted?: boolean },
) {
  const before = await prisma.voiceTriggerSettings.upsert({ where: { userId }, create: { userId }, update: {} });
  await prisma.voiceTriggerSettings.update({
    where: { userId },
    data: {
      enabled: data.enabled,
      language: data.language,
      microphoneGranted: data.microphoneGranted,
      ...(data.phrase !== undefined ? { phraseEnc: data.phrase ? encrypt(data.phrase.trim().toLowerCase()) : null } : {}),
    },
  });
  if (data.enabled !== undefined && data.enabled !== before.enabled) {
    await recordConsent(userId, 'VOICE_ACTIVATION', data.enabled);
  }
  return getSettings(userId);
}

export async function markVoiceActivated(userId: string) {
  await prisma.voiceTriggerSettings.update({ where: { userId }, data: { lastActivatedAt: new Date() } });
}
