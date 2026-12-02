import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { env, isProd, isTest } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { randomToken, safeEqual } from '../utils/crypto.js';

export const CSRF_COOKIE = 'sh_csrf';
export const CSRF_HEADER = 'x-csrf-token';

export function issueCsrfCookie(res: Response): string {
  const token = randomToken(24);
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false, // must be readable by the SPA to echo in the header (double-submit)
    sameSite: 'strict',
    secure: env.COOKIE_SECURE,
    path: '/',
  });
  return token;
}

/**
 * Double-submit CSRF protection for cookie-authenticated, state-changing requests.
 * Combined with SameSite=Strict cookies this blocks cross-site form/fetch attacks.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.get(CSRF_HEADER);
  if (!cookie || !header || !safeEqual(cookie, header)) {
    return next(new ApiError(403, 'CSRF', 'Your session needs refreshing. Please reload the page.'));
  }
  next();
}

/** Telecom gateway authentication (SMS/USSD callbacks). */
export function requireGatewayKey(req: Request, _res: Response, next: NextFunction) {
  const key = req.get('x-gateway-key') ?? '';
  if (!safeEqual(key, env.GATEWAY_SHARED_SECRET)) return next(ApiError.unauthorized('Invalid gateway key'));
  next();
}

const make = (windowMs: number, limit: number) =>
  rateLimit({
    windowMs,
    limit: isTest ? 10_000 : limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment.' } },
  });

export const generalLimiter = make(60_000, 300);
export const authLimiter = make(15 * 60_000, isProd ? 20 : 100);
/** SOS must never be blocked by a strict limit, but we still cap abuse. */
export const emergencyLimiter = make(60_000, 30);
export const gatewayLimiter = make(60_000, 120);
export const assistantLimiter = make(60_000, 30);
