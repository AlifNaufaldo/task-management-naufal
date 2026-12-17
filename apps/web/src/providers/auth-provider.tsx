'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiFetch } from '@/lib/api-client';
import { flushEventsNow, track } from '@/lib/tracker';
import type { AuthUser } from '@/lib/types';

type AuthContextValue = {
  user: AuthUser;
  setUser: (next: AuthUser) => void;
  logout: () => Promise<void>;
  isLoggingOut: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  initialUser,
  children,
}: {
  initialUser: AuthUser;
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser>(initialUser);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  const logout = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      track('logout', { role: user.role });
      await flushEventsNow();
      await apiFetch<{ ok: boolean }>('/auth/logout', {
        method: 'POST',
        skipAuthRefresh: true,
      });
    } catch {
      // Clear client state and navigate even if network call fails.
    } finally {
      queryClient.clear();
      setIsLoggingOut(false);
      router.replace('/login?reauth=1');
      router.refresh();
    }
  }, [queryClient, router, user.role]);

  const value = useMemo(
    () => ({
      user,
      setUser,
      logout,
      isLoggingOut,
    }),
    [user, logout, isLoggingOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useCurrentUser(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useCurrentUser must be used within AuthProvider');
  }
  return ctx;
}
