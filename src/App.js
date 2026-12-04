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
 *                /plans       Plans        plan, syllabuses and payment
 *                /group       Group        group accounts only
 *                /account     Account      your details and your password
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
import Plans from './Screens/Plans';
import Account from './Screens/Account';

import Library from './components/Library/Library';
import Group from './components/Group/Group';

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
          <Route path="/library" element={<Protected><Library /></Protected>} />
          <Route path="/account" element={<Protected><Account /></Protected>} />

          {/* Only a paying customer has a plan to manage — staff are sent back. */}
          <Route path="/plans" element={<Protected customerOnly><Plans /></Protected>} />

          {/* Only somebody who is actually in a group. */}
          <Route path="/group" element={<Protected groupOnly><Group /></Protected>} />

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

function Protected({ children, groupOnly, customerOnly }) {
  const { user, loading, isGroupUser, isStaff } = useAuth();

  if (loading) return <FullPageLoader label="Opening Lesson Plan…" />;
  if (!user) return <Navigate to="/signin" replace />;
  if (groupOnly && !isGroupUser) return <Navigate to="/dashboard" replace />;
  if (customerOnly && isStaff) return <Navigate to="/dashboard" replace />;

  return children;
}