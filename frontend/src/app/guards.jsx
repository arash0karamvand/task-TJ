import { Navigate, useLocation } from 'react-router-dom';

import { useAuth } from '@/features/auth/AuthContext';
import { canSeeSection, landingPath } from '@/shared/lib/access';
import FullPageLoader from '@/shared/ui/FullPageLoader';

export default function RequireAuth({ children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoader />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

export function RequireRole({ roles, children }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={landingPath(user)} replace />;

  return children;
}

export function RequireSection({ section, children }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!canSeeSection(user, section)) return <Navigate to={landingPath(user)} replace />;

  return children;
}
