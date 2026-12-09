/* =============================================================================================
 *  src/App.js
 *  Every route in the app, in one place.
 *
 *    PUBLIC      /            Welcome      the landing page
 *                /signin      SignIn       from Screens/Auth.jsx
 *                /signup      SignUp       from Screens/Auth.jsx
 *
 *    SIGNED IN   /dashboard   Dashboard    one route, three screens — owner, individual, group
 *                /library     Library      both shelves, filters and the creation portal
 *                /calendar    Calendar     universal holidays + a group's own dates
 *                /settings    Settings     every set-up screen, in tabs
 *                /account     Account      your details and your password
 *
 *    SETTINGS holds what used to be six separate screens, and draws only the tabs your role
 *    allows:
 *
 *        customer side   Plan & billing (/plans) · My group (/group)
 *        company side    Customers (/customers) · Payments (/payments) · Plans & pricing (/pricing)
 *        both            Members & roles / Users & roles (/team)
 *
 *    Every one of those old addresses still works — they redirect, so no bookmark breaks.
 *
 *  <Protected> is at the bottom: it waits for the session check to finish, then either shows
 *  the screen or sends you to /signin.
 * ============================================================================================= */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FullPageLoader } from './components/Ui';

import Welcome from './Screens/Welcome';
import { SignIn, SignUp } from './Screens/Auth';
import Dashboard from './Screens/Dashboard';
import Settings from './Screens/Settings';
import Calendar from './Screens/Calendar';
import Account from './Screens/Account';

import Library from './components/Library/Library';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* ----- Public ----- */}
          <Route path="/" element={<Welcome />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignUp />} />

          {/* ----- Signed in ----- */}
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/library" element={<Protected module="library"><Library /></Protected>} />
          <Route path="/calendar" element={<Protected module="calendar"><Calendar /></Protected>} />
          <Route path="/account" element={<Protected><Account /></Protected>} />

          {/* Every set-up screen, now a tab behind one address. Settings itself draws only the
              tabs this person may open, so it needs no module guard of its own — the guard is
              the per-module permission that decides whether a tab exists at all. */}
          <Route path="/settings" element={<Protected><Settings /></Protected>} />

          {/* ----- The old addresses, kept alive -----
              Each one is a tab inside /settings now. They redirect rather than 404 so old
              bookmarks, old links and anything still calling navigate('/plans') keep working.
              Settings itself decides whether you may open the tab you asked for: ask for one
              your role does not have and you land on your own first tab instead. ----- */}
          <Route path="/plans" element={<Navigate to="/settings?tab=billing" replace />} />
          <Route path="/group" element={<Navigate to="/settings?tab=group" replace />} />
          <Route path="/team" element={<Navigate to="/settings?tab=team" replace />} />
          <Route path="/customers" element={<Navigate to="/settings?tab=customers" replace />} />
          <Route path="/payments" element={<Navigate to="/settings?tab=payments" replace />} />
          <Route path="/pricing" element={<Navigate to="/settings?tab=pricing" replace />} />

          {/* ----- Anything else ----- */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

/* =============================================================================================
 *  THE ROUTE GUARD
 *  `loading` matters: on a refresh the app has a token but has not yet asked the backend who
 *  it belongs to. Without this wait, a signed-in person would be thrown out to /signin for a
 *  split second every time they refresh.
 * ============================================================================================= */

function Protected({ children, groupOnly, customerOnly, module: moduleCode }) {
  const { user, loading, isGroupUser, isStaff, can } = useAuth();

  if (loading) return <FullPageLoader label="Opening Lesson Plan…" />;
  if (!user) return <Navigate to="/signin" replace />;
  if (groupOnly && !isGroupUser) return <Navigate to="/dashboard" replace />;
  if (customerOnly && isStaff) return <Navigate to="/dashboard" replace />;

  /* The menu already hides what a role may not open, but a typed address or an old bookmark
     goes straight past the menu. Sending them to the dashboard beats an error screen for
     something they were never meant to see in the first place. The backend refuses it too —
     this only decides what the person looks at, never what they are allowed to do. */
  if (moduleCode && !can(moduleCode)) return <Navigate to="/dashboard" replace />;

  return children;
}