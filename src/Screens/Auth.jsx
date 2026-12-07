/* =============================================================================================
 *  src/Screens/Auth.jsx
 *  ---------------------------------------------------------------------------------------------
 *  BOTH auth screens live in this one file, because they are the same screen with a different
 *  form. They are still two separate pages with their own URLs:
 *
 *        /signin   ->  <SignIn />     exported from SECTION 5
 *        /signup   ->  <SignUp />     exported from SECTION 6
 *
 *  Styled to match Welcome.jsx: same blob backdrop, same brand lockup, same motion, same fluid
 *  clamp() sizing. Locked to one viewport height — the PAGE never scrolls.
 *
 *  Sign-up has seven fields and cannot shrink to fit a 667px phone, so the CARD BODY scrolls
 *  inside a fixed shell. The frame, brand, back button and footer stay put; only the fields
 *  move, and only when they have to. On a normal desktop there is nothing to scroll at all.
 *
 *  Sections:
 *    1. Motion + helpers
 *    2. Backdrop
 *    3. Shell ........... back button, brand, left pitch, the card itself
 *    4. VerifiedField ... an email or phone box that sends and checks its own code
 *    5. SignIn .......... email or phone + password
 *    6. SignUp .......... ONE screen: name, date of birth, gender, email, phone, password
 *
 *  Sign-up is deliberately a single screen — no steps, no wizard. The email and phone boxes
 *  verify themselves in place, and the password fields stay locked until both show a tick.
 * ============================================================================================= */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { parseError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  Alert,
  Button,
  Field,
  FullPageLoader,
  IconArrow,
  IconAtSign,
  IconCap,
  IconCheckCircle,
  IconMail,
  IconPhone,
  IconShield,
  IconUser,
  IconUsers,
  Input,
  PasswordInput,
  Select,
} from '../components/Ui';

/* =============================================================================================
 *  1. MOTION + HELPERS
 *  Same keyframes as Welcome.jsx so the two screens feel like one product. Kept local rather
 *  than in tailwind.config, so this file stays self-contained.
 * ============================================================================================= */

const KEYFRAMES = `
@keyframes apRise { from { opacity:0; transform:translateY(16px) } to { opacity:1; transform:none } }
@keyframes apIn   { from { opacity:0; transform:translateY(8px) }  to { opacity:1; transform:none } }

.ap-rise { opacity:0; animation:apRise .6s cubic-bezier(.22,1,.36,1) forwards }
.ap-in   { animation:apIn .4s cubic-bezier(.22,1,.36,1) }

/* A quiet scrollbar for the card body — present when needed, invisible when not. */
.ap-scroll { scrollbar-width:thin; scrollbar-color:#cbd5e1 transparent; overscroll-behavior:contain }
.ap-scroll::-webkit-scrollbar { width:6px }
.ap-scroll::-webkit-scrollbar-track { background:transparent }
.ap-scroll::-webkit-scrollbar-thumb { background:#cbd5e1; border-radius:999px }
.ap-scroll::-webkit-scrollbar-thumb:hover { background:#94a3b8 }

@media (prefers-reduced-motion: reduce) {
  .ap-rise,.ap-in { animation:none !important; opacity:1 !important; transform:none !important }
}
`;

const rise = (delay = 0) => ({ animationDelay: `${delay}ms` });

const PITCH = [
  {
    icon: IconShield,
    title: 'Real verification',
    text: 'A code goes to your email and your phone before the account exists.',
  },
  {
    icon: IconCheckCircle,
    title: 'Only your syllabuses',
    text: 'Academic books appear when your plan covers that board.',
  },
  {
    icon: IconUsers,
    title: 'Groups included',
    text: 'Buy seats, add your team, and keep your own private shelf.',
  },
];

/* =============================================================================================
 *  2. BACKDROP
 * ============================================================================================= */

function Backdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -right-[14%] -top-[26%] h-[52vw] w-[52vw] rounded-full bg-gradient-to-br from-brand-100/70 to-brand-50/30" />
      <div className="absolute right-[10%] top-[6%] h-[28vw] w-[28vw] rounded-full bg-brand-50/80" />
      <div className="absolute -left-[12%] top-[34%] h-[26vw] w-[26vw] rounded-full bg-accent-50/60" />
    </div>
  );
}

/* =============================================================================================
 *  3. SHELL
 *  Fixed frame: top bar with the back button and brand, the pitch on the left from lg, and the
 *  card on the right. Only `children` — the form — is allowed to scroll.
 * ============================================================================================= */

function AuthShell({ title, subtitle, footer, children }) {
  const navigate = useNavigate();

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-white font-sans">
      <style>{KEYFRAMES}</style>
      <Backdrop />

      {/* ---------- top bar ---------- */}
      <header className="ap-rise relative z-20 mx-auto flex w-full max-w-[1280px] shrink-0 items-center justify-between gap-3 px-[clamp(1rem,4vw,2.5rem)] pb-[clamp(.4rem,1.2vh,1rem)] pt-[clamp(1rem,3vh,2.25rem)]">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="group inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-[clamp(.78rem,2.8vw,.9rem)] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <IconArrow className="h-4 w-4 rotate-180 transition-transform group-hover:-translate-x-0.5" />
          Back
        </button>

        <Link to="/" className="flex items-center gap-2.5" aria-label="Lesson Plan home">
          <span className="grid h-[clamp(32px,4.4vh,46px)] w-[clamp(32px,4.4vh,46px)] place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/25">
            <IconCap className="h-[55%] w-[55%]" />
          </span>
          <span className="leading-none">
            <span className="block text-[clamp(.95rem,3.4vw,1.25rem)] font-extrabold tracking-tight text-slate-900">
              Lesson Plan
            </span>
            <span className="mt-1 block text-[clamp(.46rem,1.5vw,.6rem)] font-bold uppercase tracking-[.22em] text-slate-400">
              by SmartEdz
            </span>
          </span>
        </Link>

        {/* Balances the brand so it sits optically centred against the Back button. */}
        <span aria-hidden className="w-[64px] shrink-0 sm:w-[76px]" />
      </header>

      {/* ---------- body ----------
          h-full on the row is what makes max-h-full below mean anything: a percentage height
          needs a definite parent, and `items-center` alone leaves the row content-sized, which
          is why the card used to run off the bottom of the screen instead of capping. */}
      <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-[clamp(1rem,4vw,2.5rem)] pb-[clamp(.75rem,2.5vh,2rem)]">
        <div className="flex h-full w-full max-w-[1180px] items-center justify-center gap-[clamp(1.5rem,4vw,3.5rem)]">
          {/* ----- left: the pitch. Capped so it never stretches into empty space. ----- */}
          <div className="ap-rise hidden min-w-0 max-w-[440px] flex-1 lg:block" style={rise(80)}>
            <h1 className="text-[clamp(1.75rem,2.9vw,2.6rem)] font-extrabold leading-[1.1] tracking-tight text-slate-900">
              Everything you teach,
              <br />
              on <span className="text-brand-600">one shelf</span>.
            </h1>

            <p className="mt-[clamp(.7rem,1.5vh,1.1rem)] text-[clamp(.85rem,1vw,1rem)] leading-relaxed text-slate-500">
              Choose the syllabuses you work with and Lesson Plan filters the whole library down to the
              books you actually need.
            </p>

            <ul className="mt-[clamp(1rem,2.6vh,1.8rem)] flex flex-col gap-[clamp(.7rem,1.8vh,1.2rem)]">
              {PITCH.map(({ icon: Icon, title: t, text }) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="grid h-[clamp(32px,3.6vh,42px)] w-[clamp(32px,3.6vh,42px)] shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                    <Icon className="h-[48%] w-[48%]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[clamp(.85rem,.98vw,1rem)] font-bold text-slate-900">{t}</span>
                    <span className="block text-[clamp(.75rem,.88vw,.9rem)] leading-relaxed text-slate-500">
                      {text}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* ----- right: the card ----- */}
          <div className="flex h-full min-h-0 w-full flex-col justify-center lg:w-auto lg:max-w-[600px] lg:flex-[1.15]">
            <div className="ap-rise flex max-h-full min-h-0 flex-col" style={rise(160)}>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white/95 shadow-[0_24px_60px_-24px_rgba(15,23,42,.28)] backdrop-blur">
                <div className="shrink-0 px-[clamp(1.1rem,2.6vw,2rem)] pb-[clamp(.6rem,1.3vh,1rem)] pt-[clamp(1.1rem,2.6vh,1.9rem)]">
                  <h2 className="text-[clamp(1.2rem,4vw,1.6rem)] font-extrabold tracking-tight text-slate-900">
                    {title}
                  </h2>
                  <p className="mt-1 text-[clamp(.78rem,2.8vw,.9rem)] leading-snug text-slate-500">{subtitle}</p>
                </div>

                {/* The only scrollable region on the page — and only when it has to be. */}
                <div className="ap-scroll min-h-0 flex-1 overflow-y-auto px-[clamp(1.1rem,2.6vw,2rem)] pb-[clamp(1.1rem,2.6vh,1.9rem)]">
                  {children}
                </div>
              </div>

              <p className="shrink-0 pt-[clamp(.6rem,1.6vh,1rem)] text-center text-[clamp(.76rem,2.8vw,.88rem)] text-slate-500">
                {footer}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/* =============================================================================================
 *  4. VERIFIED FIELD
 *  ---------------------------------------------------------------------------------------------
 *  One self-contained box. Type an address -> Send code -> type the code -> Verify -> tick.
 *  It tells the screen above it the result through onVerified(ticket), and locks itself once
 *  verified. Editing the address afterwards clears the tick and starts again, so you can never
 *  register an address you did not verify.
 * ============================================================================================= */

function VerifiedField({ channel, label, placeholder, hint, value, onChange, onVerified, inputMode }) {
  const [stage, setStage] = useState('idle');   // idle -> sent -> done
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [wait, setWait] = useState(0);          // seconds until Resend is allowed
  const codeRef = useRef(null);

  const Icon = channel === 'email' ? IconMail : IconPhone;
  const done = stage === 'done';

  /* The resend countdown. */
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  function handleChange(next) {
    onChange(next);
    if (stage !== 'idle') {
      setStage('idle');
      setCode('');
      setNote('');
      onVerified(null);          // the tick goes away
    }
    setError('');
  }

  /* Unlocks a verified box so a different address can be used. Without this you would have
     to reload the whole form and type everything again just to change your mind. */
  function startOver() {
    setStage('idle');
    setCode('');
    setNote('');
    setError('');
    setWait(0);
    onVerified(null);
  }

  async function send() {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const { data } = await api.post('/api/auth/send-otp', { channel, value });
      setStage('sent');
      setWait(data.resend_in_seconds || 45);
      setNote(
        data.dev_code
          ? `Your code is ${data.dev_code} — shown here because no ${
              channel === 'email' ? 'email' : 'SMS'
            } provider is set up yet.`
          : `We sent a code to ${data.destination}. It lasts ${data.expires_in_minutes} minutes.`
      );
      setTimeout(() => codeRef.current?.focus(), 60);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/api/auth/verify-otp', { channel, value, code });
      setStage('done');
      setNote('');
      onVerified(data.ticket);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Field label={label} required hint={!done && stage === 'idle' ? hint : undefined} error={error || undefined}>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <Input
              icon={Icon}
              type={channel === 'email' ? 'email' : 'tel'}
              inputMode={inputMode}
              autoComplete={channel === 'email' ? 'email' : 'tel'}
              placeholder={placeholder}
              value={value}
              disabled={done}
              invalid={!!error}
              onChange={(e) => handleChange(e.target.value)}
            />
          </div>

          {done ? (
            <div className="flex shrink-0 items-center gap-1">
              <span className="flex items-center gap-1.5 rounded-xl bg-green-50 px-3 py-2.5 text-[13px] font-bold text-green-700">
                <IconCheckCircle className="h-4 w-4" />
                <span className="hidden sm:inline">Verified</span>
              </span>
              <button
                type="button"
                onClick={startOver}
                className="rounded-xl px-2 py-2.5 text-[13px] font-semibold text-slate-500 underline-offset-2 transition hover:text-brand-600 hover:underline"
              >
                Change
              </button>
            </div>
          ) : (
            <Button
              type="button"
              variant={stage === 'sent' ? 'outline' : 'soft'}
              className="shrink-0"
              loading={busy && stage === 'idle'}
              disabled={!value || (stage === 'sent' && wait > 0)}
              onClick={send}
            >
              {stage === 'sent' ? (wait > 0 ? `${wait}s` : 'Resend') : 'Send code'}
            </Button>
          )}
        </div>
      </Field>

      {stage === 'sent' && (
        <div className="ap-in mt-2.5 rounded-xl bg-brand-50 p-3">
          {note && <p className="mb-2 text-xs font-medium text-brand-700">{note}</p>}
          <div className="flex gap-2">
            <input
              ref={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="6 digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => e.key === 'Enter' && code.length === 6 && verify()}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center text-base font-bold tracking-[0.45em] outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25"
            />
            <Button type="button" className="shrink-0" loading={busy} disabled={code.length !== 6} onClick={verify}>
              Verify
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* =============================================================================================
 *  5. SIGN IN                                                                        /signin
 * ============================================================================================= */

export function SignIn() {
  const navigate = useNavigate();
  /* Pull out the pieces we use. Taking the whole `auth` object would make the useEffect
     below re-run on every render, which eslint rightly complains about. */
  const { user, loading, signIn, homeFor } = useAuth();

  const [form, setForm] = useState({ identifier: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /* Already signed in? Do not show this screen at all. */
  useEffect(() => {
    if (!loading && user) navigate(homeFor(), { replace: true });
  }, [loading, user, homeFor, navigate]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const signedIn = await signIn(form.identifier.trim(), form.password);
      navigate(homeFor(signedIn), { replace: true });
    } catch (err) {
      setError(parseError(err, 'Could not sign you in.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <FullPageLoader label="Opening Lesson Plan…" />;

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in with your email address or your phone number."
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="font-bold text-brand-600 hover:text-brand-700">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-[clamp(.6rem,1.5vh,.95rem)]" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}

        <Field label="Email or phone" required>
          <Input
            icon={IconAtSign}
            autoComplete="username"
            placeholder="you@school.in  or  98765 43210"
            value={form.identifier}
            onChange={(e) => setForm((f) => ({ ...f, identifier: e.target.value }))}
          />
        </Field>

        <Field label="Password" required>
          <PasswordInput
            autoComplete="current-password"
            placeholder="Your password"
            show={show}
            onToggleShow={() => setShow((v) => !v)}
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          />
        </Field>

        <Button
          type="submit"
          size="lg"
          iconRight={IconArrow}
          loading={busy}
          disabled={!form.identifier || !form.password}
        >
          Sign in
        </Button>
      </form>
    </AuthShell>
  );
}

/* =============================================================================================
 *  6. SIGN UP                                                                        /signup
 * ============================================================================================= */

const GENDERS = [
  ['', 'Select'],
  ['male', 'Male'],
  ['female', 'Female'],
  ['other', 'Other'],
  ['prefer_not_to_say', 'Prefer not to say'],
];

export function SignUp() {
  const navigate = useNavigate();
  const { user, loading, adoptSession, homeFor } = useAuth();

  const [form, setForm] = useState({
    full_name: '',
    date_of_birth: '',
    gender: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  /* The two proofs handed back by the Verify buttons. Both must exist to submit. */
  const [emailTicket, setEmailTicket] = useState(null);
  const [phoneTicket, setPhoneTicket] = useState(null);

  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (!loading && user) navigate(homeFor(), { replace: true });
  }, [loading, user, homeFor, navigate]);

  const verified = !!emailTicket && !!phoneTicket;

  const missing = useMemo(() => {
    const list = [];
    if (!form.full_name.trim()) list.push('full name');
    if (!form.date_of_birth) list.push('date of birth');
    if (!form.gender) list.push('gender');
    return list;
  }, [form.full_name, form.date_of_birth, form.gender]);

  const passwordProblem = useMemo(() => {
    if (!form.password) return '';
    if (form.password.length < 8) return 'At least 8 characters.';
    if (form.confirmPassword && form.confirmPassword !== form.password) return 'The two passwords do not match.';
    return '';
  }, [form.password, form.confirmPassword]);

  const ready =
    verified && !missing.length && form.password.length >= 8 && form.confirmPassword === form.password;

  async function submit(e) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/api/auth/register', {
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth,
        gender: form.gender,
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        emailTicket,
        phoneTicket,
      });
      adoptSession(data.token, data.user);
      /* homeFor() decides where a signed-in person starts. Never hard-code a path here —
         if that path is ever renamed or removed, a brand new account lands on a dead route. */
      navigate(homeFor(data.user), { replace: true });
    } catch (err) {
      setError(parseError(err, 'Could not create your account.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <FullPageLoader label="Opening Lesson Plan…" />;

  const today = new Date().toISOString().slice(0, 10);

  return (
    <AuthShell
      title="Create your account"
      subtitle="Verify your email and phone, set a password, and you are in."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/signin" className="font-bold text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-[clamp(.6rem,1.5vh,.95rem)]" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}

        {/* ----- About you ----- */}
        <Field label="Full name" required>
          <Input
            icon={IconUser}
            autoComplete="name"
            placeholder="Virat Kohli"
            value={form.full_name}
            onChange={set('full_name')}
          />
        </Field>

        <div className="grid gap-[clamp(.6rem,1.5vh,.95rem)] sm:grid-cols-2">
          <Field label="Date of birth" required>
            <Input type="date" max={today} value={form.date_of_birth} onChange={set('date_of_birth')} />
          </Field>
          <Field label="Gender" required>
            <Select value={form.gender} onChange={set('gender')}>
              {GENDERS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {/* ----- Verification ----- */}
        <VerifiedField
          channel="email"
          label="Email address"
          placeholder="you@school.in"
          hint="We send a code here to make sure it is really yours."
          value={form.email}
          onChange={(v) => setForm((f) => ({ ...f, email: v }))}
          onVerified={setEmailTicket}
        />

        <VerifiedField
          channel="sms"
          label="Phone number"
          placeholder="98765 43210"
          hint="Indian numbers get +91 added automatically."
          inputMode="numeric"
          value={form.phone}
          onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
          onVerified={setPhoneTicket}
        />

        {/* ----- Password, unlocked by the two ticks -----
             One compact row rather than a paragraph plus chips — same information, a third
             of the height, which is what lets the whole form sit on one screen. */}
        {!verified ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5">
            <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-slate-500">
              Verify both to unlock the password boxes.
            </p>
            <span className="flex shrink-0 gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  emailTicket ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {emailTicket ? <IconCheckCircle className="h-3 w-3" /> : <IconMail className="h-3 w-3" />}
                Email
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  phoneTicket ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {phoneTicket ? <IconCheckCircle className="h-3 w-3" /> : <IconPhone className="h-3 w-3" />}
                Phone
              </span>
            </span>
          </div>
        ) : (
          <div className="ap-in flex flex-col gap-[clamp(.6rem,1.5vh,.95rem)]">
            <Alert tone="success">Both verified. Set a password and you are done.</Alert>

            <Field label="Password" required hint="At least 8 characters." error={passwordProblem || undefined}>
              <PasswordInput
                autoComplete="new-password"
                placeholder="Choose a password"
                show={show}
                onToggleShow={() => setShow((v) => !v)}
                invalid={!!passwordProblem}
                value={form.password}
                onChange={set('password')}
              />
            </Field>

            <Field label="Confirm password" required>
              <PasswordInput
                autoComplete="new-password"
                placeholder="Type it once more"
                show={show}
                onToggleShow={() => setShow((v) => !v)}
                value={form.confirmPassword}
                onChange={set('confirmPassword')}
              />
            </Field>
          </div>
        )}

        {verified && !!missing.length && <Alert tone="warning">Still needed: {missing.join(', ')}.</Alert>}

        <Button type="submit" size="lg" iconRight={IconArrow} loading={busy} disabled={!ready}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}

export default SignIn;