/* =============================================================================================
 *  src/Screens/Team.jsx
 *  ---------------------------------------------------------------------------------------------
 *  USERS AND ROLES — one screen, used by both sides:
 *
 *     YOU (company owner)   your staff logins and what each may touch
 *     A GROUP OWNER         the people in their school and what each may touch
 *
 *  Neither ever sees the other's. The backend decides which side you are on from your own
 *  account, so this screen simply asks and renders what comes back — there is no "which scope
 *  am I?" flag for it to get wrong, and nothing it could send to look at the wrong side.
 *
 *  SECTIONS
 *     1. PEOPLE TAB        the list, add, edit, remove
 *     2. PERSON FORM       one modal for both adding and editing
 *     3. ROLES TAB         the list of roles, add, rename, remove
 *     4. PERMISSION GRID   the tick boxes, one row per module
 *     5. THE SCREEN        tabs, loading, and what it does on error
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { PageFrame } from '../components/Shell';
import api, { parseError } from '../api/client';
import {
  StatTiles,
  Alert, Badge, Button, Card, Checkbox, ConfirmDialog, EmptyState, Field, IconCrown, IconKey,
  IconPencil, IconPlus, IconShield, IconTrash, IconUsers, Input, Loading, Modal, PillTabs,
  Select, StatusBadge, Table, Td, Th, Tr, ToastStack, formatDate, initials, useToast,
} from '../components/Ui';

/* =============================================================================================
 *  1. PEOPLE TAB
 * ============================================================================================= */

function PeopleTab({ scope, roles, can, toast, onChanged }) {
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);   // a person row, or {} for "new"
  const [removing, setRemoving] = useState(null);
  const [newPassword, setNewPassword] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/api/team');
      setPeople(data.people || []);
    } catch (e) {
      setError(parseError(e));
      setPeople([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function remove(person) {
    try {
      const { data } = await api.delete(`/api/team/${person.id}`);
      toast.ok(data.message);
      setRemoving(null);
      load();
      onChanged?.();
    } catch (e) {
      toast.err(parseError(e));
      setRemoving(null);
    }
  }

  if (!people) return <Loading label="Opening the list…" />;

  const noun = scope === 'group' ? 'member' : 'team member';

  return (
    <>
      {error && <Alert tone="danger" className="mb-4" onClose={() => setError('')}>{error}</Alert>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-500">
          {people.length} {people.length === 1 ? 'person' : 'people'}
          {scope === 'group' ? ' in your group' : ' on your team'}.
        </p>
        {can('team', 'add') && (
          <Button icon={IconPlus} onClick={() => setEditing({})}>Add {noun}</Button>
        )}
      </div>

      {people.length === 0 ? (
        <EmptyState
          icon={IconUsers}
          title={`No ${noun}s yet`}
          body={`Add one and they can sign in straight away with the password you are shown.`}
          action={can('team', 'add') && <Button icon={IconPlus} onClick={() => setEditing({})}>Add {noun}</Button>}
        />
      ) : (
        <Card padded={false}>
          <Table
            minWidth={620}
            head={<>
              <Th>Name</Th>
              <Th className="hidden sm:table-cell">Role</Th>
              <Th className="hidden lg:table-cell">Last signed in</Th>
              <Th>Status</Th>
              <Th align="right">Actions</Th>
            </>}
          >
            {people.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                        {initials(p.full_name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-ink-800">{p.full_name}</span>
                          {p.is_scope_owner && <IconCrown className="h-4 w-4 shrink-0 text-accent-500" />}
                          {p.is_you && <Badge tone="brand">You</Badge>}
                        </div>
                        <div className="truncate text-xs text-ink-500">{p.email}</div>
                        {/* The role lives under the name on a phone, where the column is hidden. */}
                        <div className="mt-0.5 text-xs text-ink-500 sm:hidden">{p.role_name || 'No role'}</div>
                      </div>
                    </div>
                  </Td>
                  <Td className="hidden sm:table-cell">
                    {p.role_name
                      ? <Badge tone={p.role_is_locked ? 'accent' : 'ink'}>{p.role_name}</Badge>
                      : <span className="text-xs text-ink-400">No role</span>}
                  </Td>
                  <Td className="hidden lg:table-cell text-ink-500">
                    {p.last_login_at ? formatDate(p.last_login_at) : 'Never'}
                  </Td>
                  <Td><StatusBadge value={p.status} /></Td>
                  <Td className="text-right">
                    {/* The owner account is not editable here, on purpose — it is the one login
                        that must always work, so it cannot be suspended or deleted by mistake. */}
                    {p.is_scope_owner ? (
                      <span className="text-xs text-ink-400">Owner</span>
                    ) : (
                      <div className="flex justify-end gap-1">
                        {can('team', 'edit') && (
                          <button
                            type="button"
                            onClick={() => setEditing(p)}
                            aria-label={`Edit ${p.full_name}`}
                            className="rounded-lg p-2 text-ink-500 hover:bg-ink-50 hover:text-ink-800"
                          >
                            <IconPencil className="h-4 w-4" />
                          </button>
                        )}
                        {can('team', 'delete') && !p.is_you && (
                          <button
                            type="button"
                            onClick={() => setRemoving(p)}
                            aria-label={`Remove ${p.full_name}`}
                            className="rounded-lg p-2 text-ink-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <IconTrash className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </Td>
              </Tr>
            ))}
          </Table>
        </Card>
      )}

      {editing && (
        <PersonForm
          person={editing}
          roles={roles}
          scope={scope}
          onClose={() => setEditing(null)}
          onSaved={(result) => {
            setEditing(null);
            if (result?.temporary_password) {
              setNewPassword({ name: result.person.full_name, password: result.temporary_password });
            } else {
              toast.ok(result?.message || 'Saved.');
            }
            load();
            /* Roles carry a head-count. Adding or moving somebody changes it, so the Roles tab
               must be refetched too — otherwise it shows "0 people" for a role that now has
               one, and only a full page reload puts it right. */
            onChanged?.();
          }}
        />
      )}

      {/* Shown once and never again — it is not stored anywhere it could be read back. */}
      <Modal open={!!newPassword} onClose={() => setNewPassword(null)} title="Give them this password">
        {newPassword && (
          <div className="space-y-4">
            <p className="text-sm text-ink-600">
              <span className="font-semibold text-ink-800">{newPassword.name}</span> can sign in now.
              This password is shown once — copy it before you close this box. If it is lost, open
              their row and set a new one.
            </p>
            <div className="flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-4 py-3">
              <IconKey className="h-4 w-4 shrink-0 text-ink-500" />
              <code className="select-all break-all font-mono text-sm font-semibold text-ink-800">
                {newPassword.password}
              </code>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setNewPassword(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => remove(removing)}
        tone="danger"
        title={`Remove ${removing?.full_name}?`}
        body="They will not be able to sign in again. Anything they added stays where it is."
        confirmLabel="Remove"
      />
    </>
  );
}

/* =============================================================================================
 *  2. PERSON FORM — one modal for adding and for editing
 * ============================================================================================= */

function PersonForm({ person, roles, scope, onClose, onSaved }) {
  const isNew = !person.id;
  const [form, setForm] = useState({
    full_name: person.full_name || '',
    email: person.email || '',
    phone: person.phone || '',
    role_id: person.role_id || '',
    status: person.status || 'active',
    password: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  /* Owner roles are deliberately missing from this list. An owner is made by being the company
     or by buying a group plan, never by being handed the role on this screen. */
  const grantable = roles.filter((r) => !r.is_locked);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    let saved = null;
    try {
      const body = {
        full_name: form.full_name,
        phone: form.phone || null,
        role_id: form.role_id || null,
      };
      if (form.password) body.password = form.password;

      let data;
      if (isNew) {
        body.email = form.email;
        ({ data } = await api.post('/api/team', body));
      } else {
        body.status = form.status;
        ({ data } = await api.patch(`/api/team/${person.id}`, body));
      }
      saved = data;
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }

    /* onSaved() is called OUTSIDE the try on purpose. Inside it, any mistake in the parent's
       callback would be caught here and shown as "could not save" — on a record that saved
       perfectly well. The save either worked or it did not; what the screen does next is a
       separate matter. */
    if (saved) onSaved(saved);
  }

  return (
    <Modal open onClose={onClose} title={isNew ? `Add ${scope === 'group' ? 'a member' : 'a team member'}` : person.full_name}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError('')}>{error}</Alert>}

        <Field label="Full name" required>
          <Input value={form.full_name} onChange={set('full_name')} placeholder="Meera Sharma" required />
        </Field>

        <Field
          label="Email address"
          required={isNew}
          hint={isNew ? 'They sign in with this.' : 'The sign-in address cannot be changed here.'}
        >
          <Input
            type="email"
            value={form.email}
            onChange={set('email')}
            placeholder="meera@school.in"
            required={isNew}
            disabled={!isNew}
          />
        </Field>

        <Field label="Phone number" hint="Optional.">
          <Input value={form.phone} onChange={set('phone')} placeholder="9876543210" />
        </Field>

        <Field label="Role" hint="What they are allowed to do. Change it any time.">
          <Select value={form.role_id} onChange={set('role_id')}>
            <option value="">No role — they can sign in but see almost nothing</option>
            {grantable.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </Select>
        </Field>

        {!isNew && (
          <Field label="Status" hint="Suspending somebody blocks them without deleting anything.">
            <Select value={form.status} onChange={set('status')}>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </Select>
          </Field>
        )}

        <Field
          label={isNew ? 'Password' : 'New password'}
          hint={isNew
            ? 'Leave this empty and one is made for you, shown once after saving.'
            : 'Leave this empty to keep their current password.'}
        >
          <Input
            type="text"
            value={form.password}
            onChange={set('password')}
            placeholder={isNew ? 'Leave empty to generate one' : 'Leave empty to keep it'}
            autoComplete="new-password"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{isNew ? 'Add person' : 'Save changes'}</Button>
        </div>
      </form>
    </Modal>
  );
}

/* =============================================================================================
 *  3. ROLES TAB
 * ============================================================================================= */

function RolesTab({ scope, roles, can, toast, reloadRoles }) {
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [opening, setOpening] = useState(null);

  async function remove(role) {
    try {
      const { data } = await api.delete(`/api/roles/${role.id}`);
      toast.ok(data.message);
      setRemoving(null);
      reloadRoles();
    } catch (e) {
      toast.err(parseError(e));
      setRemoving(null);
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-500">
          A role is a job. Give it a name, tick what it may do, then put people in it.
        </p>
        {can('team', 'add') && (
          <Button icon={IconPlus} onClick={() => setEditing({})}>Add role</Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((role) => (
          <Card key={role.id} className="flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {role.is_locked
                    ? <IconCrown className="h-4 w-4 shrink-0 text-accent-500" />
                    : <IconShield className="h-4 w-4 shrink-0 text-brand-600" />}
                  <h3 className="truncate font-bold text-ink-800">{role.name}</h3>
                </div>
                <p className="mt-1 text-sm text-ink-500">
                  {role.description || 'No description.'}
                </p>
              </div>
              {role.is_system === 1 && <Badge tone="ink">Built in</Badge>}
            </div>

            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-400">
              {Number(role.people) === 1 ? '1 person' : `${role.people} people`}
            </p>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-100 pt-3">
              <Button size="sm" variant="ghost" onClick={() => setOpening(role)}>
                {role.is_locked || !can('team', 'edit') ? 'View permissions' : 'Permissions'}
              </Button>
              {can('team', 'edit') && !role.is_system && (
                <Button size="sm" variant="ghost" icon={IconPencil} onClick={() => setEditing(role)}>
                  Rename
                </Button>
              )}
              {can('team', 'delete') && !role.is_system && (
                <Button size="sm" variant="ghost" icon={IconTrash} onClick={() => setRemoving(role)}>
                  Delete
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {editing && (
        <RoleForm
          role={editing}
          onClose={() => setEditing(null)}
          onSaved={(data) => {
            setEditing(null);
            toast.ok(data.message);
            reloadRoles();
            /* A brand new role has nothing ticked beyond the dashboard, so go straight to the
               grid — otherwise it is easy to create a role and forget the half that matters. */
            if (data.role && !editing.id) setOpening(data.role);
          }}
        />
      )}

      {opening && (
        <PermissionGrid
          role={opening}
          scope={scope}
          readOnly={!can('team', 'edit') || !!opening.is_locked}
          onClose={() => setOpening(null)}
          onSaved={(msg) => { setOpening(null); toast.ok(msg); reloadRoles(); }}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => remove(removing)}
        tone="danger"
        title={`Delete the "${removing?.name}" role?`}
        body="If anybody still holds it you will be told, and nothing will be deleted."
        confirmLabel="Delete role"
      />
    </>
  );
}

function RoleForm({ role, onClose, onSaved }) {
  const isNew = !role.id;
  const [form, setForm] = useState({ name: role.name || '', description: role.description || '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    let saved = null;
    try {
      const { data } = isNew
        ? await api.post('/api/roles', form)
        : await api.patch(`/api/roles/${role.id}`, form);
      saved = data;
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
    /* Outside the try — see the note in PersonForm. */
    if (saved) onSaved(saved);
  }

  return (
    <Modal open onClose={onClose} title={isNew ? 'Add a role' : `Rename "${role.name}"`}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError('')}>{error}</Alert>}
        <Field label="Role name" required hint="What the job is called, e.g. Class teacher.">
          <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                 placeholder="Class teacher" required autoFocus />
        </Field>
        <Field label="Description" hint="Optional. A line to remind you what it is for.">
          <Input value={form.description}
                 onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                 placeholder="Can add books but not delete them" />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{isNew ? 'Create role' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}

/* =============================================================================================
 *  4. PERMISSION GRID
 *
 *  One row per module, four boxes each. Ticking Add, Edit or Delete turns View on and holds it
 *  there, because "may add but may not look" is not something a person can act on — the server
 *  applies the same rule when it saves, so the screen and the database agree.
 * ============================================================================================= */

const ACTION_LABELS = { view: 'View', add: 'Add', edit: 'Edit', delete: 'Delete' };

function PermissionGrid({ role, scope, readOnly, onClose, onSaved }) {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get(`/api/roles/${role.id}/permissions`);
        if (alive) setRows(data.permissions);
      } catch (e) {
        if (alive) { setError(parseError(e)); setRows([]); }
      }
    })();
    return () => { alive = false; };
  }, [role.id]);

  function toggle(code, action) {
    setRows((list) => list.map((r) => {
      if (r.module_code !== code) return r;
      const next = { ...r, [`can_${action}`]: !r[`can_${action}`] };

      /* Keep the screen honest about the rule the server will apply anyway. */
      const anyWrite = next.can_add || next.can_edit || next.can_delete;
      if (anyWrite) next.can_view = true;
      if (r.always) next.can_view = true;
      if (action === 'view' && !next.can_view && !r.always) {
        next.can_add = false; next.can_edit = false; next.can_delete = false;
      }
      return next;
    }));
  }

  async function save() {
    setBusy(true);
    setError('');
    let saved = null;
    try {
      const { data } = await api.put(`/api/roles/${role.id}/permissions`, { permissions: rows });
      saved = data.message;
    } catch (e) {
      setError(parseError(e));
    } finally {
      setBusy(false);
    }
    if (saved) onSaved(saved);
  }

  return (
    <Modal open onClose={onClose} title={`What "${role.name}" can do`} size="lg">
      {!rows ? (
        <Loading label="Loading the list…" />
      ) : (
        <div className="space-y-4">
          {error && <Alert tone="danger" onClose={() => setError('')}>{error}</Alert>}

          {/* !! matters. MySQL hands back 0 and 1, not false and true, and React prints a bare
              0 on the screen rather than treating it as "nothing to show". */}
          {!!role.is_locked && (
            <Alert tone="info">
              This role always has full access inside {scope === 'group' ? 'your group' : 'your company'},
              and cannot be reduced. That is deliberate — it is the one role that can always put a
              mistake right.
            </Alert>
          )}

          {/* A table on a laptop. On a phone each module becomes its own small card, because
              four columns of tick boxes at 390px are unusable. */}
          <div className="hidden overflow-x-auto sm:block">
            <Table
              minWidth={560}
              head={<>
                <Th>Module</Th>
                {Object.keys(ACTION_LABELS).map((a) => (
                  <Th key={a} align="center">{ACTION_LABELS[a]}</Th>
                ))}
              </>}
            >
              {rows.map((r) => (
                  <Tr key={r.module_code}>
                    <Td>
                      <div className="font-semibold text-ink-800">{r.label}</div>
                      <div className="text-xs text-ink-500">{r.hint}</div>
                    </Td>
                    {Object.keys(ACTION_LABELS).map((a) => (
                      <Td key={a} className="text-center">
                        <Checkbox
                          checked={!!r[`can_${a}`]}
                          disabled={readOnly || (a === 'view' && r.always)}
                          onChange={() => toggle(r.module_code, a)}
                          aria-label={`${r.label}: ${ACTION_LABELS[a]}`}
                        />
                      </Td>
                    ))}
                </Tr>
              ))}
            </Table>
          </div>

          <div className="space-y-3 sm:hidden">
            {rows.map((r) => (
              <div key={r.module_code} className="rounded-xl border border-ink-200 p-3">
                <div className="font-semibold text-ink-800">{r.label}</div>
                <div className="mb-2 text-xs text-ink-500">{r.hint}</div>
                {/* Checkbox renders its own <label>, so the text goes through its `label` prop.
                    Wrapping it in another label would nest them, which is invalid and makes a
                    click toggle twice on some browsers. */}
                <div className="grid grid-cols-2 gap-2">
                  {Object.keys(ACTION_LABELS).map((a) => (
                    <Checkbox
                      key={a}
                      label={ACTION_LABELS[a]}
                      checked={!!r[`can_${a}`]}
                      disabled={readOnly || (a === 'view' && r.always)}
                      onChange={() => toggle(r.module_code, a)}
                      aria-label={`${r.label}: ${ACTION_LABELS[a]}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
            <Button variant="ghost" onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</Button>
            {!readOnly && <Button onClick={save} loading={busy}>Save permissions</Button>}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* =============================================================================================
 *  5. THE SCREEN
 * ============================================================================================= */

export default function Team({ embedded = false }) {
  const { can, isGroupUser, group } = useAuth();
  const toast = useToast();

  const [roles, setRoles] = useState(null);
  const [scope, setScope] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('people');

  const loadRoles = useCallback(async () => {
    try {
      const { data } = await api.get('/api/roles');
      setRoles(data.roles || []);
      setScope(data.scope || null);
    } catch (e) {
      setError(parseError(e));
      setRoles([]);
    }
  }, []);

  useEffect(() => { loadRoles(); }, [loadRoles]);

  /* PillTabs identifies a tab by `key`, not `value` — using the wrong one makes every click
     hand back undefined, and the screen quietly shows whichever branch the ternary ends on. */
  const tabs = useMemo(() => ([
    { key: 'people', label: isGroupUser ? 'Members' : 'Users' },
    { key: 'roles', label: 'Roles' },
  ]), [isGroupUser]);

  const heading = isGroupUser ? 'Members & roles' : 'Users & roles';
  const sub = isGroupUser
    ? `Who is in ${group?.name || 'your group'}, and what each of them may do.`
    : 'Who is on your team, and what each of them may do.';

  /* Shell draws the sidebar, the header and the page padding, and every other signed-in screen
     goes through it. Rendering a bare <div> here instead is what made this one screen look like
     a different app: no menu down the side, and a heading in the wrong place. */
  return (
    <PageFrame embedded={embedded} title={heading} subtitle={sub} titleIcon={IconShield}>
      <StatTiles
        stats={[
          { label: 'Roles', value: roles ? roles.length : '—', icon: IconShield },
          { label: 'People', value: roles ? roles.reduce((n, r) => n + Number(r.people || 0), 0) : '—', icon: IconUsers, tone: 'info' },
        ]}
      />

      {error && <Alert tone="danger" className="mb-4" onClose={() => setError('')}>{error}</Alert>}

      <PillTabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" />

      {!roles ? (
        <Loading label="Opening…" />
      ) : tab === 'roles' ? (
        <RolesTab scope={scope} roles={roles} can={can} toast={toast} reloadRoles={loadRoles} />
      ) : (
        /* Anything unexpected lands on the people list, which is the screen people come here
           for. Falling through to Roles instead would hide the list with no clue why. */
        <PeopleTab scope={scope} roles={roles} can={can} toast={toast} onChanged={loadRoles} />
      )}

      <ToastStack toast={toast} />
    </PageFrame>
  );
}