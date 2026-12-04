/* =============================================================================================
 *  src/context/AuthContext.jsx
 *  Holds the signed-in user for the whole app.
 *
 *  Any screen can ask for it:
 *      const { user, signIn, signOut } = useAuth();
 *
 *  On boot it takes the token out of localStorage and asks the backend "who is this?", so a
 *  refresh keeps you signed in. Nothing else in the app calls /api/auth/me.
 * ============================================================================================= */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { clearToken, getToken, setToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  /* `loading` is true until we know whether there is a session. Routes wait for it, so a
   * signed-in user never gets bounced to the sign-in screen for a split second on refresh. */
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/api/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      /* A 401 already cleared the token inside client.js. */
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Sign in with an email address or a phone number. */
  const signIn = useCallback(async (identifier, password) => {
    const { data } = await api.post('/api/auth/login', { identifier, password });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  /** Used straight after sign-up, where the backend already handed us a token. */
  const adoptSession = useCallback((token, nextUser) => {
    setToken(token);
    setUser(nextUser);
    return nextUser;
  }, []);

  const signOut = useCallback(() => {
    clearToken();
    setUser(null);
  }, []);

  /** Where an account belongs after signing in. More roles get added here as we build them. */
  const homeFor = useCallback((who = user) => {
    if (!who) return '/signin';
    return '/home';
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      loading,
      isSignedIn: !!user,
      isOwner: user?.role === 'owner',
      isStaff: !!user && ['owner', 'team'].includes(user.role),
      signIn,
      signOut,
      adoptSession,
      refresh,
      homeFor,
    }),
    [user, loading, signIn, signOut, adoptSession, refresh, homeFor]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export default AuthContext;