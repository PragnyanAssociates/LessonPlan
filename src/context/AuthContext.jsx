/* =============================================================================================
 *  src/context/AuthContext.jsx
 *  ---------------------------------------------------------------------------------------------
 *  Everything the app knows about the signed-in person, in one place.
 *
 *      const { user, subscription, syllabuses, group, signIn, signOut } = useAuth();
 *
 *  On boot it takes the token out of localStorage and asks the backend "who is this?", so a
 *  page refresh keeps you signed in. /api/auth/me answers with everything at once:
 *
 *      user             the account row
 *      subscription     the active (or pending) plan
 *      syllabuses       which boards that plan covers — this is what filters the Library
 *      group            the group, its seats, its join code (null if not in one)
 *      availableScopes  ['universal'] or ['universal','group'] — drives the Library tabs
 *      canWriteLibrary  whether this person may add books
 *
 *  Nothing else in the app calls /api/auth/me.
 * ============================================================================================= */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { clearToken, getToken, setToken } from '../api/client';

const AuthContext = createContext(null);

const BLANK = {
  user: null,
  subscription: null,
  syllabuses: [],
  group: null,
  availableScopes: ['universal'],
  canWriteLibrary: false,
};

export function AuthProvider({ children }) {
  const [state, setState] = useState(BLANK);

  /* True until we know whether there is a session. Routes wait for it, so a signed-in person
   * is never bounced to the sign-in screen for a split second on refresh. */
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setState(BLANK);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/api/auth/me');
      setState({
        user: data.user,
        subscription: data.subscription || null,
        syllabuses: data.syllabuses || [],
        group: data.group || null,
        availableScopes: data.availableScopes || ['universal'],
        canWriteLibrary: !!data.canWriteLibrary,
      });
      return data.user;
    } catch {
      /* A 401 already cleared the token inside client.js. */
      setState(BLANK);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  /** Sign in with an email address or a phone number. */
  const signIn = useCallback(async (identifier, password) => {
    const { data } = await api.post('/api/auth/login', { identifier, password });
    setToken(data.token);
    return refresh();         // pull the full picture, not just the user row
  }, [refresh]);

  /** Used after sign-up and after payment, where the backend hands back a fresh token. */
  const adoptSession = useCallback(async (token) => {
    setToken(token);
    return refresh();
  }, [refresh]);

  const signOut = useCallback(() => {
    clearToken();
    setState(BLANK);
  }, []);

  const role = state.user?.role;
  const isStaff = !!role && ['owner', 'team'].includes(role);
  const isGroupUser = !!role && ['group_owner', 'group_member'].includes(role) && !!state.user?.group_id;

  /** Where an account belongs after signing in. Everybody starts on the dashboard. */
  const homeFor = useCallback(() => '/dashboard', []);

  const value = useMemo(() => ({
    ...state,
    loading,
    isSignedIn: !!state.user,
    isOwner: role === 'owner',
    isStaff,
    isGroupUser,
    isGroupOwner: role === 'group_owner',
    isIndividual: role === 'individual',
    /** True once a plan has been paid for. Drives the "choose a plan" prompts. */
    hasActivePlan: state.subscription?.status === 'active',
    signIn,
    signOut,
    adoptSession,
    refresh,
    homeFor,
  }), [state, loading, role, isStaff, isGroupUser, signIn, signOut, adoptSession, refresh, homeFor]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export default AuthContext;