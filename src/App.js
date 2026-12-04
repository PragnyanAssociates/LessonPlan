/* =============================================================================================
 *  src/App.js
 *  Every route in the app, in one place.
 *
 *    /          Welcome    public landing page
 *    /signin    SignIn     from Screens/Auth.jsx
 *    /signup    SignUp     from Screens/Auth.jsx
 *    /home      Home       signed in only — a placeholder until the dashboard exists
 *
 *  <Protected> is at the bottom of this file: it waits for the session check to finish, then
 *  either shows the screen or sends you to /signin.
 * ============================================================================================= */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FullPageLoader } from './components/Ui';

import Welcome from './Screens/Welcome';
import { SignIn, SignUp } from './Screens/Auth';
import Home from './Screens/Home';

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
          <Route
            path="/home"
            element={
              <Protected>
                <Home />
              </Protected>
            }
          />

          {/* ----- Anything else goes back to the start ----- */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

/* =============================================================================================
 *  The route guard.
 *  `loading` matters: on a page refresh the app has a token but has not yet asked the backend
 *  who it belongs to. Without this wait a signed-in user would be thrown out to /signin for a
 *  split second on every refresh.
 * ============================================================================================= */

function Protected({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <FullPageLoader label="Opening Lesson Plan…" />;
  if (!user) return <Navigate to="/signin" replace />;

  return children;
}