import type { RoleName } from '@prisma/client';

export interface AuthUser {
  id: string;
  sessionId: string;
  role: RoleName;
  permissions: string[];
  organizationId: string | null;
  displayName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
