/* =============================================================================================
 *  src/Screens/Dashboard.jsx
 *  ---------------------------------------------------------------------------------------------
 *  ONE route, three different screens. Who you are decides which one you get:
 *
 *    1. OwnerDashboard       owner / team   how the business is doing
 *    2. IndividualDashboard  individual     your plan and your shelf
 *    3. GroupDashboard       group_*        the group, its seats and its shelf
 *    4. Dashboard            picks one of the three
 *
 *  Each one asks the backend only for what it needs, so a customer never fetches admin data
 *  and never gets a 403 in the console.
 * ============================================================================================= */

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { parseError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Shell from '../components/Shell';
import {
  StatTiles, IconCap, IconGrid,
  Alert, Badge, Button, Card, EmptyState, IconArrow, IconBooks, IconCard, IconChart,
  IconCompass, IconGlobe, IconRupee, IconSparkle, IconUser, IconUsers, Loading, StatCard,
  StatusBadge, Table, Td, Th, Tr, formatDate, initials, rupees,
} from '../components/Ui';

/* A friendly opening line, because a dashboard that just says "Dashboard" is a wasted line. */
function greeting(name = '') {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${String(name).split(' ')[0] || 'there'}`;
}

/* =============================================================================================
 *  1. OWNER / TEAM
 * ============================================================================================= */

function OwnerDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/admin/overview')
      .then(({ data: d }) => setData(d))
      .catch((err) => setError(parseError(err)));
  }, []);

  return (
    <Shell
      title="Overview"
      titleIcon={IconGrid}
      subtitle="How Lesson Plan is doing."
      actions={<Button icon={IconBooks} onClick={() => navigate('/library')}>Open the library</Button>}
    >
      {error && <Alert tone="danger" className="mb-5">{error}</Alert>}
      {!data && !error && <Loading label="Counting things up…" />}

      {data && (
        <>
          <StatTiles
            stats={[
              { label: 'Customers', value: data.customers, icon: IconUsers },
              { label: 'Collected', value: rupees(data.revenue_total), icon: IconRupee, tone: 'success' },
              { label: 'Active plans', value: data.active_subscriptions, icon: IconCard, tone: 'info' },
            ]}
          />

          {/* ----- The numbers behind the headline ----- */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Individuals" value={data.individuals} sub="One person, one plan" icon={IconUsers} />
            <StatCard label="Groups" value={data.groups} sub="Schools and teams" icon={IconUser} tone="info" />
            <StatCard label="Waiting to pay" value={data.pending_subscriptions} sub="Started but not finished" icon={IconCard} tone="warning" />
            <StatCard label="Your team" value={data.team} sub="Owner and staff" icon={IconUser} tone="success" />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Books" value={data.books} sub={`${data.universal_books} universal, ${data.group_books} in groups`} icon={IconBooks} />
            <StatCard label="Syllabuses" value={data.syllabuses} sub="On the universal shelf" icon={IconCompass} tone="info" />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
            {/* ----- Recent orders ----- */}
            <Card title="Latest payments" icon={IconCard} padded={false}>
              {!data.recent_orders.length ? (
                <EmptyState icon={IconCard} title="No orders yet">
                  They appear here the moment somebody subscribes.
                </EmptyState>
              ) : (
                <div className="p-4 sm:p-5">
                  <Table
                    minWidth={560}
                    head={<><Th>Reference</Th><Th>Customer</Th><Th>Plan</Th><Th align="right">Amount</Th><Th align="right">Status</Th></>}
                  >
                    {data.recent_orders.map((o) => (
                      <Tr key={o.order_ref}>
                        <Td className="font-mono text-xs">{o.order_ref}</Td>
                        <Td>
                          <span className="block text-sm font-semibold">{o.full_name || '—'}</span>
                          <span className="block truncate text-xs text-slate-500">{o.email}</span>
                        </Td>
                        <Td className="text-xs text-slate-500">{o.plan_name || '—'}</Td>
                        <Td align="right" className="font-semibold">{rupees(o.amount)}</Td>
                        <Td align="right"><StatusBadge value={o.status} /></Td>
                      </Tr>
                    ))}
                  </Table>
                </div>
              )}
            </Card>

            {/* ----- Who is on what ----- */}
            <Card title="Subscribers by plan" icon={IconChart}>
              {!data.plan_split.length ? (
                <p className="text-sm text-slate-500">No plans yet.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.plan_split.map((p) => {
                    const max = Math.max(1, ...data.plan_split.map((x) => Number(x.subscribers)));
                    const pct = (Number(p.subscribers) / max) * 100;
                    return (
                      <li key={p.plan_name}>
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate font-semibold text-slate-800">{p.plan_name}</span>
                          <span className="shrink-0 text-xs text-slate-500">{p.subscribers}</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={p.audience === 'group' ? 'h-full rounded-full bg-accent-400' : 'h-full rounded-full bg-brand-500'}
                            style={{ width: `${Math.max(3, pct)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="mt-5 flex flex-col gap-2">
                <Button variant="outline" iconRight={IconArrow} onClick={() => navigate('/library')}>
                  Manage the library
                </Button>
              </div>
            </Card>
          </div>
        </>
      )}
    </Shell>
  );
}

/* =============================================================================================
 *  2. INDIVIDUAL
 * ============================================================================================= */

function IndividualDashboard() {
  const navigate = useNavigate();
  const { user, subscription, syllabuses, hasActivePlan } = useAuth();
  const [books, setBooks] = useState(null);
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    api.get('/api/library/books').then(({ data }) => setBooks(data.books)).catch(() => setBooks([]));
    api.get('/api/checkout/orders').then(({ data }) => setOrders(data)).catch(() => {});
  }, []);

  const academic = (books || []).filter((b) => b.book_type === 'academic');
  const general = (books || []).filter((b) => b.book_type === 'general');

  return (
    <Shell
      title={greeting(user?.full_name)}
      subtitle={subscription ? `${subscription.plan_name} · ${subscription.cycle_label}` : 'No plan yet'}
      actions={<Button icon={IconBooks} onClick={() => navigate('/library')}>Open the library</Button>}
    >
      <StatTiles
        stats={[
          { label: 'Academic books', value: books ? academic.length : '—', icon: IconCap },
          { label: 'General books', value: books ? general.length : '—', icon: IconBooks, tone: 'accent' },
          { label: 'Syllabuses', value: syllabuses?.length ?? 0, icon: IconCompass, tone: 'info' },
        ]}
      />

      {!hasActivePlan && (
        <Alert tone="warning" title="You have no active plan" className="mb-5">
          Pick a plan and choose your syllabuses — the library fills up as soon as you do.{' '}
          <Link to="/plans" className="font-bold underline">Choose a plan</Link>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Your syllabuses" value={syllabuses.length} sub={syllabuses.map((s) => s.code).join(' · ') || 'None yet'} icon={IconCompass} />
        <StatCard label="Academic books" value={academic.length} sub="Matched to your syllabuses" icon={IconBooks} tone="info" />
        <StatCard label="General books" value={general.length} sub="Open to everybody" icon={IconSparkle} tone="accent" />
        <StatCard label="Plan renews" value={subscription?.ends_at ? formatDate(subscription.ends_at) : '—'} sub={subscription ? `${subscription.months} month cycle` : 'No plan'} icon={IconCard} tone="success" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <RecentBooks books={books} />

        <div className="flex flex-col gap-5">
          <PlanCard subscription={subscription} syllabuses={syllabuses} onChange={() => navigate('/plans')} />
          <PaymentsCard orders={orders} />
        </div>
      </div>
    </Shell>
  );
}

/* =============================================================================================
 *  3. GROUP OWNER AND GROUP MEMBER
 * ============================================================================================= */

function GroupDashboard() {
  const navigate = useNavigate();
  const { user, subscription, syllabuses, group, isGroupOwner } = useAuth();
  const [books, setBooks] = useState(null);
  const [roster, setRoster] = useState(null);
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    api.get('/api/library/books').then(({ data }) => setBooks(data.books)).catch(() => setBooks([]));
    api.get('/api/group/members').then(({ data }) => setRoster(data)).catch(() => setRoster(null));
    if (isGroupOwner) api.get('/api/checkout/orders').then(({ data }) => setOrders(data)).catch(() => {});
  }, [isGroupOwner]);

  const academic = (books || []).filter((b) => b.book_type === 'academic');
  const groupBooks = (books || []).filter((b) => b.scope === 'group');
  const seatsUsed = group?.seats_used ?? roster?.seats_used ?? 0;
  const seatsTotal = group?.seats_total ?? roster?.seats_total ?? 0;
  const pct = seatsTotal ? Math.min(100, (seatsUsed / seatsTotal) * 100) : 0;

  return (
    <Shell
      title={greeting(user?.full_name)}
      subtitle={group ? `${group.name} · ${subscription?.plan_name || 'no plan'}` : 'Your group'}
      actions={<Button icon={IconBooks} onClick={() => navigate('/library')}>Open the library</Button>}
    >
      <StatTiles
        stats={[
          { label: 'Seats used', value: `${seatsUsed} / ${seatsTotal}`, icon: IconUsers },
          { label: 'Your own shelf', value: books ? groupBooks.length : '—', icon: IconBooks, tone: 'accent' },
          { label: 'Academic books', value: books ? academic.length : '—', icon: IconCap, tone: 'info' },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Seats used" value={`${seatsUsed} / ${seatsTotal}`} sub={`${Math.max(0, seatsTotal - seatsUsed)} free`} icon={IconUsers} />
        <StatCard label="Your syllabuses" value={syllabuses.length} sub={syllabuses.map((s) => s.code).join(' · ') || 'None yet'} icon={IconCompass} tone="info" />
        <StatCard label="Academic books" value={academic.length} sub="Matched to your syllabuses" icon={IconBooks} tone="success" />
        <StatCard label="Your own shelf" value={groupBooks.length} sub="Private to this group" icon={IconGlobe} tone="accent" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-5">
          <RecentBooks books={books} />

          {/* ----- Who is in the group ----- */}
          <Card
            title="People in this group"
            subtitle={isGroupOwner ? 'You are listed here too, as the owner.' : undefined}
            icon={IconUsers}
            padded={false}
            actions={
              <Button size="sm" variant="outline" iconRight={IconArrow} onClick={() => navigate('/group')}>
                {isGroupOwner ? 'Manage' : 'See all'}
              </Button>
            }
          >
            {roster === null ? (
              <Loading />
            ) : (
              <div className="p-4 sm:p-5">
                <ul className="flex flex-col gap-2">
                  {roster.members.slice(0, 6).map((m) => (
                    <li key={m.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5">
                      <span className={m.is_owner ? 'grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-400 text-xs font-bold text-white' : 'grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500 text-xs font-bold text-white'}>
                        {initials(m.full_name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-900">{m.full_name}</span>
                          {m.is_owner && <Badge tone="accent">Owner</Badge>}
                          {m.is_you && !m.is_owner && <Badge tone="primary">You</Badge>}
                        </span>
                        <span className="block truncate text-xs text-slate-500">{m.email}</span>
                      </span>
                      <StatusBadge value={m.status} />
                    </li>
                  ))}
                </ul>
                {roster.members.length > 6 && (
                  <p className="mt-3 text-xs text-slate-500">and {roster.members.length - 6} more…</p>
                )}
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          {/* ----- Seats ----- */}
          <Card title="Your seats" icon={IconUsers}>
            <p className="text-2xl font-bold text-slate-900">{seatsUsed} <span className="text-sm font-semibold text-slate-400">of {seatsTotal}</span></p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} />
            </div>
            {group?.join_code && (
              <p className="mt-4 text-xs text-slate-500">
                Join code <span className="font-mono font-bold text-slate-800">{group.join_code}</span>
              </p>
            )}
            {isGroupOwner && (
              <Button variant="soft" className="mt-4 w-full" iconRight={IconArrow} onClick={() => navigate('/group')}>
                Manage the group
              </Button>
            )}
          </Card>

          <PlanCard
            subscription={subscription}
            syllabuses={syllabuses}
            onChange={isGroupOwner ? () => navigate('/plans') : null}
            note={!isGroupOwner ? 'This plan belongs to your group. Your group owner manages it.' : undefined}
          />

          {isGroupOwner && <PaymentsCard orders={orders} />}
        </div>
      </div>
    </Shell>
  );
}

/* ----- Pieces shared by the customer dashboards ---------------------------------------------- */

function RecentBooks({ books }) {
  return (
    <Card
      title="Newest in your library"
      subtitle="Only the books your plan covers, plus the general shelf."
      icon={IconBooks}
      padded={false}
      actions={<Link to="/library" className="text-[13px] font-bold text-brand-600 hover:text-brand-700">See all →</Link>}
    >
      {books === null ? (
        <Loading />
      ) : !books.length ? (
        <EmptyState icon={IconBooks} title="Nothing here yet">
          Books appear as soon as they are published for one of your syllabuses.
        </EmptyState>
      ) : (
        <div className="p-4 sm:p-5">
          <ul className="flex flex-col gap-3">
            {books.slice(0, 6).map((b) => (
              <li key={b.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5">
                <span className={b.book_type === 'general' ? 'grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-50 text-accent-600' : 'grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600'}>
                  <IconBooks className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{b.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {b.book_type === 'general'
                      ? b.author || 'General reading'
                      : [b.syllabus_name, b.class_name, b.subject_name].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <Badge tone={b.book_type === 'general' ? 'accent' : 'primary'}>
                  {b.book_type === 'general' ? 'General' : 'Academic'}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function PlanCard({ subscription, syllabuses, onChange, note }) {
  if (!subscription) {
    return (
      <Card title="Your plan" icon={IconCard}>
        <EmptyState icon={IconCard} title="No plan yet" action={onChange && <Button onClick={onChange}>Choose a plan</Button>}>
          Pick a plan to unlock the library.
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card title="Your plan" icon={IconCard}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-slate-900">{subscription.plan_name}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {subscription.cycle_label} · {subscription.seats} seat{Number(subscription.seats) === 1 ? '' : 's'}
          </p>
        </div>
        <StatusBadge value={subscription.status} />
      </div>

      <dl className="mt-4 flex flex-col gap-2 text-sm">
        {[
          ['Paid', rupees(subscription.total_amount)],
          ['Started', formatDate(subscription.starts_at)],
          ['Renews', formatDate(subscription.ends_at)],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-slate-500">{k}</dt>
            <dd className="font-semibold text-slate-900">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {syllabuses.map((s) => <Badge key={s.id} tone="primary">{s.code}</Badge>)}
      </div>

      {note && <p className="mt-4 text-xs text-slate-500">{note}</p>}
      {onChange && (
        <Button variant="outline" className="mt-4 w-full" onClick={onChange}>Change plan</Button>
      )}
    </Card>
  );
}

function PaymentsCard({ orders }) {
  if (!orders?.length) return null;
  return (
    <Card title="Payments" icon={IconRupee} padded={false}>
      <div className="p-4 sm:p-5">
        <Table minWidth={380} head={<><Th>Reference</Th><Th align="right">Amount</Th><Th align="right">Status</Th></>}>
          {orders.map((o) => (
            <Tr key={o.id}>
              <Td>
                <span className="block font-mono text-xs">{o.order_ref}</span>
                <span className="block text-[11px] text-slate-500">{formatDate(o.created_at)}</span>
              </Td>
              <Td align="right" className="font-semibold">{rupees(o.amount)}</Td>
              <Td align="right"><StatusBadge value={o.status} /></Td>
            </Tr>
          ))}
        </Table>
      </div>
    </Card>
  );
}

/* =============================================================================================
 *  4. THE ONE THAT PICKS
 * ============================================================================================= */

export default function Dashboard() {
  const { isStaff, isGroupUser } = useAuth();
  if (isStaff) return <OwnerDashboard />;
  if (isGroupUser) return <GroupDashboard />;
  return <IndividualDashboard />;
}