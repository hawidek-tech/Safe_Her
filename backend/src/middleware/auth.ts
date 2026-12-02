import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { RoleName } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { ApiError } from '../utils/http.js';

export const SESSION_COOKIE = 'sh_session';

interface TokenPayload {
  sid: string;
  sub: string;
}

export function signSessionToken(sessionId: string, userId: string): string {
  return jwt.sign({ sid: sessionId, sub: userId } satisfies TokenPayload, env.JWT_SECRET, {
    expiresIn: `${env.SESSION_TTL_HOURS}h`,
    algorithm: 'HS256',
  });
}

export async function resolveSession(token: string | undefined) {
  if (!token) return null;
  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as TokenPayload;
  } catch {
    return null;
  }
  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    include: { user: { include: { role: true } } },
  });
  if (
    !session ||
    session.revokedAt ||
    session.expiresAt < new Date() ||
    session.userId !== payload.sub ||
    !session.user.isActive ||
    session.user.deletedAt
  ) {
    return null;
  }
  const u = session.user;
  return {
    id: u.id,
    sessionId: session.id,
    role: u.role.name,
    permissions: (u.role.permissions as string[]) ?? [],
    organizationId: u.organizationId,
    displayName: u.displayName,
  };
}

/** Requires a valid, non-revoked session. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveSession(req.cookies?.[SESSION_COOKIE]);
    if (!user) return next(ApiError.unauthorized());
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

export const requireRole =
  (...roles: RoleName[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    next();
  };

export const requirePermission =
  (permission: string) => (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!req.user.permissions.includes(permission)) return next(ApiError.forbidden());
    next();
  };
