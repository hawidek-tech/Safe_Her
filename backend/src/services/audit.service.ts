import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { lookupHash } from '../utils/crypto.js';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  ip?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/** Append-only audit trail. IPs are stored as keyed hashes, never in clear. */
export async function audit(entry: AuditEntry) {
  await prisma.adminAuditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      reason: entry.reason ?? null,
      ipHash: entry.ip ? lookupHash(entry.ip) : null,
      metadata: entry.metadata,
    },
  });
}

export async function listAuditLogs(params: { page: number; pageSize: number; action?: string }) {
  const where = params.action ? { action: { contains: params.action } } : {};
  const [items, total] = await Promise.all([
    prisma.adminAuditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
      include: { actor: { select: { displayName: true, email: true } } },
    }),
    prisma.adminAuditLog.count({ where }),
  ]);
  return {
    items: items.map((l) => ({
      id: l.id,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId,
      reason: l.reason,
      actor: l.actor ? `${l.actor.displayName} <${l.actor.email}>` : 'system',
      metadata: l.metadata,
      createdAt: l.createdAt,
    })),
    total,
  };
}
