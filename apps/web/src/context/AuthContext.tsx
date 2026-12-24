import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi, setAccessToken, setOnAuthExpired } from '@/lib/api';
import type { User } from '@/types';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  hasRole: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    // Clean up any legacy localStorage tokens from earlier builds
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await authApi.refresh();
      const token: string | undefined = res.data?.data?.accessToken;
      const nextUser: User | undefined = res.data?.data?.user;
      if (token && nextUser) {
        setAccessToken(token);
        setUser(nextUser);
        return true;
      }
      clearSession();
      return false;
    } catch {
      clearSession();
      return false;
    }
  }, [clearSession]);

  useEffect(() => {
    setOnAuthExpired(() => {
      clearSession();
    });

    let active = true;
    refreshSession().finally(() => {
      if (active) setIsLoading(false);
    });

    return () => {
      active = false;
      setOnAuthExpired(null);
    };
  }, [clearSession, refreshSession]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await authApi.login({ email, password });
    const token: string = res.data.data.accessToken;
    const nextUser: User = res.data.data.user;
    setAccessToken(token);
    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Proceed with local sign-out even if server logout fails
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const hasRole = useCallback(
    (...roles: string[]) => {
      if (!user?.roles) return false;
      return roles.some((role) => user.roles.includes(role));
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshSession,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
