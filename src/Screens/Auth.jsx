/* =============================================================================================
 *  src/Screens/Auth.jsx
 *  ---------------------------------------------------------------------------------------------
 *  BOTH auth screens live in this one file, because they are the same screen with a different
 *  form. They are still two separate pages with their own URLs:
 *
 *        /signin   ->  <SignIn />     exported from SECTION 2
 *        /signup   ->  <SignUp />     exported from SECTION 3
 *
 *  Sections:
 *    1. VerifiedField .. an email or phone box that sends and checks its own code
 *    2. SignIn ......... email or phone + password
 *    3. SignUp ......... ONE screen: name, date of birth, gender, email, phone, password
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
  AuthLayout,
  Button,
  Field,
  FullPageLoader,
  IconArrow,
  IconAtSign,
  IconCheckCircle,
  IconMail,
  IconPhone,
  IconUser,
  Input,
  PasswordInput,
  Select,
} from '../components/Ui';

/* =============================================================================================
 *  1. VERIFIED FIELD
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
        <div className="animate-fade-up mt-2.5 rounded-xl bg-brand-50 p-3">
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
 *  2. SIGN IN                                                                        /signin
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
    <AuthLayout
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
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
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
    </AuthLayout>
  );
}

/* =============================================================================================
 *  3. SIGN UP                                                                        /signup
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
    <AuthLayout
      title="Create your account"
      subtitle="One screen. Verify your email and phone, set a password, and you are in."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/signin" className="font-bold text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}

        {/* ----- About you ----- */}
        <Field label="Full name" required>
          <Input
            icon={IconUser}
            autoComplete="name"
            placeholder="Vinay Naik Bukke"
            value={form.full_name}
            onChange={set('full_name')}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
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

        <hr className="border-slate-200" />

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

        <hr className="border-slate-200" />

        {/* ----- Password, unlocked by the two ticks ----- */}
        {!verified ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3.5">
            <p className="text-[13px] leading-relaxed text-slate-500">
              Verify your <b>email</b> and your <b>phone</b> above and the password boxes open up here.
            </p>
            <div className="mt-2.5 flex gap-2">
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
            </div>
          </div>
        ) : (
          <div className="animate-fade-up flex flex-col gap-4">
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
    </AuthLayout>
  );
}

export default SignIn;