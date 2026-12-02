import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, tokenStore } from '../api/client.js';

const AuthContext = createContext(null);

/** Coordinator session. Volunteers never log in - they use their personal /r/:token link. */
export function AuthProvider({ children }) {
  const [coordinator, setCoordinator] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/api/auth/me')
      .then((d) => setCoordinator(d.coordinator))
      .catch(() => tokenStore.set(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const d = await api('/api/auth/login', { method: 'POST', body: { email, password }, auth: false });
    tokenStore.set(d.token);
    setCoordinator(d.coordinator);
    return d.coordinator;
  }, []);

  const logout = useCallback(() => {
    tokenStore.set(null);
    setCoordinator(null);
  }, []);

  const value = useMemo(() => ({ coordinator, loading, login, logout }), [coordinator, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Route guard for coordinator pages. */
export function RequireAuth({ children }) {
  const { coordinator, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="muted center">Loading…</p>;
  if (!coordinator) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}
