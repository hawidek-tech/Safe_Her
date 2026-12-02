/**
 * Provider-neutral notification adapter contract.
 *
 * Status semantics (never collapse these):
 *  - ACCEPTED : the provider accepted the request for processing.
 *  - SENT     : the provider confirms it handed the message to the carrier/device service.
 *  - DELIVERED: a delivery receipt confirmed the handset received it. Only set from a receipt.
 *  - FAILED   : the provider rejected it, or a receipt reported failure.
 */
export interface SendResult {
  status: 'ACCEPTED' | 'SENT' | 'FAILED';
  providerMessageId?: string;
  error?: string;
}

export interface DeliveryReceipt {
  providerMessageId: string;
  status: 'SENT' | 'DELIVERED' | 'FAILED';
  error?: string;
}

export type ReceiptHandler = (receipt: DeliveryReceipt) => Promise<void>;

export interface NotificationAdapter {
  /** Provider identifier stored on each NotificationAttempt. */
  readonly name: string;
  /** TRUE when no real message leaves the system. Shown to users in the UI. */
  readonly simulated: boolean;
  send(to: string, message: string): Promise<SendResult>;
}
