/* =============================================================================================
 *  src/Screens/Admin.jsx
 *  ---------------------------------------------------------------------------------------------
 *  THE COMPANY SIDE. Three screens, one file, because they share their helpers and are only ever
 *  used by the same people.
 *
 *     Customers    who has signed up — individual users on one tab, schools on the other
 *     Payments     every order, paid or not
 *     Pricing      what you sell and what it costs
 *
 *  All three are TABS INSIDE /settings now, not screens of their own — the same move that put
 *  Plan & billing and My group behind one door on the customer side. Each still takes an
 *  `embedded` prop, so it draws its own Shell when opened on its own and skips it when Settings
 *  has already drawn one. Two Shells inside each other means two sidebars and two headers.
 *
 *  All three are universal-scope: your team only. A group owner never reaches them, and the
 *  backend refuses them even if somebody types the address. Each one also sits behind its own
 *  permission, so you can give somebody Payments without giving them Pricing.
 *
 *  SECTIONS
 *     1. SHARED        small pieces all three screens use
 *     2. CUSTOMERS     individuals and groups
 *     3. PAYMENTS      orders
 *     4. PRICING       plans and billing cycles, editable
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { PageFrame } from '../components/Shell';
import api, { parseError } from '../api/client';
import {
  StatTiles, IconLayers,
  Alert, Badge, Button, Card, Checkbox, EmptyState, Field, IconBooks, IconCap, IconCard,
  IconPencil, IconSearch, IconUsers, Input, Loading, Modal, PillTabs, Select, StatusBadge,
  Table, Td, Th, Tr, ToastStack, formatDate, initials, rupees, titleCase, useToast,
} from '../components/Ui';

/* =============================================================================================
 *  1. SHARED
 * ============================================================================================= */

/** Fetches once, re-fetches when `deps` change, and hands back {data, error, reload}. */
function useFetch(path, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const res = await api.get(path);
      setData(res.data);
      setError('');
    } catch (e) {
      setError(parseError(e));
      setData(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload, setError };
}

/** Name over email, with the round initials every other screen uses. */
function Person({ name, email, tint = 'brand' }) {
  return (
    <div className="flex items-center gap-3">
      <span className={tint === 'accent'
        ? 'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-50 text-xs font-bold text-accent-600'
        : 'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700'}>
        {initials(name)}
      </span>
      <div className="min-w-0">
        <div className="truncate font-semibold text-ink-800">{name || '—'}</div>
        <div className="truncate text-xs text-ink-500">{email || '—'}</div>
      </div>
    </div>
  );
}

/** A plan name, or a plain note that there is no plan. Never an empty cell. */
const PlanCell = ({ name }) =>
  name ? <Badge tone="brand">{name}</Badge> : <span className="text-xs text-ink-400">No plan</span>;

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

/* =============================================================================================
 *  2. CUSTOMERS
 *
 *  Two tabs for the two kinds of customer the app has:
 *
 *     Individuals  one person, one plan, only ever the universal shelf
 *     Schools      a group owner who bought seats, their own shelf as well as the universal one
 *
 *  Group members appear under their school rather than as individuals of their own, because
 *  they did not buy anything — their seat came from the group.
 * ============================================================================================= */

function Customers({ embedded = false }) {
  const { can } = useAuth();
  const [tab, setTab] = useState('individuals');
  const [search, setSearch] = useState('');

  const people = useFetch('/api/admin/customers');
  const groups = useFetch('/api/admin/groups');

  const tabs = [
    { key: 'individuals', label: 'Individual users' },
    { key: 'groups', label: 'Schools & teams' },
  ];

  const individuals = useMemo(() => {
    const rows = (people.data || []).filter((p) => p.role === 'individual');
    if (!search.trim()) return rows;
    const needle = search.trim().toLowerCase();
    return rows.filter((p) =>
      [p.full_name, p.email, p.phone].some((v) => String(v || '').toLowerCase().includes(needle))
    );
  }, [people.data, search]);

  const schools = useMemo(() => {
    const rows = groups.data || [];
    if (!search.trim()) return rows;
    const needle = search.trim().toLowerCase();
    return rows.filter((g) =>
      [g.name, g.owner_name, g.owner_email].some((v) => String(v || '').toLowerCase().includes(needle))
    );
  }, [groups.data, search]);

  const members = people.data || [];
  const error = people.error || groups.error;

  return (
    <PageFrame
      embedded={embedded}
      title="Customers"
      subtitle="Everybody who has signed up, and what they are on."
      titleIcon={IconUsers}
    >
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}

      <PillTabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" />
      <StatTiles
        stats={[
          { label: 'Individuals', value: people.data ? (people.data || []).filter((p) => p.role === 'individual').length : '—', icon: IconUsers },
          { label: 'Schools', value: groups.data ? (groups.data || []).length : '—', icon: IconCap, tone: 'info' },
          { label: 'On a plan', value: people.data ? (people.data || []).filter((p) => p.plan_name).length : '—', icon: IconCard, tone: 'success' },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder={tab === 'groups' ? 'Search schools or owners' : 'Search name, email or phone'}
        />
        <p className="text-sm text-ink-500">
          {tab === 'groups'
            ? `${schools.length} ${schools.length === 1 ? 'school' : 'schools'}`
            : `${individuals.length} ${individuals.length === 1 ? 'person' : 'people'}`}
        </p>
      </div>

      {tab === 'individuals' ? (
        !people.data ? (
          <Loading label="Fetching customers…" />
        ) : individuals.length === 0 ? (
          <EmptyState
            icon={IconUsers}
            title={search ? 'Nothing matches that' : 'No individual users yet'}
            body={search
              ? 'Try a shorter search, or part of an email address.'
              : 'People who sign up for themselves, rather than joining a school, appear here.'}
          />
        ) : (
          <Card padded={false}>
            <Table
              minWidth={700}
              head={<>
                <Th>Name</Th>
                <Th className="hidden sm:table-cell">Plan</Th>
                <Th className="hidden lg:table-cell">Joined</Th>
                <Th className="hidden lg:table-cell">Last signed in</Th>
                <Th>Status</Th>
              </>}
            >
              {individuals.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <Person name={p.full_name} email={p.email} />
                    <div className="mt-0.5 pl-12 text-xs text-ink-500 sm:hidden">
                      {p.plan_name || 'No plan'}
                    </div>
                  </Td>
                  <Td className="hidden sm:table-cell"><PlanCell name={p.plan_name} /></Td>
                  <Td className="hidden lg:table-cell text-ink-500">{formatDate(p.created_at)}</Td>
                  <Td className="hidden lg:table-cell text-ink-500">
                    {p.last_login_at ? formatDate(p.last_login_at) : 'Never'}
                  </Td>
                  <Td><StatusBadge value={p.status} /></Td>
                </Tr>
              ))}
            </Table>
          </Card>
        )
      ) : !groups.data ? (
        <Loading label="Fetching schools…" />
      ) : schools.length === 0 ? (
        <EmptyState
          icon={IconUsers}
          title={search ? 'Nothing matches that' : 'No schools yet'}
          body={search
            ? 'Try the school name, or the owner’s email.'
            : 'When somebody buys a group plan their school appears here, with its seats.'}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {schools.map((g) => {
            const roster = members.filter((m) => m.group_name === g.name);
            const used = Number(g.seats_used || 0);
            const total = Number(g.seats_total || 0);
            const pct = total ? Math.min(100, Math.round((used / total) * 100)) : 0;

            return (
              <Card key={g.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 truncate text-base font-bold text-ink-800">{g.name}</h3>
                  <PlanCell name={g.plan_name} />
                </div>

                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Owner</p>
                  <div className="mt-1.5"><Person name={g.owner_name} email={g.owner_email} tint="accent" /></div>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Seats</p>
                    <p className="text-sm font-bold text-ink-800">{used} / {total}</p>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-ink-100">
                    <div
                      className={pct >= 100 ? 'h-full rounded-full bg-accent-500' : 'h-full rounded-full bg-brand-500'}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {pct >= 100 && (
                    <p className="mt-1.5 text-xs text-accent-600">
                      Every seat is taken — they need more before adding anybody.
                    </p>
                  )}
                </div>

                {roster.length > 0 && (
                  <div className="mt-4 border-t border-ink-100 pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                      People ({roster.length})
                    </p>
                    <ul className="mt-2 space-y-1">
                      {roster.slice(0, 4).map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="truncate text-ink-700">{m.full_name}</span>
                          <span className="shrink-0 text-xs text-ink-400">
                            {m.role === 'group_owner' ? 'Owner' : 'Member'}
                          </span>
                        </li>
                      ))}
                      {roster.length > 4 && (
                        <li className="text-xs text-ink-400">and {roster.length - 4} more</li>
                      )}
                    </ul>
                  </div>
                )}

                <p className="mt-4 text-xs text-ink-400">Joined {formatDate(g.created_at)}</p>
              </Card>
            );
          })}
        </div>
      )}

      {!can('payments') && (
        <p className="mt-6 text-xs text-ink-400">
          Payments are on their own tab, which your role does not include.
        </p>
      )}
    </PageFrame>
  );
}

/* =============================================================================================
 *  3. PAYMENTS
 * ============================================================================================= */

function Payments({ embedded = false }) {
  const [status, setStatus] = useState('');
  const orders = useFetch(`/api/admin/orders${status ? `?status=${status}` : ''}`, [status]);
  const rows = orders.data || [];

  /* Only paid orders count as money in. Counting a pending one would overstate what you have. */
  const collected = rows
    .filter((o) => o.status === 'paid')
    .reduce((sum, o) => sum + Number(o.amount || 0), 0);

  return (
    <PageFrame
      embedded={embedded}
      title="Payments"
      subtitle="Every order, whether it went through or not."
      titleIcon={IconCard}
    >
      {orders.error && <Alert tone="danger" className="mb-4">{orders.error}</Alert>}

      <StatTiles
        stats={[
          { label: 'Collected', value: rupees(collected), icon: IconCard, tone: 'success' },
          { label: status ? titleCase(status) : 'All orders', value: rows.length, icon: IconLayers },
          { label: 'Waiting to pay', value: rows.filter((o) => o.status !== 'paid').length, icon: IconCap, tone: 'accent' },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Field label="Show" className="w-full sm:w-52">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Everything</option>
            <option value="paid">Paid</option>
            <option value="created">Waiting to pay</option>
            <option value="failed">Failed</option>
          </Select>
        </Field>
      </div>

      {!orders.data ? (
        <Loading label="Fetching payments…" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={IconCard}
          title={status ? `No ${status} orders` : 'No payments yet'}
          body="An order appears the moment somebody starts paying, and turns green when it clears."
        />
      ) : (
        <Card padded={false}>
          <Table
            minWidth={720}
            head={<>
              <Th>Reference</Th>
              <Th>Customer</Th>
              <Th className="hidden md:table-cell">Plan</Th>
              <Th align="right">Amount</Th>
              <Th className="hidden lg:table-cell">When</Th>
              <Th>Status</Th>
            </>}
          >
            {rows.map((o) => (
              <Tr key={o.id}>
                <Td><code className="font-mono text-xs text-ink-600">{o.reference}</code></Td>
                <Td><Person name={o.customer_name} email={o.customer_email} /></Td>
                <Td className="hidden md:table-cell"><PlanCell name={o.plan_name} /></Td>
                <Td align="right" className="font-bold text-ink-800">{rupees(o.amount)}</Td>
                <Td className="hidden lg:table-cell text-ink-500">{formatDate(o.created_at)}</Td>
                <Td><StatusBadge value={o.status} /></Td>
              </Tr>
            ))}
          </Table>
        </Card>
      )}
    </PageFrame>
  );
}

/* =============================================================================================
 *  4. PRICING
 *
 *  This is the screen that decides what a customer sees on /plans. Changing a price here
 *  changes what the NEXT person pays — everybody already subscribed keeps the price they were
 *  sold at, because the subscription stores its own amount.
 * ============================================================================================= */

function PlanEditor({ plan, onClose, onSaved }) {
  const isGroup = plan.audience === 'group';
  const [form, setForm] = useState({
    name: plan.name || '',
    tagline: plan.tagline || '',
    price_amount: String(plan.price_amount ?? ''),
    included_syllabus_count: String(plan.included_syllabus_count ?? 1),
    extra_syllabus_price: String(plan.extra_syllabus_price ?? ''),
    min_seats: String(plan.min_seats ?? 1),
    max_seats: plan.max_seats === null || plan.max_seats === undefined ? '' : String(plan.max_seats),
    has_ads: !!plan.has_ads,
    is_active: !!plan.is_active,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    let saved = null;
    try {
      const { data } = await api.patch(`/api/admin/plans/${plan.id}`, {
        ...form,
        /* An empty box means "no upper limit", which the backend stores as NULL. Sending ""
           would be read as a number and come back as zero seats. */
        max_seats: form.max_seats === '' ? null : form.max_seats,
      });
      saved = data;
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
    if (saved) onSaved(saved);
  }

  return (
    <Modal open onClose={onClose} title={`Edit ${plan.name}`}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError('')}>{error}</Alert>}

        {plan.active_subscribers > 0 && (
          <Alert tone="info">
            {plan.active_subscribers} {plan.active_subscribers === 1 ? 'subscription is' : 'subscriptions are'}{' '}
            on this plan. They keep the price they were sold at — a change here only affects new ones.
          </Alert>
        )}

        <Field label="Plan name" required>
          <Input value={form.name} onChange={set('name')} required />
        </Field>

        <Field label="One-line description" hint="Shown under the name on the Plans screen.">
          <Input value={form.tagline} onChange={set('tagline')} placeholder="For one learner, no ads" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={isGroup ? 'Price per seat, per month (₹)' : 'Price per month (₹)'} required>
            <Input type="number" min="0" step="1" value={form.price_amount} onChange={set('price_amount')} required />
          </Field>
          <Field label="Syllabuses included" required>
            <Input type="number" min="1" step="1" value={form.included_syllabus_count}
                   onChange={set('included_syllabus_count')} required />
          </Field>
        </div>

        <Field label="Each extra syllabus (₹)" hint="Charged per syllabus beyond the number included.">
          <Input type="number" min="0" step="1" value={form.extra_syllabus_price} onChange={set('extra_syllabus_price')} />
        </Field>

        {isGroup && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Smallest number of seats" required>
              <Input type="number" min="1" step="1" value={form.min_seats} onChange={set('min_seats')} required />
            </Field>
            <Field label="Largest number of seats" hint="Leave empty for no limit.">
              <Input type="number" min="1" step="1" value={form.max_seats} onChange={set('max_seats')} placeholder="No limit" />
            </Field>
          </div>
        )}

        <div className="space-y-2 rounded-xl border border-ink-200 p-3">
          <Checkbox
            label="Show ads on this plan"
            checked={form.has_ads}
            onChange={(v) => setForm((f) => ({ ...f, has_ads: v }))}
          />
          <Checkbox
            label="On sale — customers can choose this plan"
            checked={form.is_active}
            onChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save plan</Button>
        </div>
      </form>
    </Modal>
  );
}

function CycleEditor({ cycle, onClose, onSaved }) {
  const [form, setForm] = useState({
    label: cycle.label || '',
    discount_percent: String(cycle.discount_percent ?? 0),
    is_active: !!cycle.is_active,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    let saved = null;
    try {
      const { data } = await api.patch(`/api/admin/billing-cycles/${cycle.id}`, form);
      saved = data;
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
    if (saved) onSaved(saved);
  }

  return (
    <Modal open onClose={onClose} title={`Edit ${cycle.label}`}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError('')}>{error}</Alert>}

        <Field label="Label" required hint="What the customer sees, e.g. Yearly.">
          <Input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} required />
        </Field>

        <Field
          label="Discount (%)"
          hint={`Taken off the ${cycle.months}-month total. 0 means full price.`}
        >
          <Input type="number" min="0" max="90" step="1" value={form.discount_percent}
                 onChange={(e) => setForm((f) => ({ ...f, discount_percent: e.target.value }))} />
        </Field>

        <div className="rounded-xl border border-ink-200 p-3">
          <Checkbox
            label="On sale — customers can choose this cycle"
            checked={form.is_active}
            onChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save cycle</Button>
        </div>
      </form>
    </Modal>
  );
}

function Pricing({ embedded = false }) {
  const { can } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useFetch('/api/admin/plans');
  const [editingPlan, setEditingPlan] = useState(null);
  const [editingCycle, setEditingCycle] = useState(null);

  const plans = data?.plans || [];
  const cycles = data?.cycles || [];
  const individual = plans.filter((p) => p.audience === 'individual');
  const group = plans.filter((p) => p.audience === 'group');

  const editable = can('plans', 'edit');

  const PlanCard = ({ p }) => (
    <Card className={p.is_active ? 'flex flex-col' : 'flex flex-col opacity-60'}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-ink-800">{p.name}</h3>
          <p className="mt-0.5 text-sm text-ink-500">{p.tagline || 'No description.'}</p>
        </div>
        {!p.is_active && <Badge tone="ink">Off sale</Badge>}
      </div>

      <p className="mt-3 text-2xl font-black text-ink-800">
        {rupees(p.price_amount)}
        <span className="ml-1 text-sm font-semibold text-ink-500">
          {p.audience === 'group' ? '/ seat / month' : '/ month'}
        </span>
      </p>

      <dl className="mt-4 space-y-1.5 border-t border-ink-100 pt-3 text-sm">
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">Syllabuses included</dt>
          <dd className="font-semibold text-ink-800">{p.included_syllabus_count}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">Each extra one</dt>
          <dd className="font-semibold text-ink-800">{rupees(p.extra_syllabus_price)}</dd>
        </div>
        {p.audience === 'group' && (
          <div className="flex justify-between gap-2">
            <dt className="text-ink-500">Seats</dt>
            <dd className="font-semibold text-ink-800">
              {p.min_seats} – {p.max_seats === null ? 'no limit' : p.max_seats}
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">Ads</dt>
          <dd className="font-semibold text-ink-800">{p.has_ads ? 'Shown' : 'None'}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">On this plan now</dt>
          <dd className="font-semibold text-ink-800">{p.active_subscribers}</dd>
        </div>
      </dl>

      {editable && (
        <div className="mt-4 border-t border-ink-100 pt-3">
          <Button size="sm" variant="ghost" icon={IconPencil} onClick={() => setEditingPlan(p)}>
            Edit plan
          </Button>
        </div>
      )}
    </Card>
  );

  return (
    <PageFrame
      embedded={embedded}
      title="Plans & pricing"
      subtitle="What you sell, and what it costs."
      titleIcon={IconCap}
    >
      <ToastStack toast={toast} />
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}

      <StatTiles
        stats={[
          { label: 'Plans on sale', value: data ? plans.filter((p) => p.is_active).length : '—', icon: IconCap },
          { label: 'Billing cycles', value: data ? cycles.filter((c) => c.is_active).length : '—', icon: IconLayers, tone: 'info' },
          { label: 'Subscribers', value: data ? plans.reduce((n, p) => n + Number(p.active_subscribers || 0), 0) : '—', icon: IconUsers, tone: 'success' },
        ]}
      />

      {!data ? (
        <Loading label="Fetching your plans…" />
      ) : (
        <div className="space-y-8">
          <Alert tone="info">
            A price change applies to new subscriptions only. Anybody already paying keeps the
            price they signed up at, because each subscription stores its own amount.
          </Alert>

          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-500">
              <IconCap className="h-4 w-4" /> Individual plans
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {individual.map((p) => <PlanCard key={p.id} p={p} />)}
            </div>
          </section>

          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-500">
              <IconUsers className="h-4 w-4" /> Group plans
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {group.map((p) => <PlanCard key={p.id} p={p} />)}
            </div>
          </section>

          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-500">
              <IconBooks className="h-4 w-4" /> Billing cycles
            </h2>
            <Card padded={false}>
              <Table
                minWidth={520}
                head={<>
                  <Th>Cycle</Th>
                  <Th align="right">Months</Th>
                  <Th align="right">Discount</Th>
                  <Th>Status</Th>
                  {editable && <Th align="right">Actions</Th>}
                </>}
              >
                {cycles.map((c) => (
                  <Tr key={c.id}>
                    <Td className="font-semibold text-ink-800">{c.label}</Td>
                    <Td align="right">{c.months}</Td>
                    <Td align="right">
                      {Number(c.discount_percent) > 0
                        ? <Badge tone="success">{Number(c.discount_percent)}% off</Badge>
                        : <span className="text-xs text-ink-400">Full price</span>}
                    </Td>
                    <Td><StatusBadge value={c.is_active ? 'active' : 'expired'} /></Td>
                    {editable && (
                      <Td align="right">
                        <Button size="sm" variant="ghost" icon={IconPencil} onClick={() => setEditingCycle(c)}>
                          Edit
                        </Button>
                      </Td>
                    )}
                  </Tr>
                ))}
              </Table>
            </Card>
          </section>
        </div>
      )}

      {editingPlan && (
        <PlanEditor
          plan={editingPlan}
          onClose={() => setEditingPlan(null)}
          onSaved={(res) => { setEditingPlan(null); toast.ok(res.message); reload(); }}
        />
      )}
      {editingCycle && (
        <CycleEditor
          cycle={editingCycle}
          onClose={() => setEditingCycle(null)}
          onSaved={(res) => { setEditingCycle(null); toast.ok(res.message); reload(); }}
        />
      )}
    </PageFrame>
  );
}

export { Customers, Payments, Pricing };