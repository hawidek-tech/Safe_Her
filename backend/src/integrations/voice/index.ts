import { randomToken } from '../../utils/crypto.js';
import type { NotificationAdapter, SendResult } from '../types.js';

/**
 * Voice-call alerts (text-to-speech call to the contact). No real provider is wired up.
 * A production adapter (e.g. Africa's Talking Voice, Twilio Programmable Voice) would
 * implement NotificationAdapter and report ANSWERED/NO_ANSWER via a callback that maps
 * to DELIVERED/FAILED. Until then this adapter is explicitly simulated.
 */
export class SimulatedVoiceAdapter implements NotificationAdapter {
  readonly name = 'simulated-voice';
  readonly simulated = true;
  async send(): Promise<SendResult> {
    return { status: 'ACCEPTED', providerMessageId: `sim-voice-${randomToken(9)}` };
  }
}

export const voiceAdapter: NotificationAdapter = new SimulatedVoiceAdapter();
