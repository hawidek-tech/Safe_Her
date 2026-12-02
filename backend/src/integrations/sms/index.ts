import { env, isTest } from '../../config/env.js';
import { randomToken } from '../../utils/crypto.js';
import type { NotificationAdapter, ReceiptHandler, SendResult } from '../types.js';

let receiptHandler: ReceiptHandler | null = null;
/** The notification service registers here so simulated receipts follow the same path as real ones. */
export function onSimulatedReceipt(handler: ReceiptHandler) {
  receiptHandler = handler;
}

/**
 * SIMULATED SMS adapter. No SMS is sent. Used when SMS_PROVIDER=simulated.
 * It emits a simulated delivery receipt after a short delay through the same handler real
 * delivery-report webhooks use, so the UI can demonstrate the full status lifecycle.
 * Test hook: numbers ending in "0000" simulate a carrier failure.
 */
export class SimulatedSmsAdapter implements NotificationAdapter {
  readonly name = 'simulated-sms';
  readonly simulated = true;
  async send(to: string): Promise<SendResult> {
    const id = `sim-${randomToken(9)}`;
    const willFail = to.endsWith('0000');
    const delay = isTest ? 20 : 1500 + Math.random() * 1500;
    setTimeout(() => {
      receiptHandler?.({
        providerMessageId: id,
        status: willFail ? 'FAILED' : 'DELIVERED',
        error: willFail ? 'Simulated: handset unreachable' : undefined,
      }).catch((e) => console.error('[sms-sim] receipt error', e?.message));
    }, delay);
    return { status: 'ACCEPTED', providerMessageId: id };
  }
}

/**
 * Africa's Talking SMS adapter (https://developers.africastalking.com/docs/sms/sending).
 * NOT tested against the live API in this repository – requires a funded account,
 * an approved sender ID for Ethiopia, and the delivery-report callback configured to
 * POST {PUBLIC_API_URL}/api/gateways/sms/delivery with header X-Gateway-Key.
 */
export class AfricasTalkingSmsAdapter implements NotificationAdapter {
  readonly name = 'africastalking-sms';
  readonly simulated = false;
  async send(to: string, message: string): Promise<SendResult> {
    if (!env.AT_USERNAME || !env.AT_API_KEY) return { status: 'FAILED', error: 'SMS provider not configured' };
    const body = new URLSearchParams({ username: env.AT_USERNAME, to, message });
    if (env.AT_SENDER_ID) body.set('from', env.AT_SENDER_ID);
    try {
      const res = await fetch('https://api.africastalking.com/version1/messaging', {
        method: 'POST',
        headers: { apiKey: env.AT_API_KEY, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return { status: 'FAILED', error: `Provider HTTP ${res.status}` };
      const json = (await res.json()) as {
        SMSMessageData?: { Recipients?: { status: string; statusCode: number; messageId: string }[] };
      };
      const r = json.SMSMessageData?.Recipients?.[0];
      if (!r) return { status: 'FAILED', error: 'No recipient result' };
      // 100 = Processed, 101 = Sent, 102 = Queued. Anything else is a failure.
      if (r.statusCode === 101) return { status: 'SENT', providerMessageId: r.messageId };
      if (r.statusCode === 100 || r.statusCode === 102) return { status: 'ACCEPTED', providerMessageId: r.messageId };
      return { status: 'FAILED', providerMessageId: r.messageId, error: r.status };
    } catch (e) {
      return { status: 'FAILED', error: e instanceof Error ? e.message : 'Network error' };
    }
  }
}

export const smsAdapter: NotificationAdapter =
  env.SMS_PROVIDER === 'africastalking' ? new AfricasTalkingSmsAdapter() : new SimulatedSmsAdapter();
