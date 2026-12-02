import type { Request, Response } from 'express';
import { ok, ApiError } from '../utils/http.js';
import * as orgs from '../services/organizations.service.js';
import * as referrals from '../services/referrals.service.js';
import * as reports from '../services/reports.service.js';
import * as admin from '../services/admin.service.js';
import { listAuditLogs } from '../services/audit.service.js';

const pid = (req: Request) => req.params.id as string;
const orgId = (req: Request) => {
  if (!req.user!.organizationId) throw ApiError.forbidden('Your account is not linked to an organisation');
  return req.user!.organizationId;
};

// Public directory
export const listOrgs = async (req: Request, res: Response) => ok(res, await orgs.listOrganizations(req.query as never));
export const listRegions = async (_req: Request, res: Response) => ok(res, await orgs.listRegions());
export const getOrg = async (req: Request, res: Response) => ok(res, await orgs.getOrganization(pid(req)));

// Organisation portal
export const myOrg = async (req: Request, res: Response) => ok(res, await orgs.getOwnProfile(orgId(req)));
export const updateMyOrg = async (req: Request, res: Response) => ok(res, await orgs.updateOwnProfile(orgId(req), req.user!.id, req.body));
export const orgReferrals = async (req: Request, res: Response) =>
  ok(res, await referrals.orgListReferrals(orgId(req), (req.query.status as never) || undefined));
export const orgReferral = async (req: Request, res: Response) => ok(res, await referrals.orgGetReferral(orgId(req), req.user!.id, pid(req)));
export const orgReferralStatus = async (req: Request, res: Response) =>
  ok(res, await referrals.orgUpdateStatus(orgId(req), req.user!.id, req.user!.role, pid(req), req.body.status, req.body.note));

// Admin
export const overview = async (_req: Request, res: Response) => ok(res, await admin.overview());
export const analytics = async (_req: Request, res: Response) => ok(res, await admin.analytics());
export const users = async (req: Request, res: Response) => ok(res, await admin.listUsers(req.query as never));
export const setUserActive = async (req: Request, res: Response) => {
  await admin.setUserActive(req.user!.id, pid(req), req.body.isActive, req.body.reason);
  return ok(res, { updated: true });
};
export const createStaff = async (req: Request, res: Response) => ok(res, await admin.createStaffUser(req.user!.id, req.body), 201);
export const adminOrgs = async (_req: Request, res: Response) => ok(res, await orgs.adminListOrganizations());
export const adminCreateOrg = async (req: Request, res: Response) => ok(res, await orgs.adminCreateOrganization(req.user!.id, req.body), 201);
export const adminVerifyOrg = async (req: Request, res: Response) =>
  ok(res, await orgs.adminSetVerification(req.user!.id, pid(req), req.body.status, req.body.reason));
export const adminReferrals = async (_req: Request, res: Response) => ok(res, await referrals.adminListReferrals());
export const adminEmergencies = async (req: Request, res: Response) => ok(res, await admin.listEmergencies(req.query.status as string | undefined));
export const adminReports = async (req: Request, res: Response) => ok(res, await reports.adminListReports(req.query as never));
export const adminViewReport = async (req: Request, res: Response) =>
  ok(res, await reports.adminViewReport(req.user!.id, pid(req), req.body.reason, req.ip));
export const adminReportStatus = async (req: Request, res: Response) =>
  ok(res, await reports.adminUpdateReportStatus(req.user!.id, pid(req), req.body.status, req.ip));
export const auditLogs = async (req: Request, res: Response) => ok(res, await listAuditLogs(req.query as never));
