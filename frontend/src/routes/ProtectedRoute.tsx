import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from '../contexts/AuthContext';
import { Spinner } from '../components/ui';
import type { Role } from '../types';

/** Requires a session and (optionally) one of the given roles. The server enforces the same rules. */
export function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}
