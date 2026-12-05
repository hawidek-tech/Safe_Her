import type { Request, Response } from 'express';
import { audioStorageAvailable } from '../integrations/storage/index.js';
import { ok } from '../utils/http.js';
import { env } from '../config/env.js';
import * as responders from '../services/responder.service.js';
import * as safety from '../services/safety.service.js';
import * as reports from '../services/reports.service.js';
import { once, parseIdempotencyKey } from '../services/idempotency.service.js';
import * as orgs from '../services/organizations.service.js';
import { systemHealth } from '../services/admin.service.js';
import { notificationProviders } from '../services/notification.service.js';
import { assistantInfo } from '../services/assistant/index.js';
import { handleIvr } from '../services/featurePhone.service.js';
import { prisma } from '../db/prisma.js';
import { decryptOpt } from '../utils/crypto.js';

const uid = (req: Request) => req.user!.id;
const pid = (req: Request) => req.params.id as string;
const q = (req: Request) => req.query as unknown as { page: number; pageSize: number; status?: string };

// ---------- System ----------
/** Public, non-sensitive: lets the UI show the DEMO label and which channels are simulated. */
export const systemStatus = async (_req: Request, res: Response) => {
  const p = notificationProviders();
  return ok(res, {
    mode: env.APP_MODE,
    simulated: { sms: p.SMS.simulated, push: p.PUSH.simulated, voice: p.VOICE.simulated, ivr: true, dispatch: env.APP_MODE === 'demo' },
    simulatorEnabled: env.ENABLE_SIMULATOR,
    assistant: assistantInfo().provider,
    audioAvailable: audioStorageAvailable,
  });
};
export const health = async (_req: Request, res: Response) => ok(res, await systemHealth());

// ---------- Public anonymous reporting ----------
export const publicReport = async (req: Request, res: Response) => {
  const { value, replayed } = await once('anonymous', parseIdempotencyKey(req.get('Idempotency-Key')), (tx) =>
    reports.createReport(null, { ...req.body, anonymous: true, wantsFollowUp: false }, 'PUBLIC_WEB', tx));
  if (replayed) res.set('Idempotent-Replayed', 'true');
  return ok(res, value, 201);
};
export const publicLookup = async (req: Request, res: Response) => ok(res, await reports.lookupAnonymous(req.body.referenceCode, req.body.accessKey));
export const publicWithdraw = async (req: Request, res: Response) => {
  await reports.withdrawAnonymous(req.body.referenceCode, req.body.accessKey);
  return ok(res, { deleted: true });
};

// ---------- Directory ----------
export const facets = async (_req: Request, res: Response) => ok(res, await orgs.listFacets());
export const orgStaff = async (req: Request, res: Response) => ok(res, await orgs.listOwnStaff(req.user!.organizationId!));

// ---------- Responders ----------
export const apply = async (req: Request, res: Response) => ok(res, await responders.apply(req.body), 201);
export const myResponder = async (req: Request, res: Response) => ok(res, await responders.getMine(uid(req)));
export const updateMyResponder = async (req: Request, res: Response) => ok(res, await responders.updateMine(uid(req), req.body));
export const availability = async (req: Request, res: Response) => ok(res, await responders.setAvailability(uid(req), req.body));
export const assignments = async (req: Request, res: Response) => ok(res, await responders.listAssignments(uid(req)));
export const assignment = async (req: Request, res: Response) => ok(res, await responders.getAssignmentDetail(uid(req), pid(req)));
export const respond = async (req: Request, res: Response) => ok(res, await responders.respond(uid(req), pid(req), req.body.decision));
export const assignmentStatus = async (req: Request, res: Response) => ok(res, await responders.updateAssignmentStatus(uid(req), pid(req), req.body.status));
export const adminResponders = async (req: Request, res: Response) =>
  ok(res, await responders.adminList({ ...q(req), status: q(req).status as never }));
export const adminResponder = async (req: Request, res: Response) => ok(res, await responders.adminGet(uid(req), pid(req)));
export const adminReview = async (req: Request, res: Response) => ok(res, await responders.adminReview(uid(req), pid(req), req.body));

// ---------- Safety plan ----------
export const getPlan = async (req: Request, res: Response) => ok(res, await safety.getSafetyPlan(uid(req)));
export const savePlan = async (req: Request, res: Response) => ok(res, await safety.saveSafetyPlan(uid(req), req.body));
export const deletePlan = async (req: Request, res: Response) => {
  await safety.deleteSafetyPlan(uid(req));
  return ok(res, { deleted: true });
};

// ---------- Callbacks ----------
export const callbacks = async (req: Request, res: Response) => ok(res, await safety.listCallbacks({ ...q(req), status: q(req).status as never }));
export const revealCallback = async (req: Request, res: Response) => ok(res, await safety.revealCallbackPhone(uid(req), pid(req)));
export const updateCallback = async (req: Request, res: Response) => ok(res, await safety.updateCallback(uid(req), pid(req), req.body.status));

// ---------- IVR ----------
export const ivrGateway = async (req: Request, res: Response) => ok(res, await handleIvr(req.body));
export const ivrSimulator = async (req: Request, res: Response) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: uid(req) } });
  const phoneNumber = decryptOpt(u.phoneEnc) ?? '+251900000001';
  return ok(res, { ...(await handleIvr({ phoneNumber, digits: req.body.digits })), simulated: true });
};
