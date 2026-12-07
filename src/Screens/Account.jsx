/* =============================================================================================
 *  src/Screens/Account.jsx
 *  ---------------------------------------------------------------------------------------------
 *  "My account" — the same screen for every role.
 *
 *    1. Your details     name, date of birth, gender, phone
 *    2. How you sign in  email and phone, with their verified ticks
 *    3. Password
 *
 *  Your email address is not changeable here: a new address needs a fresh verification code,
 *  which is its own flow. Changing your phone clears its tick until it is verified again.
 * ============================================================================================= */

import { useEffect, useState } from 'react';
import api, { parseError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Shell from '../components/Shell';
import {
  Alert, Badge, Button, Card, Field, IconCheckCircle, IconKey, IconMail, IconPhone,
  IconSettings, IconShield, IconUser, Input, Select, ToastStack, formatDate, useToast,
} from '../components/Ui';

const GENDERS = [
  ['', 'Not set'],
  ['male', 'Male'],
  ['female', 'Female'],
  ['other', 'Other'],
  ['prefer_not_to_say', 'Prefer not to say'],
];

const ROLE_LABEL = {
  owner: 'Company owner',
  team: 'Team member',
  individual: 'Individual plan',
  group_owner: 'Group owner',
  group_member: 'Group member',
};

export default function Account() {
  const auth = useAuth();
  const toast = useToast();

  const [form, setForm] = useState({ full_name: '', date_of_birth: '', gender: '', phone: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  useEffect(() => {
    if (!auth.user) return;
    setForm({
      full_name: auth.user.full_name || '',
      date_of_birth: auth.user.date_of_birth ? String(auth.user.date_of_birth).slice(0, 10) : '',
      gender: auth.user.gender || '',
      phone: auth.user.phone || '',
    });
  }, [auth.user]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function saveProfile(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.patch('/api/auth/me', form);
      await auth.refresh();
      toast.ok('Your details were saved.');
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwBusy(true);
    setPwError('');
    try {
      await api.post('/api/auth/change-password', pw);
      setPw({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.ok('Password updated.');
    } catch (err) {
      setPwError(parseError(err));
    } finally {
      setPwBusy(false);
    }
  }

  const user = auth.user;
  const roleLabel = ROLE_LABEL[user?.role] || user?.role;

  return (
    <Shell title="My account" subtitle="Your details, your sign-in and your password." titleIcon={IconSettings}>
      <ToastStack toast={toast} />

      

      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        {/* ----- 1. Your details ----- */}
        <Card title="Your details" subtitle="This is the name other people see." icon={IconSettings}>
          <form onSubmit={saveProfile} className="flex flex-col gap-4">
            {error && <Alert tone="danger" onClose={() => setError('')}>{error}</Alert>}

            <Field label="Full name" required>
              <Input icon={IconUser} value={form.full_name} onChange={set('full_name')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Date of birth">
                <Input type="date" max={new Date().toISOString().slice(0, 10)} value={form.date_of_birth} onChange={set('date_of_birth')} />
              </Field>
              <Field label="Gender">
                <Select value={form.gender} onChange={set('gender')}>
                  {GENDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </Select>
              </Field>
            </div>

            <Field label="Phone number" hint="Changing this clears its verified tick until you verify it again.">
              <Input icon={IconPhone} type="tel" inputMode="numeric" value={form.phone} onChange={set('phone')} />
            </Field>

            <div className="flex justify-end">
              <Button type="submit" loading={saving} disabled={!form.full_name.trim()}>Save changes</Button>
            </div>
          </form>
        </Card>

        <div className="flex flex-col gap-5">
          {/* ----- 2. How you sign in ----- */}
          <Card title="How you sign in" icon={IconShield}>
            <ul className="flex flex-col gap-3">
              <li className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <IconMail className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{user?.email}</p>
                  <Badge tone={user?.email_verified ? 'success' : 'warning'} icon={user?.email_verified ? IconCheckCircle : undefined} className="mt-1">
                    {user?.email_verified ? 'Verified' : 'Not verified'}
                  </Badge>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <IconPhone className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{user?.phone || 'Not set'}</p>
                  <Badge tone={user?.phone_verified ? 'success' : 'warning'} icon={user?.phone_verified ? IconCheckCircle : undefined} className="mt-1">
                    {user?.phone_verified ? 'Verified' : 'Not verified'}
                  </Badge>
                </div>
              </li>
            </ul>

            <hr className="my-4 border-slate-200" />

            <dl className="flex flex-col gap-2 text-sm">
              {[
                ['Role', roleLabel],
                ...(auth.group ? [['Group', auth.group.name]] : []),
                ['Joined', formatDate(user?.created_at)],
                ['Last signed in', formatDate(user?.last_login_at, { withTime: true })],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="truncate font-semibold text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Your email address cannot be changed here — a new one would need a fresh verification code.
            </p>
          </Card>

          {/* ----- 3. Password ----- */}
          <Card title="Password" subtitle="At least 8 characters." icon={IconKey}>
            <form onSubmit={changePassword} className="flex flex-col gap-4">
              {pwError && <Alert tone="danger" onClose={() => setPwError('')}>{pwError}</Alert>}

              <Field label="Current password" required>
                <Input type="password" autoComplete="current-password" value={pw.currentPassword}
                  onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} />
              </Field>
              <Field label="New password" required>
                <Input type="password" autoComplete="new-password" value={pw.newPassword}
                  onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} />
              </Field>
              <Field
                label="Confirm new password"
                required
                error={pw.confirmPassword && pw.confirmPassword !== pw.newPassword ? 'The two passwords do not match.' : undefined}
              >
                <Input type="password" autoComplete="new-password" value={pw.confirmPassword}
                  onChange={(e) => setPw((p) => ({ ...p, confirmPassword: e.target.value }))} />
              </Field>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  icon={IconKey}
                  loading={pwBusy}
                  disabled={!pw.currentPassword || pw.newPassword.length < 8 || pw.newPassword !== pw.confirmPassword}
                >
                  Change password
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </Shell>
  );
}