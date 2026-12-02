import type { Request, Response } from 'express';
import { ok } from '../utils/http.js';
import { prisma } from '../db/prisma.js';
import { decryptOpt } from '../utils/crypto.js';
import { handleInboundSms, handleUssd } from '../services/featurePhone.service.js';
import { handleDeliveryReceipt } from '../services/notification.service.js';

/** USSD callback: plain-text response as aggregators expect. */
export async function ussd(req: Request, res: Response) {
  const out = await handleUssd(req.body);
  res.type('text/plain').send(out);
}

export async function smsInbound(req: Request, res: Response) {
  const result = await handleInboundSms(req.body);
  return ok(res, { replyStatus: result.replyStatus });
}

/** Delivery reports (Africa's Talking: id, status = Success | Sent | Buffered | Rejected | Failed). */
export async function smsDelivery(req: Request, res: Response) {
  const s = String(req.body.status).toLowerCase();
  const status = s === 'success' ? 'DELIVERED' : s === 'rejected' || s === 'failed' ? 'FAILED' : 'SENT';
  const found = await handleDeliveryReceipt({ providerMessageId: req.body.id, status, error: req.body.failureReason });
  return ok(res, { matched: found });
}

// ---------- Simulator (ENABLE_SIMULATOR only) ----------
// Uses the signed-in user's own registered phone, so it can never trigger alerts for someone else.
async function ownPhone(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return decryptOpt(u.phoneEnc) ?? '+251900000001'; // unregistered placeholder demonstrates the "not registered" path
}

export async function simulateUssd(req: Request, res: Response) {
  const phoneNumber = await ownPhone(req.user!.id);
  const response = await handleUssd({ phoneNumber, text: req.body.text });
  return ok(res, { response, simulated: true });
}

export async function simulateSms(req: Request, res: Response) {
  const from = await ownPhone(req.user!.id);
  const result = await handleInboundSms({ from, text: req.body.text });
  return ok(res, { ...result, simulated: true });
}
