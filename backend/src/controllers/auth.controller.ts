import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { ok } from '../utils/http.js';
import * as auth from '../services/auth.service.js';
import * as consent from '../services/consent.service.js';
import { SESSION_COOKIE } from '../middleware/auth.js';
import { CSRF_COOKIE, issueCsrfCookie } from '../middleware/security.js';

const cookieOpts = () => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: env.COOKIE_SECURE,
  path: '/',
  maxAge: env.SESSION_TTL_HOURS * 3600_000,
});

export async function csrf(_req: Request, res: Response) {
  return ok(res, { csrfToken: issueCsrfCookie(res) });
}

export async function register(req: Request, res: Response) {
  await auth.register(req.body);
  const { token, user } = await auth.login(req.body.email, req.body.password, req.get('user-agent'));
  res.cookie(SESSION_COOKIE, token, cookieOpts());
  issueCsrfCookie(res);
  return ok(res, { user: await auth.getProfile(user.id) }, 201);
}

export async function login(req: Request, res: Response) {
  const { token, user } = await auth.login(req.body.email, req.body.password, req.get('user-agent'));
  res.cookie(SESSION_COOKIE, token, cookieOpts());
  issueCsrfCookie(res); // rotate CSRF token on login
  return ok(res, { user: await auth.getProfile(user.id) });
}

export async function logout(req: Request, res: Response) {
  if (req.user) await auth.logout(req.user.sessionId);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
  return ok(res, { loggedOut: true });
}

export async function me(req: Request, res: Response) {
  return ok(res, { user: await auth.getProfile(req.user!.id) });
}

export async function updateMe(req: Request, res: Response) {
  return ok(res, { user: await auth.updateProfile(req.user!.id, req.body) });
}

export async function changePassword(req: Request, res: Response) {
  await auth.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword, req.user!.sessionId);
  return ok(res, { changed: true });
}

export async function deleteMe(req: Request, res: Response) {
  await auth.deleteAccount(req.user!.id, req.body.password);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  return ok(res, { deleted: true });
}

export async function consents(req: Request, res: Response) {
  return ok(res, await consent.listConsents(req.user!.id));
}
