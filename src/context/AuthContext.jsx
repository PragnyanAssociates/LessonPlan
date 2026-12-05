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
 *  It also asks /api/auth/my-permissions, which answers what this person's ROLE allows:
 *
 *      can('library', 'add')      may they add a book?
 *      can('team')                may they see Users & roles?   (view is the default action)
 *
 *  Use can() to hide a screen or a button. It is a convenience for the person looking at the
 *  app, NOT the security. Every one of those routes checks the same permission on the server,
 *  because anything decided in a browser can be undone in a browser.
 *
 *  Nothing else in the app calls /api/auth/me or /api/auth/my-permissions.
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
  /* From /api/auth/my-permissions. scope is null for an individual customer — they hold no
     role, because there is nothing to grant them: their screens follow their plan instead. */
  permissionScope: null,
  permissions: {},
  roleName: null,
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
      /* Both at once. Run one after the other and every page load waits for two round trips
         instead of one, which is the difference between a snappy refresh and a visible pause. */
      const [me, perms] = await Promise.all([
        api.get('/api/auth/me'),
        api.get('/api/auth/my-permissions'),
      ]);
      const data = me.data;
      setState({
        user: data.user,
        subscription: data.subscription || null,
        syllabuses: data.syllabuses || [],
        group: data.group || null,
        availableScopes: data.availableScopes || ['universal'],
        canWriteLibrary: !!data.canWriteLibrary,
        permissionScope: perms.data?.scope || null,
        permissions: perms.data?.permissions || {},
        roleName: perms.data?.role_name || null,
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

  /**
   * May this person do `action` in `module`?
   *
   *     can('library')            -> may they open the Library
   *     can('library', 'add')     -> may they add a book
   *
   * A straight lookup for everybody, with no exceptions. Company staff, group members and
   * individual customers all arrive here with a module map from the server — an individual's
   * is a fixed little set (dashboard, library, their own plan) rather than an empty one.
   *
   * There used to be a special case saying "no permissions means allow everything", meant to
   * keep the Library visible to individuals. It also let Customers, Payments and Plans &
   * pricing into their sidebar. A rule with an exception in it is a rule you cannot reason
   * about, so the exception moved to the server, where it is just data.
   */
  const { permissions } = state;
  const can = useCallback(
    (moduleCode, action = 'view') => {
      if (!state.user) return false;
      return !!permissions?.[moduleCode]?.[action];
    },
    [state.user, permissions]
  );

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
    can,
    signIn,
    signOut,
    adoptSession,
    refresh,
    homeFor,
  }), [state, loading, role, isStaff, isGroupUser, can, signIn, signOut, adoptSession, refresh, homeFor]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export default AuthContext;