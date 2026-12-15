import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { tokenStore } from '@/shared/api/client';
import { authApi } from './api';

const AuthContext = createContext(null);

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(tokenStore.get()));

  useEffect(() => {
    let active = true;

    if (!tokenStore.get()) {
      setIsLoading(false);
      return () => {
        active = false;
      };
    }

    authApi
      .me()
      .then((response) => {
        if (active) setUser(response.data);
      })
      .catch(() => {
        tokenStore.clear();
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('tj:unauthorized', onUnauthorized);
    return () => window.removeEventListener('tj:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await authApi.login(credentials);
    tokenStore.set(response.data.token);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* the local session is cleared even if the request fails */
    } finally {
      tokenStore.clear();
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const response = await authApi.me();
    setUser(response.data);
    return response.data;
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, login, logout, refreshUser, isAuthenticated: Boolean(user) }),
    [user, isLoading, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
