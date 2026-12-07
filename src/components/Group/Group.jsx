/* =============================================================================================
 *  src/components/Group/Group.jsx
 *  ---------------------------------------------------------------------------------------------
 *  THE GROUP MODULE — a group owner's own area.
 *
 *    1. MemberForm .. add or edit one person
 *    2. Members ..... the roster. THE OWNER IS IN IT, marked "Owner", editable by themselves,
 *                     and never removable. The plan is shown read-only — plan changes go
 *                     through checkout, not this screen.
 *    3. Settings .... the group name and the join code
 *    4. Group ....... the screen that ties the two tabs together
 *
 *  A plain member can open this screen and see who else is in the group, but every button
 *  that changes something is the owner's. The server refuses it too, not just the UI.
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { parseError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Shell from '../Shell';
import {
  StatTiles,
  Alert, Badge, Button, Card, ConfirmDialog, EmptyState, Field, IconCard, IconCheckCircle,
  IconCopy, IconCrown, IconKey, IconPencil, IconRefresh, IconSettings, IconTrash, IconUser,
  IconUsers, IconButton, Input, Loading, Modal, PillTabs, Select, StatCard, StatusBadge,
  Table, Td, Th, ToastStack, Tr, formatDate, initials, rupees, useToast,
} from '../Ui';

const GENDERS = [
  ['', 'Not set'],
  ['male', 'Male'],
  ['female', 'Female'],
  ['other', 'Other'],
  ['prefer_not_to_say', 'Prefer not to say'],
];

/* =============================================================================================
 *  1. MEMBER FORM
 * ============================================================================================= */

const BLANK_MEMBER = {
  full_name: '', email: '', phone: '', date_of_birth: '', gender: '', password: '', status: 'active',
};

function MemberForm({ open, onClose, member, isSelf, canSetStatus, onSaved, toast }) {
  const [form, setForm] = useState(BLANK_MEMBER);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tempPassword, setTempPassword] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setTempPassword('');
    setForm(member
      ? {
          ...BLANK_MEMBER,
          full_name: member.full_name || '',
          email: member.email || '',
          phone: member.phone || '',
          date_of_birth: member.date_of_birth ? String(member.date_of_birth).slice(0, 10) : '',
          gender: member.gender || '',
          status: member.status || 'active',
        }
      : BLANK_MEMBER);
  }, [open, member]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (member?.id) {
        const body = {
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          date_of_birth: form.date_of_birth || null,
          gender: form.gender || null,
        };
        if (canSetStatus && !isSelf) body.status = form.status;
        if (form.password) body.password = form.password;

        await api.patch(`/api/group/members/${member.id}`, body);
        toast?.ok(isSelf ? 'Your details were saved.' : 'Member updated.');
        onSaved?.();
        onClose();
      } else {
        const { data } = await api.post('/api/group/members', {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || null,
          password: form.password || undefined,
        });
        onSaved?.();
        if (data.temporary_password) setTempPassword(data.temporary_password);
        else {
          toast?.ok('Member added.');
          onClose();
        }
      }
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  const ready = form.full_name.trim() && (member ? true : form.email.trim());

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={member ? (isSelf ? 'Your details' : `Edit ${member.full_name}`) : 'Add a member'}
      subtitle={member?.is_owner
        ? 'You are the group owner. Your role and the plan cannot be changed here.'
        : member ? undefined : 'They get their own sign-in and take one seat.'}
      footer={tempPassword
        ? <Button onClick={onClose}>Done</Button>
        : (
          <>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={save} loading={busy} disabled={!ready}>{member ? 'Save changes' : 'Add member'}</Button>
          </>
        )}
    >
      {tempPassword ? (
        <div className="flex flex-col gap-4">
          <Alert tone="success" title="Member added">
            Give them this password. It is shown once and cannot be read again.
          </Alert>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <code className="truncate font-mono text-base font-bold text-slate-900">{tempPassword}</code>
            <Button size="sm" variant="outline" icon={IconCopy} onClick={() => { navigator.clipboard?.writeText(tempPassword); toast?.ok('Copied.'); }}>
              Copy
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            They sign in with <b>{form.email.trim()}</b> and this password, then change it from My account.
          </p>
        </div>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-4">
          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Full name" required>
            <Input autoFocus icon={IconUser} value={form.full_name} onChange={set('full_name')} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email address" required={!member} hint={member ? 'Email cannot be changed here.' : undefined}>
              <Input type="email" value={form.email} disabled={!!member} onChange={set('email')} />
            </Field>
            <Field label="Phone" hint="Optional.">
              <Input type="tel" inputMode="numeric" value={form.phone} onChange={set('phone')} />
            </Field>
          </div>

          {member && (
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
          )}

          {member && canSetStatus && !isSelf && (
            <Field label="Status" hint="A suspended member cannot sign in.">
              <Select value={form.status} onChange={set('status')}>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </Select>
            </Field>
          )}

          <Field
            label={member ? 'New password' : 'Password'}
            hint={member ? 'Leave blank to keep the current one.' : 'Leave blank and one is generated for you.'}
          >
            <Input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
          </Field>
        </form>
      )}
    </Modal>
  );
}

/* =============================================================================================
 *  4. THE GROUP SCREEN
 * ============================================================================================= */

export default function Group() {
  const auth = useAuth();
  const toast = useToast();
  const isOwner = auth.isGroupOwner;

  const [tab, setTab] = useState('members');
  const [info, setInfo] = useState(null);
  const [roster, setRoster] = useState(null);
  const [error, setError] = useState('');

  const [memberForm, setMemberForm] = useState({ open: false, member: null });
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  const [settings, setSettings] = useState({ name: '' });
  const [savingSettings, setSavingSettings] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/api/group');
      setInfo(data);
      setSettings({ name: data.group.name });
      setError('');
    } catch (err) {
      setError(parseError(err));
    }
  }, []);

  const loadRoster = useCallback(async () => {
    try {
      const { data } = await api.get('/api/group/members');
      setRoster(data);
    } catch (err) {
      setError(parseError(err));
      setRoster({ members: [], seats_total: 0, seats_used: 0, seats_free: 0 });
    }
  }, []);

  useEffect(() => { load(); loadRoster(); }, [load, loadRoster]);

  async function removeMember() {
    setBusy(true);
    try {
      await api.delete(`/api/group/members/${removing.id}`);
      setRemoving(null);
      await Promise.all([load(), loadRoster(), auth.refresh()]);
      toast.ok('Member removed. Their seat is free again.');
    } catch (err) {
      setRemoving(null);
      toast.err(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.patch('/api/group', { name: settings.name.trim() });
      await Promise.all([load(), auth.refresh()]);
      toast.ok('Group updated.');
    } catch (err) {
      toast.err(parseError(err));
    } finally {
      setSavingSettings(false);
    }
  }

  async function rotateCode() {
    setSavingSettings(true);
    try {
      const { data } = await api.patch('/api/group', { rotate_join_code: true });
      setInfo((prev) => (prev ? { ...prev, group: { ...prev.group, join_code: data.group.join_code } } : prev));
      await auth.refresh();
      toast.ok('New join code generated. The old one stops working.');
    } catch (err) {
      toast.err(parseError(err));
    } finally {
      setSavingSettings(false);
    }
  }

  const tabs = useMemo(() => {
    const list = [{ key: 'members', label: 'Members', icon: IconUsers, count: roster?.members.length }];
    if (isOwner) list.push({ key: 'settings', label: 'Settings', icon: IconSettings });
    return list;
  }, [isOwner, roster]);

  if (!info) {
    return (
      <Shell title="My group">
        {error ? <Alert tone="danger">{error}</Alert> : <Loading label="Loading your group…" />}
      </Shell>
    );
  }

  const g = info.group;
  const seatsFull = g.seats_free <= 0;

  return (
    <Shell
      title={g.name}
      subtitle={`${g.seats_used} of ${g.seats_total} seats used${info.subscription ? ` · ${info.subscription.plan_name}` : ''}`}
      actions={isOwner && tab === 'members' && (
        <Button icon={IconUser} disabled={seatsFull} onClick={() => setMemberForm({ open: true, member: null })}>
      <StatTiles
        stats={[
          { label: 'Seats used', value: `${info.seats_used} / ${info.seats_total}`, icon: IconUsers },
          { label: 'People', value: (info.members || []).length, icon: IconUsers, tone: 'info' },
        ]}
      />

          Add member
        </Button>
      )}
    >
      <ToastStack toast={toast} />

      {error && <Alert tone="danger" className="mb-4" onClose={() => setError('')}>{error}</Alert>}

      {/* ----- The numbers ----- */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Seats used" value={`${g.seats_used} / ${g.seats_total}`} sub={`${g.seats_free} free`} icon={IconUsers} />
        <StatCard
          label="Plan"
          value={info.subscription?.plan_name || 'None'}
          sub={info.subscription ? `${info.subscription.cycle_label} · ${rupees(info.subscription.total_amount)}` : 'Not subscribed'}
          icon={IconCard}
          tone="info"
        />
        <StatCard
          label="Renews"
          value={info.subscription?.ends_at ? formatDate(info.subscription.ends_at) : '—'}
          sub={info.subscription ? `Started ${formatDate(info.subscription.starts_at)}` : undefined}
          icon={IconRefresh}
          tone="success"
        />
        <StatCard label="Join code" value={g.join_code} sub="Share it to let people join" icon={IconKey} tone="accent" />
      </div>

      {/* The plan is deliberately not editable here. */}
      {isOwner && (
        <Alert tone="info" className="mt-4">
          You can change your own details and the group's details here. The <b>subscription plan</b> is not
          editable from this screen — buying or changing a plan goes through Plan &amp; billing, so there is
          one record of every payment.
        </Alert>
      )}

      <div className="mt-5">
        <PillTabs tabs={tabs} value={tab} onChange={setTab} />
      </div>

      {/* ----- 2. MEMBERS ----- */}
      {tab === 'members' && (
        <Card
          className="mt-5"
          title="Everyone in this group"
          subtitle={isOwner ? 'You are listed here too, as the owner.' : undefined}
          icon={IconUsers}
          padded={false}
        >
          {roster === null ? (
            <Loading />
          ) : !roster.members.length ? (
            <EmptyState icon={IconUsers} title="Nobody here yet">Add your first member to fill a seat.</EmptyState>
          ) : (
            <div className="p-4 sm:p-5">
              {seatsFull && isOwner && (
                <Alert tone="warning" className="mb-4">
                  Every seat is taken. Remove somebody, or buy more seats from Plan &amp; billing, before
                  adding anyone new.
                </Alert>
              )}

              <Table
                minWidth={620}
                head={<><Th>Member</Th><Th>Status</Th><Th>Last signed in</Th><Th align="right">Actions</Th></>}
              >
                {roster.members.map((m) => (
                  <Tr key={m.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <span className={m.is_owner
                          ? 'grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-400 text-xs font-bold text-white'
                          : 'grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500 text-xs font-bold text-white'}>
                          {initials(m.full_name)}
                        </span>
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-slate-900">{m.full_name}</span>
                            {m.is_owner && <Badge tone="accent" icon={IconCrown}>Owner</Badge>}
                            {m.is_you && !m.is_owner && <Badge tone="primary">You</Badge>}
                          </span>
                          <span className="block truncate text-xs text-slate-500">{m.email}</span>
                        </span>
                      </div>
                    </Td>
                    <Td><StatusBadge value={m.status} /></Td>
                    <Td className="whitespace-nowrap text-xs text-slate-500">{formatDate(m.last_login_at, { withTime: true })}</Td>
                    <Td align="right">
                      <span className="inline-flex gap-1.5">
                        {m.can_be_edited && (
                          <IconButton
                            icon={IconPencil}
                            label={m.is_you ? 'Edit your details' : 'Edit'}
                            onClick={() => setMemberForm({ open: true, member: m })}
                          />
                        )}
                        {m.can_be_removed && (
                          <IconButton icon={IconTrash} label="Remove" variant="dangerSoft" onClick={() => setRemoving(m)} />
                        )}
                      </span>
                    </Td>
                  </Tr>
                ))}
              </Table>
            </div>
          )}
        </Card>
      )}

      {/* ----- 3. SETTINGS ----- */}
      {tab === 'settings' && isOwner && (
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <Card title="Group details" icon={IconSettings}>
            <form onSubmit={saveSettings} className="flex flex-col gap-4">
              <Field label="Group or school name" required>
                <Input value={settings.name} onChange={(e) => setSettings({ name: e.target.value })} />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" loading={savingSettings} disabled={settings.name.trim().length < 2}>
                  Save changes
                </Button>
              </div>
            </form>
          </Card>

          <Card title="Join code" subtitle="Anybody with this code can ask to join your group." icon={IconKey}>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <code className="font-mono text-lg font-bold tracking-widest text-slate-900">{g.join_code}</code>
              <Button size="sm" variant="outline" icon={IconCopy} onClick={() => { navigator.clipboard?.writeText(g.join_code); toast.ok('Join code copied.'); }}>
                Copy
              </Button>
            </div>
            <Button variant="dangerSoft" icon={IconRefresh} className="mt-4" loading={savingSettings} onClick={rotateCode}>
              Generate a new code
            </Button>
            <p className="mt-2 text-xs text-slate-500">
              The old code stops working immediately. People already in the group are not affected.
            </p>
          </Card>

          <Card title="Your subscription" subtitle="Read-only here. Changes go through Plan & billing." icon={IconCheckCircle}>
            {!info.subscription ? (
              <p className="text-sm text-slate-500">This group has no active subscription.</p>
            ) : (
              <dl className="flex flex-col gap-2.5 text-sm">
                {[
                  ['Plan', info.subscription.plan_name],
                  ['Billing cycle', info.subscription.cycle_label],
                  ['Seats paid for', info.subscription.seats],
                  ['Amount', rupees(info.subscription.total_amount)],
                  ['Started', formatDate(info.subscription.starts_at)],
                  ['Renews', formatDate(info.subscription.ends_at)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="text-right font-semibold text-slate-900">{value}</dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Status</dt>
                  <dd><StatusBadge value={info.subscription.status} /></dd>
                </div>
              </dl>
            )}
          </Card>
        </div>
      )}

      {/* ----- Dialogs ----- */}
      <MemberForm
        open={memberForm.open}
        member={memberForm.member}
        isSelf={memberForm.member?.id === auth.user?.id}
        canSetStatus={isOwner}
        toast={toast}
        onClose={() => setMemberForm({ open: false, member: null })}
        onSaved={async () => { await Promise.all([load(), loadRoster(), auth.refresh()]); }}
      />

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={removeMember}
        loading={busy}
        confirmLabel="Remove member"
        title={`Remove ${removing?.full_name}?`}
        message="Their account is deleted and their seat becomes free. This cannot be undone."
      />
    </Shell>
  );
}