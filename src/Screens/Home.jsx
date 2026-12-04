/* =============================================================================================
 *  src/Screens/Home.jsx
 *  ---------------------------------------------------------------------------------------------
 *  A PLACEHOLDER. Signing in has to land somewhere, and this is that somewhere for now.
 *
 *  It proves the whole chain works: the token was stored, the backend recognised it, and the
 *  account came back. When we build the real dashboard this file gets replaced.
 * ============================================================================================= */

import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Alert, Brand, Button, IconCheckCircle, IconShield } from '../components/Ui';

/** Turns 'prefer_not_to_say' into 'Prefer not to say'. */
const pretty = (v) => (v ? String(v).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '—');

const ROLE_LABEL = {
  owner: 'Company owner',
  team: 'Team member',
  individual: 'Individual',
  group_owner: 'Group owner',
  group_member: 'Group member',
};

export default function Home() {
  const navigate = useNavigate();
  const { user, signOut, isOwner } = useAuth();

  function handleSignOut() {
    signOut();
    navigate('/signin', { replace: true });
  }

  const rows = [
    ['Name', user?.full_name],
    ['Email', user?.email],
    ['Phone', user?.phone || '—'],
    ['Date of birth', user?.date_of_birth ? String(user.date_of_birth).slice(0, 10) : '—'],
    ['Gender', pretty(user?.gender)],
    ['Role', ROLE_LABEL[user?.role] || user?.role],
    ['Status', pretty(user?.status)],
  ];

  return (
    <div className="page-bg min-h-screen font-sans">
      {/* ----- Top bar ----- */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-4">
          <Brand to={null} />
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8">
        <Alert tone="success" title="You are signed in" className="mb-6">
          The token was saved, the backend recognised it, and your account came back. This page is a
          placeholder — the real dashboard replaces it next.
        </Alert>

        {isOwner && (
          <Alert tone="info" className="mb-6">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <IconShield className="h-4 w-4" />
              Company owner account
            </span>
            <span className="mt-1 block">
              This is the account seeded straight into the database, so it never went through sign-up.
            </span>
          </Alert>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white shadow-card">
          <div className="border-b border-slate-200 px-5 py-4">
            <h1 className="text-lg font-bold text-slate-900">Your account</h1>
            <p className="mt-0.5 text-xs text-slate-500">Straight from the users table.</p>
          </div>

          <dl className="divide-y divide-slate-100">
            {rows.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
                <dt className="w-40 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-400">
                  {label}
                </dt>
                <dd className="min-w-0 break-words text-sm font-semibold text-slate-900">{value}</dd>
              </div>
            ))}

            <div className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <dt className="w-40 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-400">
                Verified
              </dt>
              <dd className="flex flex-wrap gap-2">
                <Badge on={!!user?.email_verified} label="Email" />
                <Badge on={!!user?.phone_verified} label="Phone" />
              </dd>
            </div>
          </dl>
        </div>
      </main>
    </div>
  );
}

function Badge({ on, label }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
        on ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
      }`}
    >
      {on && <IconCheckCircle className="h-3 w-3" />}
      {label} {on ? 'verified' : 'not verified'}
    </span>
  );
}