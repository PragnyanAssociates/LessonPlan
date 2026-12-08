/* =============================================================================================
 *  src/Screens/Plans.jsx
 *  ---------------------------------------------------------------------------------------------
 *  Plan & billing. The only place a subscription is bought.
 *
 *    1. Choose Individual or Group
 *    2. Choose a plan
 *    3. Choose how long you are paying for
 *    4. Choose the syllabuses you teach — more than one is allowed, extras are priced
 *    5. Group only: name the group and set the seats
 *    6. Pay
 *
 *  The price comes from the SERVER's own quote endpoint on every change, so the figure on
 *  screen is exactly what gets charged. The frontend never does the arithmetic.
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { parseError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PageFrame } from '../components/Shell';
import {
  Alert, Badge, Button, Card, Field, IconArrow, IconBooks, IconCard, IconCheck, IconCompass,
  IconUser, IconUsers, Input, Loading, PillTabs, StatusBadge, cx, formatDate, rupees,
} from '../components/Ui';

export default function Plans({ embedded = false }) {
  const navigate = useNavigate();
  const auth = useAuth();

  const [catalog, setCatalog] = useState(null);
  const [audience, setAudience] = useState('individual');
  const [planId, setPlanId] = useState(null);
  const [cycleId, setCycleId] = useState(null);
  const [syllabusIds, setSyllabusIds] = useState([]);
  const [seats, setSeats] = useState(5);
  const [groupName, setGroupName] = useState('');
  const [method, setMethod] = useState('upi');

  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /* ----- 1. Load the catalogue once ---------------------------------------------------------- */
  useEffect(() => {
    Promise.all([
      api.get('/api/catalog/plans'),
      api.get('/api/catalog/billing-cycles'),
      api.get('/api/catalog/syllabuses'),
    ])
      .then(([p, c, s]) => {
        setCatalog({ plans: p.data, cycles: c.data, syllabuses: s.data });
        setCycleId(c.data[0]?.id ?? null);
        setPlanId(p.data.individual[0]?.id ?? null);
      })
      .catch((err) => setError(parseError(err)));
  }, []);

  /* A group owner can only buy group plans; everybody else starts on individual. */
  useEffect(() => {
    if (auth.isGroupOwner) setAudience('group');
  }, [auth.isGroupOwner]);

  useEffect(() => {
    if (auth.group?.name) setGroupName(auth.group.name);
    else if (auth.user?.full_name && !groupName) setGroupName(`${auth.user.full_name.split(' ')[0]}'s school`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.group, auth.user]);

  const plans = useMemo(() => (catalog ? catalog.plans[audience] || [] : []), [catalog, audience]);
  const plan = useMemo(() => plans.find((p) => p.id === planId) || plans[0], [plans, planId]);
  const cycle = useMemo(() => catalog?.cycles.find((c) => c.id === cycleId) || catalog?.cycles[0], [catalog, cycleId]);

  /* Switching side picks that side's first plan and respects its minimum seats. */
  useEffect(() => {
    if (plans.length && !plans.some((p) => p.id === planId)) setPlanId(plans[0].id);
    if (audience === 'group' && plans.length) setSeats((s) => Math.max(s, Number(plans[0].min_seats || 5)));
  }, [audience, plans, planId]);

  /* ----- 2. Ask the server for the price on every change -------------------------------------- */
  const refreshQuote = useCallback(async () => {
    if (!plan || !cycle || !syllabusIds.length) {
      setQuote(null);
      return;
    }
    try {
      const { data } = await api.post('/api/catalog/quote', {
        plan_id: plan.id,
        billing_cycle_id: cycle.id,
        seats,
        syllabus_ids: syllabusIds,
      });
      setQuote(data);
    } catch (err) {
      setError(parseError(err));
    }
  }, [plan, cycle, seats, syllabusIds]);

  useEffect(() => { refreshQuote(); }, [refreshQuote]);

  const toggleSyllabus = (id) =>
    setSyllabusIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  /* ----- 3. Pay -------------------------------------------------------------------------------- */
  async function pay() {
    setBusy(true);
    setError('');
    try {
      const { data: created } = await api.post('/api/checkout/subscribe', {
        plan_id: plan.id,
        billing_cycle_id: cycle.id,
        seats,
        syllabus_ids: syllabusIds,
        method,
        group_name: audience === 'group' ? groupName.trim() : undefined,
      });
      const { data: done } = await api.post('/api/checkout/pay', { order_ref: created.order_ref });
      await auth.adoptSession(done.token);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(parseError(err, 'Payment could not be completed.'));
    } finally {
      setBusy(false);
    }
  }

  if (!catalog) {
    return (
      <PageFrame embedded={embedded} title="Plan & billing">
        {error ? <Alert tone="danger">{error}</Alert> : <Loading label="Loading plans…" />}
      </PageFrame>
    );
  }

  const minSeats = Number(plan?.min_seats || 1);
  const maxSeats = plan?.max_seats ? Number(plan.max_seats) : 500;
  const included = Number(plan?.included_syllabus_count || 0);
  const extraCount = Math.max(0, syllabusIds.length - included);
  const current = auth.subscription;

  return (
    <PageFrame
      embedded={embedded}
      title="Plan & billing"
      subtitle={current ? `Currently on ${current.plan_name}` : 'Choose a plan to unlock the library'}
    >
      

      {error && <Alert tone="danger" className="mb-5" onClose={() => setError('')}>{error}</Alert>}

      {/* ----- What you are on now ----- */}
      {current && (
        <Card className="mb-5" title="Your current plan" icon={IconCard}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-lg font-bold text-slate-900">
                {current.plan_name}
                <StatusBadge value={current.status} />
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {current.cycle_label} · {current.seats} seat{Number(current.seats) === 1 ? '' : 's'} ·{' '}
                {rupees(current.total_amount)}
                {current.ends_at && ` · renews ${formatDate(current.ends_at)}`}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {auth.syllabuses.map((s) => <Badge key={s.id} tone="primary">{s.code}</Badge>)}
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Buying again replaces this plan. The one you have now stays active until the new payment
            goes through.
          </p>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        {/* ============================= THE CHOICES ============================= */}
        <div className="flex flex-col gap-5">
          {/* ----- Who it is for ----- */}
          <Card title="Who is this for?" icon={IconUser}>
            {auth.isGroupOwner ? (
              <Alert tone="info" className="mb-4">
                You already own a group, so you can only change your group plan here.
              </Alert>
            ) : (
              <PillTabs
                tabs={[
                  { key: 'individual', label: 'Just me', icon: IconUser },
                  { key: 'group', label: 'My school or group', icon: IconUsers },
                ]}
                value={audience}
                onChange={setAudience}
              />
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {plans.map((p) => {
                const active = p.id === plan?.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlanId(p.id)}
                    className={cx(
                      'rounded-2xl border p-4 text-left transition',
                      active ? 'border-brand-500 bg-brand-50 shadow-card' : 'border-slate-200 bg-white hover:border-slate-300'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{p.name}</span>
                      <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full border', active ? 'border-brand-500 bg-brand-500' : 'border-slate-300')}>
                        {active && <IconCheck className="h-3 w-3 text-white" />}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{p.tagline}</p>
                    <p className="mt-2.5 text-lg font-bold text-slate-900">
                      {rupees(p.price_amount)}
                      <span className="text-[11px] font-semibold text-slate-400">
                        {p.audience === 'group' ? ' / seat / month' : ' / month'}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-brand-700">
                      {p.included_syllabus_count} syllabus{p.included_syllabus_count === 1 ? '' : 'es'} included
                      {Number(p.extra_syllabus_price) > 0 && ` · extra ${rupees(p.extra_syllabus_price)}`}
                    </p>
                    {Array.isArray(p.features) && (
                      <ul className="mt-2.5 flex flex-col gap-1">
                        {p.features.slice(0, 4).map((f) => (
                          <li key={f} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                            <IconCheck className="mt-0.5 h-3 w-3 shrink-0 text-green-600" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* ----- How long ----- */}
          <Card title="How long?" subtitle="Longer cycles are discounted." icon={IconCard}>
            <div className="grid gap-3 sm:grid-cols-3">
              {catalog.cycles.map((c) => {
                const active = c.id === cycle?.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCycleId(c.id)}
                    className={cx('rounded-xl border p-3.5 text-left transition', active ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-300')}
                  >
                    <span className="block text-sm font-bold text-slate-900">{c.label}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{c.months} month{c.months === 1 ? '' : 's'}</span>
                    {Number(c.discount_percent) > 0 && <Badge tone="success" className="mt-2">Save {Number(c.discount_percent)}%</Badge>}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* ----- Syllabuses ----- */}
          <Card
            title="Which syllabuses do you teach?"
            subtitle={included ? `${included} included. Each extra one is ${rupees(plan?.extra_syllabus_price)}.` : undefined}
            icon={IconCompass}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {catalog.syllabuses.map((s) => {
                const active = syllabusIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSyllabus(s.id)}
                    className={cx('flex items-start gap-3 rounded-xl border p-3.5 text-left transition', active ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-300')}
                  >
                    <span className={cx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-[6px] border', active ? 'border-brand-500 bg-brand-500' : 'border-slate-300')}>
                      {active && <IconCheck className="h-3 w-3 text-white" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-slate-900">{s.name}</span>
                      <span className="block text-xs text-slate-500">{s.code}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {!syllabusIds.length && (
              <p className="mt-3 text-xs font-semibold text-amber-700">Pick at least one syllabus to see your price.</p>
            )}
            {extraCount > 0 && (
              <p className="mt-3 text-xs font-semibold text-brand-700">
                {extraCount} extra syllabus{extraCount === 1 ? '' : 'es'} added to the price.
              </p>
            )}
          </Card>

          {/* ----- The group ----- */}
          {audience === 'group' && (
            <Card title="Your group" subtitle="You become the group owner and take one seat." icon={IconUsers}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Group or school name" required>
                  <Input placeholder="Sunrise High School" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
                </Field>
                <Field label="Seats" hint={`Minimum ${minSeats}. You are one of them.`}>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" disabled={seats <= minSeats} onClick={() => setSeats((s) => Math.max(minSeats, s - 1))}>−</Button>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={minSeats}
                      max={maxSeats}
                      className="text-center"
                      value={seats}
                      onChange={(e) => setSeats(Math.min(maxSeats, Math.max(minSeats, Number(e.target.value) || minSeats)))}
                    />
                    <Button type="button" variant="outline" disabled={seats >= maxSeats} onClick={() => setSeats((s) => Math.min(maxSeats, s + 1))}>+</Button>
                  </div>
                </Field>
              </div>
            </Card>
          )}
        </div>

        {/* ============================= THE SUMMARY ============================= */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card title="Your order" icon={IconBooks}>
            {!quote ? (
              <p className="text-sm text-slate-500">Choose a plan and at least one syllabus, and the price appears here.</p>
            ) : (
              <>
                <dl className="flex flex-col gap-2.5 text-sm">
                  <Row label="Plan" value={quote.plan_name} />
                  <Row label="Billing" value={`${quote.cycle_label} (${quote.months} mo)`} />
                  {audience === 'group' && <Row label="Seats" value={quote.seats} />}
                  <Row
                    label="Syllabuses"
                    value={`${quote.selected_syllabus_count}${quote.extra_syllabus_count ? ` (${quote.extra_syllabus_count} extra)` : ''}`}
                  />
                  <hr className="border-slate-200" />
                  <Row label="Base" value={rupees(quote.base_amount)} />
                  {quote.extra_amount > 0 && <Row label="Extra syllabuses" value={rupees(quote.extra_amount)} />}
                  {quote.discount_amount > 0 && (
                    <Row label={`Discount (${quote.discount_percent}%)`} value={`− ${rupees(quote.discount_amount)}`} good />
                  )}
                </dl>

                <div className="mt-4 flex items-end justify-between rounded-xl bg-brand-50 px-4 py-3">
                  <span className="text-[13px] font-bold text-brand-700">Total now</span>
                  <span className="text-2xl font-bold leading-none text-brand-700">{rupees(quote.total_amount)}</span>
                </div>

                <Field label="Pay with" className="mt-4">
                  <div className="grid grid-cols-2 gap-2">
                    {['upi', 'card', 'netbanking', 'wallet'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMethod(m)}
                        className={cx('rounded-xl border px-3 py-2 text-[13px] font-semibold capitalize transition',
                          method === m ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300')}
                      >
                        {m === 'netbanking' ? 'Net banking' : m.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </Field>

                <Button
                  size="lg"
                  className="mt-4 w-full"
                  iconRight={IconArrow}
                  loading={busy}
                  disabled={!syllabusIds.length || (audience === 'group' && groupName.trim().length < 2)}
                  onClick={pay}
                >
                  Pay {rupees(quote.total_amount)}
                </Button>

                <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-500">
                  Payment is a test flow for now — nothing is charged. Plugging in a real gateway does not
                  change this screen.
                </p>
              </>
            )}
          </Card>
        </div>
      </div>
    </PageFrame>
  );
}

function Row({ label, value, good }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className={cx('text-right font-semibold', good ? 'text-green-700' : 'text-slate-900')}>{value}</dd>
    </div>
  );
}