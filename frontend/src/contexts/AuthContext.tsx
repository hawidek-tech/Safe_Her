import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authService } from '../services';
import { setUnauthorizedHandler } from '../services/api';
import type { User } from '../types';
import { useI18n, type Lang } from '../i18n';

interface AuthCtx {
  user: User | null;
  loading: boolean;
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (body: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (u: User | null) => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const { setLang } = useI18n();

  useEffect(() => {
    authService
      .me()
      .then((u) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser((prev) => {
        if (prev) setSessionExpired(true);
        return null;
      });
    });
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const u = await authService.login(email, password);
      setSessionExpired(false);
      setUser(u);
      setLang(u.preferredLanguage as Lang);
      return u;
    },
    [setLang],
  );

  const register = useCallback(async (body: Record<string, unknown>) => {
    const u = await authService.register(body);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      sessionStorage.clear();
    }
  }, []);

  const value = useMemo(() => ({ user, loading, sessionExpired, login, register, logout, setUser }), [user, loading, sessionExpired, login, register, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

export const homeFor = (role?: string) =>
  role === 'ADMIN'
    ? '/admin/dashboard'
    : role === 'ORG_STAFF'
      ? '/organization/dashboard'
      : role === 'RESPONDER_APPLICANT' || role === 'VERIFIED_VOLUNTEER' || role === 'SUPPORT_WORKER'
        ? '/responder'
        : '/dashboard';
