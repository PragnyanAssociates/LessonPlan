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
 *                /team        Team         users, roles and what each role may do
 *                /customers   Customers    individual users and the schools
 *                /payments    Payments     every order
 *                /pricing     Pricing      plans, prices and billing cycles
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
import Team from './Screens/Team';
import { Customers, Payments, Pricing } from './Screens/Admin';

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
          <Route path="/library" element={<Protected module="library"><Library /></Protected>} />
          <Route path="/account" element={<Protected><Account /></Protected>} />
          <Route path="/team" element={<Protected module="team"><Team /></Protected>} />

          {/* ----- The company side. Each behind its own permission. ----- */}
          <Route path="/customers" element={<Protected module="customers"><Customers /></Protected>} />
          <Route path="/payments" element={<Protected module="payments"><Payments /></Protected>} />
          <Route path="/pricing" element={<Protected module="plans"><Pricing /></Protected>} />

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