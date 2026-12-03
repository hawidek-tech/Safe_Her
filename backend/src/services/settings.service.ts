import { prisma } from '../db/prisma.js';
import { ApiError } from '../utils/http.js';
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

/**
 * Each field is updated independently: saving a phrase, changing the language and toggling
 * activation never change each other — except that removing the phrase also turns activation
 * off, because there is nothing left to listen for.
 * The phrase arrives already validated and normalised (voiceSettingsSchema) and is stored
 * encrypted (AES-256-GCM); it is lower-cased because matching is case-insensitive.
 */
export async function updateVoiceSettings(
  userId: string,
  data: { enabled?: boolean; phrase?: string; language?: string; microphoneGranted?: boolean },
) {
  const before = await prisma.voiceTriggerSettings.upsert({ where: { userId }, create: { userId }, update: {} });
  const removingPhrase = data.phrase === '';
  const hasPhraseAfter = data.phrase !== undefined ? !removingPhrase : !!before.phraseEnc;
  if (data.enabled === true && !hasPhraseAfter) {
    throw ApiError.badRequest('Some fields need attention', [
      { path: 'enabled', message: 'Save a SafeWord of at least two words before turning on voice activation' },
    ]);
  }
  const enabled = removingPhrase ? false : data.enabled;
  await prisma.voiceTriggerSettings.update({
    where: { userId },
    data: {
      enabled,
      language: data.language,
      microphoneGranted: data.microphoneGranted,
      ...(data.phrase !== undefined ? { phraseEnc: removingPhrase ? null : encrypt(data.phrase.toLowerCase()) } : {}),
    },
  });
  if (enabled !== undefined && enabled !== before.enabled) {
    await recordConsent(userId, 'VOICE_ACTIVATION', enabled);
  }
  return getSettings(userId);
}

export async function markVoiceActivated(userId: string) {
  await prisma.voiceTriggerSettings.update({ where: { userId }, data: { lastActivatedAt: new Date() } });
}
