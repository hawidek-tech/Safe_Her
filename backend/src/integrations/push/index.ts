import { env } from '../../config/env.js';
import { randomToken } from '../../utils/crypto.js';
import type { NotificationAdapter, SendResult } from '../types.js';

/**
 * Push notifications intentionally carry a generic preview ("SafeHer: open the app")
 * so lock screens never reveal that an emergency or GBV context exists.
 * Push providers (FCM/APNs) only confirm *acceptance*; they do not provide handset
 * delivery receipts, so push attempts never reach DELIVERED from the provider alone.
 */
export class SimulatedPushAdapter implements NotificationAdapter {
  readonly name = 'simulated-push';
  readonly simulated = true;
  async send(to: string): Promise<SendResult> {
    if (!to) return { status: 'FAILED', error: 'Contact has no registered device' };
    return { status: 'ACCEPTED', providerMessageId: `sim-push-${randomToken(9)}` };
  }
}

/**
 * Firebase Cloud Messaging HTTP v1 adapter. Untested against live FCM here.
 * Production: obtain the OAuth access token from a service account (google-auth-library)
 * rather than the static FCM_ACCESS_TOKEN env var used for local trials.
 * iOS devices: either route through FCM's APNs bridge, or add an APNs adapter
 * (token-based auth, .p8 key) implementing the same NotificationAdapter interface.
 */
export class FcmPushAdapter implements NotificationAdapter {
  readonly name = 'fcm';
  readonly simulated = false;
  async send(deviceToken: string): Promise<SendResult> {
    if (!env.FCM_PROJECT_ID || !env.FCM_ACCESS_TOKEN) return { status: 'FAILED', error: 'Push provider not configured' };
    if (!deviceToken) return { status: 'FAILED', error: 'Contact has no registered device' };
    try {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${env.FCM_PROJECT_ID}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.FCM_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: deviceToken,
            notification: { title: 'SafeHer', body: 'Someone you support needs you. Open the app.' },
            android: { priority: 'high' },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return { status: 'FAILED', error: `FCM HTTP ${res.status}` };
      const json = (await res.json()) as { name?: string };
      return { status: 'ACCEPTED', providerMessageId: json.name };
    } catch (e) {
      return { status: 'FAILED', error: e instanceof Error ? e.message : 'Network error' };
    }
  }
}

export const pushAdapter: NotificationAdapter = env.PUSH_PROVIDER === 'fcm' ? new FcmPushAdapter() : new SimulatedPushAdapter();
