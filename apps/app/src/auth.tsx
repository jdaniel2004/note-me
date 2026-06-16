import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Permission } from '@noteme/shared';
import { apiFetch, setUnauthorizedHandler } from './api';
import { closeSocket } from './socket';
import * as Storage from './storage';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  restaurantId: string;
  role: string | null;
  permissions: Permission[];
}

interface LoginResponse {
  token: string;
  user: SessionUser;
}

interface AuthContextValue {
  ready: boolean;
  token: string | null;
  user: SessionUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  has: (perm: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_KEY = 'noteme.token';
const USER_KEY = 'noteme.user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);

  // Restore a persisted session on launch.
  useEffect(() => {
    (async () => {
      try {
        const [t, u] = await Promise.all([
          Storage.getItem(TOKEN_KEY),
          Storage.getItem(USER_KEY),
        ]);
        if (t && u) {
          setToken(t);
          setUser(JSON.parse(u) as SessionUser);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    await Promise.all([
      Storage.setItem(TOKEN_KEY, res.token),
      Storage.setItem(USER_KEY, JSON.stringify(res.user)),
    ]);
    setToken(res.token);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    closeSocket();
    await Promise.all([
      Storage.deleteItem(TOKEN_KEY),
      Storage.deleteItem(USER_KEY),
    ]);
    setToken(null);
    setUser(null);
  }, []);

  const has = useCallback(
    (perm: Permission) => !!user?.permissions.includes(perm),
    [user],
  );

  // Expired/invalid token on an authenticated request -> sign out.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({ ready, token, user, login, logout, has }),
    [ready, token, user, login, logout, has],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
