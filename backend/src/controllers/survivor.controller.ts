import type { Request, Response } from 'express';
import { ok } from '../utils/http.js';
import * as contacts from '../services/contacts.service.js';
import * as emergency from '../services/emergency.service.js';
import * as audio from '../services/audio.service.js';
import * as settings from '../services/settings.service.js';
import * as reports from '../services/reports.service.js';
import { once, parseIdempotencyKey } from '../services/idempotency.service.js';
import * as referrals from '../services/referrals.service.js';
import * as assistant from '../services/assistant/index.js';

const uid = (req: Request) => req.user!.id;
const pid = (req: Request) => req.params.id as string;

// Contacts
export const listContacts = async (req: Request, res: Response) => ok(res, await contacts.listContacts(uid(req)));
export const createContact = async (req: Request, res: Response) => ok(res, await contacts.createContact(uid(req), req.body), 201);
export const updateContact = async (req: Request, res: Response) => ok(res, await contacts.updateContact(uid(req), pid(req), req.body));
export const deleteContact = async (req: Request, res: Response) => {
  await contacts.deleteContact(uid(req), pid(req));
  return ok(res, { deleted: true });
};
export const startVerification = async (req: Request, res: Response) => ok(res, await contacts.startVerification(uid(req), pid(req)));
export const confirmVerification = async (req: Request, res: Response) =>
  ok(res, await contacts.confirmVerification(uid(req), pid(req), req.body.code));

// Emergency
export const activate = async (req: Request, res: Response) => {
  const result = await emergency.activate(uid(req), req.body);
  if (req.body.trigger === 'VOICE') await settings.markVoiceActivated(uid(req));
  return ok(res, result, result.duplicate ? 200 : 201);
};
export const listEvents = async (req: Request, res: Response) => ok(res, await emergency.listEvents(uid(req)));
export const activeEvent = async (req: Request, res: Response) => ok(res, await emergency.getActiveEvent(uid(req)));
export const getEvent = async (req: Request, res: Response) => ok(res, await emergency.getEvent(uid(req), pid(req)));
export const addLocation = async (req: Request, res: Response) => ok(res, await emergency.addLocation(uid(req), pid(req), req.body));
export const stopLocation = async (req: Request, res: Response) => ok(res, await emergency.stopLocationSharing(uid(req), pid(req)));
export const cancel = async (req: Request, res: Response) => ok(res, await emergency.cancel(uid(req), pid(req)));
export const resolve = async (req: Request, res: Response) => ok(res, await emergency.resolve(uid(req), pid(req)));
export const track = async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  return ok(res, await emergency.trackByToken(req.params.token as string));
};

// Audio
export const uploadAudio = async (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'No recording received' } });
  const duration = req.body?.durationSec ? Math.min(3600, Math.max(0, parseInt(req.body.durationSec, 10) || 0)) : undefined;
  return ok(res, await audio.uploadAudio(uid(req), pid(req), req.file, duration), 201);
};
export const listAudio = async (req: Request, res: Response) => ok(res, await audio.listAudio(uid(req)));
export const downloadAudio = async (req: Request, res: Response) => {
  const file = await audio.getAudio(uid(req), pid(req));
  res.set({ 'Content-Type': file.mimeType, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline' });
  return res.send(file.data);
};
export const deleteAudio = async (req: Request, res: Response) => {
  await audio.deleteAudio(uid(req), pid(req));
  return ok(res, { deleted: true });
};

// Settings
export const getSettings = async (req: Request, res: Response) => ok(res, await settings.getSettings(uid(req)));
export const updateDevice = async (req: Request, res: Response) => ok(res, await settings.updateDeviceSettings(uid(req), req.body));
export const updateVoice = async (req: Request, res: Response) => ok(res, await settings.updateVoiceSettings(uid(req), req.body));

// Reports
export const createReport = async (req: Request, res: Response) => {
  // Anonymous submissions use a shared scope so the receipt is not keyed to the account.
  const scope = req.body.anonymous ? 'anonymous' : `user:${uid(req)}`;
  const { value, replayed } = await once(scope, parseIdempotencyKey(req.get('Idempotency-Key')), (tx) => reports.createReport(uid(req), req.body, 'WEB', tx));
  if (replayed) res.set('Idempotent-Replayed', 'true');
  return ok(res, value, 201);
};
export const listReports = async (req: Request, res: Response) => ok(res, await reports.listMyReports(uid(req)));
export const getReport = async (req: Request, res: Response) => ok(res, await reports.getMyReport(uid(req), pid(req)));
export const deleteReport = async (req: Request, res: Response) => {
  await reports.deleteMyReport(uid(req), pid(req));
  return ok(res, { deleted: true });
};
export const lookupAnonymous = async (req: Request, res: Response) =>
  ok(res, await reports.lookupAnonymous(req.body.referenceCode, req.body.accessKey));

// Referrals
export const previewReferral = async (req: Request, res: Response) => ok(res, await referrals.previewShare(uid(req), req.body));
export const createReferral = async (req: Request, res: Response) => ok(res, await referrals.createReferral(uid(req), req.body), 201);
export const listReferrals = async (req: Request, res: Response) => ok(res, await referrals.listMyReferrals(uid(req)));
export const getReferral = async (req: Request, res: Response) => ok(res, await referrals.getMyReferral(uid(req), pid(req)));
export const withdrawReferral = async (req: Request, res: Response) => ok(res, await referrals.withdraw(uid(req), pid(req)));

// Assistant
export const chat = async (req: Request, res: Response) => ok(res, await assistant.chat(req.body.messages, req.body.language));
export const assistantInfo = async (_req: Request, res: Response) => ok(res, assistant.assistantInfo());
