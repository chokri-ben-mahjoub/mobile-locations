import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, keepSession, refreshSession, request, watchSessionLost, type Session, type User } from './api';

interface Auth {
  user: User | null;
  loading: boolean;
  /** Serveur injoignable au démarrage. */
  error: string | null;
  retry: () => void;
  signIn: (body: { email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (body: { currentPassword: string; newPassword: string }) => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const start = useCallback(() => {
    setLoading(true);
    setError(null);
    refreshSession().then(setSession, (e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    // Le cache est vidé à chaque changement de compte.
    watchSessionLost(() => { queryClient.clear(); setSession(null); });
    start();
  }, [queryClient, start]);

  const auth: Auth = {
    user: session?.user ?? null,
    loading,
    error,
    retry: start,
    async signIn(body) {
      const next = await request<Session>('/auth/login', body);
      queryClient.clear();
      setSession(keepSession(next));
    },
    async changePassword(body) {
      setSession(keepSession(await api<Session>('/auth/password', body)));
    },
    async signOut() {
      await request('/auth/logout', undefined, 'POST');
      queryClient.clear();
      setSession(keepSession(null));
    },
  };
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('AuthProvider manquant');
  return auth;
}
