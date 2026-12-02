import type { ContactChannel, EmergencyContact, EmergencyStatus, NotificationStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { decrypt } from '../utils/crypto.js';
import { onSimulatedReceipt, smsAdapter } from '../integrations/sms/index.js';
import { pushAdapter } from '../integrations/push/index.js';
import { voiceAdapter } from '../integrations/voice/index.js';
import type { DeliveryReceipt, NotificationAdapter } from '../integrations/types.js';
import { emitToAdmins, emitToUser } from '../realtime/socket.js';

const adapters: Record<ContactChannel, NotificationAdapter> = {
  SMS: smsAdapter,
  PUSH: pushAdapter,
  VOICE: voiceAdapter,
};

export const TERMINAL: EmergencyStatus[] = ['CANCELLED', 'RESOLVED'];

/** Sends one message to one contact over one channel and records every state transition. */
async function attempt(eventId: string, contact: EmergencyContact, channel: ContactChannel, message: string, purpose: string) {
  const adapter = adapters[channel];
  const row = await prisma.notificationAttempt.create({
    data: { eventId, contactId: contact.id, channel, purpose, provider: adapter.name, isSimulated: adapter.simulated, status: 'QUEUED' },
  });
  const target = channel === 'PUSH' ? (contact.pushToken ?? '') : decrypt(contact.phoneEnc);
  let result;
  try {
    result = await adapter.send(target, message);
  } catch (e) {
    result = { status: 'FAILED' as const, error: e instanceof Error ? e.message : 'Adapter error' };
  }
  const now = new Date();
  await prisma.notificationAttempt.update({
    where: { id: row.id },
    data: {
      status: result.status,
      providerMessageId: result.providerMessageId ?? null,
      errorMessage: result.error?.slice(0, 255) ?? null,
      acceptedAt: result.status !== 'FAILED' ? now : null,
      sentAt: result.status === 'SENT' ? now : null,
      failedAt: result.status === 'FAILED' ? now : null,
    },
  });
  return result.status;
}

/**
 * Fan-out to every active contact on each of their configured channels.
 * Each send is isolated so one failure never prevents the others.
 */
export async function notifyContacts(eventId: string, userId: string, buildMessage: (c: EmergencyContact) => string, purpose: 'ALERT' | 'CANCEL' | 'RESOLVE', onlyContactIds?: string[]) {
  const contacts = await prisma.emergencyContact.findMany({
    where: { userId, isActive: true, ...(onlyContactIds ? { id: { in: onlyContactIds } } : {}) },
  });
  const jobs: Promise<NotificationStatus | 'FAILED'>[] = [];
  for (const c of contacts) {
    const channels = (c.channels as ContactChannel[]).length ? (c.channels as ContactChannel[]) : ['SMS' as const];
    for (const ch of channels) jobs.push(attempt(eventId, c, ch, buildMessage(c), purpose).catch(() => 'FAILED' as const));
  }
  return Promise.all(jobs);
}

/** Derive the event status from ALERT attempt statuses. Never overrides cancelled/resolved. */
export async function recomputeEventStatus(eventId: string) {
  const event = await prisma.emergencyEvent.findUnique({
    where: { id: eventId },
    include: { notifications: { where: { purpose: 'ALERT' } } },
  });
  if (!event || TERMINAL.includes(event.status)) return event;
  const statuses = event.notifications.map((n) => n.status);
  let next: EmergencyStatus = event.status;
  if (statuses.length === 0) next = 'FAILED';
  else if (statuses.includes('DELIVERED')) next = 'DELIVERED';
  else if (statuses.some((s) => s === 'ACCEPTED' || s === 'SENT')) next = 'NOTIFICATION_SENT';
  else if (statuses.every((s) => s === 'FAILED')) next = 'FAILED';
  else next = 'PROCESSING';
  if (next !== event.status) {
    await prisma.emergencyEvent.update({ where: { id: eventId }, data: { status: next } });
  }
  emitToUser(event.userId, 'emergency:update', { id: eventId, status: next });
  emitToAdmins('emergency:update', { id: eventId, status: next });
  return { ...event, status: next };
}

/** Handles delivery receipts from real webhooks AND the simulated adapter. */
export async function handleDeliveryReceipt(receipt: DeliveryReceipt) {
  const row = await prisma.notificationAttempt.findUnique({ where: { providerMessageId: receipt.providerMessageId } });
  if (!row) return false;
  if (row.status === 'DELIVERED' || row.status === 'FAILED') return true; // idempotent
  const now = new Date();
  await prisma.notificationAttempt.update({
    where: { id: row.id },
    data: {
      status: receipt.status,
      sentAt: receipt.status !== 'FAILED' ? (row.sentAt ?? now) : row.sentAt,
      deliveredAt: receipt.status === 'DELIVERED' ? now : null,
      failedAt: receipt.status === 'FAILED' ? now : null,
      errorMessage: receipt.error?.slice(0, 255) ?? row.errorMessage,
    },
  });
  await recomputeEventStatus(row.eventId);
  return true;
}

onSimulatedReceipt(async (r) => {
  await handleDeliveryReceipt(r);
});

export const notificationProviders = () => ({
  SMS: { provider: smsAdapter.name, simulated: smsAdapter.simulated },
  PUSH: { provider: pushAdapter.name, simulated: pushAdapter.simulated },
  VOICE: { provider: voiceAdapter.name, simulated: voiceAdapter.simulated },
});
