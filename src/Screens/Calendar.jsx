/* =============================================================================================
 *  src/Screens/Calendar.jsx
 *  ---------------------------------------------------------------------------------------------
 *  THE CALENDAR — two of them, the same two shelves the Library has:
 *
 *    UNIVERSAL  your company's calendar. Holidays, term dates, exam windows. Everybody reads it,
 *               only your team writes it.
 *    GROUP      one group's own. The group owner puts leave, meetings and school events here,
 *               and nobody outside the group ever sees them.
 *
 *  On the Group tab the universal rows come too, marked read-only, so the school's dates are
 *  seen against the national holidays instead of in a vacuum — otherwise somebody schedules an
 *  exam on Diwali. Who may write is decided by the SERVER; this file only draws what
 *  meta.canWrite / canEdit / canDelete allow.
 *
 *    1. Types + date helpers
 *    2. EventForm ..... add or edit one event
 *    3. MonthGrid ..... the big calendar
 *    4. EventList ..... the month's events down the side
 *    5. Calendar ...... the screen
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { parseError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Shell from '../components/Shell';
import {
  Alert, Badge, Button, Card, ConfirmDialog, EmptyState, Field, IconArrow, IconCalendar,
  IconGlobe, IconPencil, IconPlus, IconTrash, IconUsers, IconButton, Input, Loading, Modal,
  Select, Textarea, ToastStack, cx, formatDate, useToast,
} from '../components/Ui';

/* =============================================================================================
 *  1. TYPES + DATE HELPERS
 * ============================================================================================= */

/* The keys match the `event_type` enum in calendar_events exactly. Change one and change both. */
const TYPES = {
  holiday:  { label: 'Holiday',  color: '#10b981' },
  festival: { label: 'Festival', color: '#ef4444' },
  exam:     { label: 'Exam',     color: '#8b5cf6' },
  meeting:  { label: 'Meeting',  color: '#3b82f6' },
  event:    { label: 'Event',    color: '#f59e0b' },
  leave:    { label: 'Leave',    color: '#fb923c' },
  other:    { label: 'Other',    color: '#ec4899' },
};

const typeOf = (key) => TYPES[key] || TYPES.other;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* ---------------------------------------------------------------------------------------------
 *  Dates are plain 'YYYY-MM-DD' STRINGS from end to end — never Date objects.
 *
 *  new Date('2026-12-25') is parsed as UTC midnight, so west of Greenwich it is the 24th and the
 *  holiday lands on the wrong square. Strings in this format sort and compare correctly as
 *  strings, so none of that can happen. The pool is built with dateStrings:true, so MySQL hands
 *  them over in exactly this shape already.
 * ------------------------------------------------------------------------------------------- */

const pad = (n) => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;          // m is 0-based, like Date
const todayKey = () => {
  const d = new Date();
  return key(d.getFullYear(), d.getMonth(), d.getDate());
};

/** Does this event cover this day? A one-day event has no end_date, so it covers only itself. */
const covers = (ev, dayKey) => dayKey >= ev.event_date && dayKey <= (ev.end_date || ev.event_date);

/* =============================================================================================
 *  2. EVENT FORM
 * ============================================================================================= */

const BLANK = { title: '', event_type: 'holiday', event_date: '', end_date: '', start_time: '', description: '' };

function EventForm({ open, onClose, event, date, scope, onSaved, toast }) {
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setForm(event
      ? {
          title: event.title || '',
          event_type: event.event_type || 'event',
          event_date: event.event_date || '',
          end_date: event.end_date || '',
          start_time: event.start_time || '',
          description: event.description || '',
        }
      : { ...BLANK, event_date: date || todayKey() });
  }, [open, event, date]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        title: form.title.trim(),
        event_type: form.event_type,
        event_date: form.event_date,
        /* Empty boxes are nulls, not empty strings. "" would be stored and then read back as a
           date the calendar cannot draw. */
        end_date: form.end_date || null,
        start_time: form.start_time.trim() || null,
        description: form.description.trim() || null,
      };

      if (event?.id) await api.patch(`/api/calendar/${event.id}`, body);
      else await api.post('/api/calendar', body);

      onSaved?.();
      onClose();
      toast?.ok(event?.id ? 'Event updated.' : 'Event added.');
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  const problems = [];
  if (!form.title.trim()) problems.push('a title');
  if (!form.event_date) problems.push('a date');
  if (form.end_date && form.end_date < form.event_date) problems.push('an end date that is not before the start');

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={event?.id ? 'Edit event' : 'New event'}
      subtitle={scope === 'group'
        ? 'Only your group will see this.'
        : 'Everybody on Lesson Plan will see this.'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={busy} disabled={!!problems.length}>
            {event?.id ? 'Save changes' : 'Add event'}
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        {error && <Alert tone="danger">{error}</Alert>}

        <Field label="Title" required>
          <Input autoFocus placeholder="Republic Day" value={form.title} onChange={set('title')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" required>
            <Select value={form.event_type} onChange={set('event_type')}>
              {Object.entries(TYPES).map(([k, t]) => (
                <option key={k} value={k}>{t.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Time" hint="Optional. Free text — “10:00 AM”, “After lunch”.">
            <Input placeholder="10:00 AM" value={form.start_time} onChange={set('start_time')} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" required>
            <Input type="date" value={form.event_date} onChange={set('event_date')} />
          </Field>
          <Field label="Last day" hint="Optional. For a range — a week of exams, the winter break.">
            <Input type="date" min={form.event_date || undefined} value={form.end_date} onChange={set('end_date')} />
          </Field>
        </div>

        <Field label="Description" hint="Optional. A line or two.">
          <Textarea rows={2} value={form.description} onChange={set('description')} />
        </Field>

        {!!problems.length && <Alert tone="warning">Still needed: {problems.join(', ')}.</Alert>}
      </form>
    </Modal>
  );
}

/* =============================================================================================
 *  3. MONTH GRID
 * ============================================================================================= */

function MonthGrid({ year, month, events, canWrite, onPickDay, onOpenEvent }) {
  /* Leading blanks so the 1st lands under the right weekday, then the days themselves. */
  const cells = useMemo(() => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstWeekday = new Date(year, month, 1).getDay();
    return [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  }, [year, month]);

  const today = todayKey();

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[640px] grid-cols-7 overflow-hidden rounded-xl border border-slate-200">
        {DAYS.map((d) => (
          <div
            key={d}
            className="border-b border-r border-slate-200 bg-slate-50 p-2.5 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500 last:border-r-0"
          >
            {d}
          </div>
        ))}

        {cells.map((day, i) => {
          if (!day) {
            return <div key={`blank-${i}`} className="h-24 border-b border-r border-slate-100 bg-slate-50/40 last:border-r-0 sm:h-28" />;
          }

          const dayKey = key(year, month, day);
          const onThisDay = events.filter((ev) => covers(ev, dayKey));
          const isToday = dayKey === today;

          return (
            <div
              key={dayKey}
              onClick={canWrite ? () => onPickDay(dayKey) : undefined}
              className={cx(
                'group flex h-24 flex-col gap-1 overflow-hidden border-b border-r border-slate-100 p-1.5 transition last:border-r-0 sm:h-28 sm:p-2',
                canWrite ? 'cursor-pointer hover:bg-brand-50/50' : 'bg-white'
              )}
            >
              <div className="flex items-start justify-between">
                <span className={cx(
                  'inline-grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold sm:h-7 sm:w-7 sm:text-xs',
                  isToday ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-700'
                )}>
                  {day}
                </span>
                {canWrite && (
                  <IconPlus className="h-3.5 w-3.5 text-brand-500 opacity-0 transition group-hover:opacity-100" />
                )}
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
                {onThisDay.map((ev) => (
                  /* Its own button so clicking an event opens THAT event, instead of the day's
                     "add new" underneath it. stopPropagation is what separates the two. */
                  <button
                    key={ev.id}
                    type="button"
                    title={ev.description ? `${ev.title} — ${ev.description}` : ev.title}
                    onClick={(e) => { e.stopPropagation(); onOpenEvent(ev); }}
                    className="truncate rounded px-1.5 py-0.5 text-left text-[9px] font-semibold text-white shadow-sm transition hover:brightness-110 sm:text-[10px]"
                    style={{ backgroundColor: typeOf(ev.event_type).color }}
                  >
                    {ev.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* =============================================================================================
 *  4. EVENT LIST
 * ============================================================================================= */

function EventList({ events, month, scope, canEdit, canDelete, onEdit, onDelete }) {
  if (!events.length) {
    return (
      <div className="px-5 py-10 text-center text-xs italic text-slate-400">
        Nothing in {MONTHS[month]}.
      </div>
    );
  }

  return (
    <ul className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto">
      {events.map((ev) => {
        const t = typeOf(ev.event_type);
        const [, mm, dd] = ev.event_date.split('-');
        const weekday = DAYS[new Date(Number(ev.event_date.slice(0, 4)), Number(mm) - 1, Number(dd)).getDay()];
        /* An event is yours when it lives on the calendar you write to. A universal holiday
           showing on a group owner's calendar is there to be read, not changed. */
        const mine = ev.scope === scope;

        return (
          <li key={ev.id} className="group flex gap-3 p-3.5 transition hover:bg-slate-50/70">
            <div className="w-9 shrink-0 text-center">
              <p className="text-[10px] font-bold uppercase text-slate-400">{weekday}</p>
              <p className="text-lg font-bold leading-none text-slate-800">{Number(dd)}</p>
            </div>

            <div className="min-w-0 flex-1 border-l-[3px] pl-3" style={{ borderColor: t.color }}>
              <p className="break-words text-sm font-bold leading-tight text-slate-900">{ev.title}</p>

              <p className="mt-1 truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {ev.start_time ? `${ev.start_time} · ${t.label}` : t.label}
                {ev.end_date ? ` · until ${formatDate(ev.end_date)}` : ''}
              </p>

              {ev.description && (
                <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-snug text-slate-600">
                  {ev.description}
                </p>
              )}

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {ev.scope === 'universal'
                  ? <Badge tone="primary" icon={IconGlobe}>Universal</Badge>
                  : <Badge tone="accent" icon={IconUsers}>Group</Badge>}
                {ev.created_by_name && (
                  <span className="truncate text-[10px] text-slate-400">by {ev.created_by_name}</span>
                )}
              </div>

              {mine && (canEdit || canDelete) && (
                <div className="mt-2 flex gap-1.5 opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100">
                  {canEdit && <IconButton icon={IconPencil} label="Edit" onClick={() => onEdit(ev)} />}
                  {canDelete && <IconButton icon={IconTrash} label="Delete" variant="dangerSoft" onClick={() => onDelete(ev)} />}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* =============================================================================================
 *  5. THE SCREEN
 * ============================================================================================= */

export default function Calendar() {
  const auth = useAuth();
  const toast = useToast();

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  const [scope, setScope] = useState('universal');   // always opens on the universal calendar
  const [meta, setMeta] = useState(null);
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');

  const [form, setForm] = useState({ open: false, event: null, date: '' });
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  const canWrite = !!meta?.canWrite;
  const canEdit = !!meta?.canEdit;
  const canDelete = !!meta?.canDelete;

  /* The window the screen is showing. Sent to the server so one month is one small query
     rather than the whole history on every click of an arrow. */
  const from = key(year, month, 1);
  const to = key(year, month, new Date(year, month + 1, 0).getDate());

  const loadMeta = useCallback(async () => {
    try {
      const { data } = await api.get('/api/calendar/meta', { params: { scope } });
      setMeta(data);
      setError('');
    } catch (err) {
      setError(parseError(err));
    }
  }, [scope]);

  const loadEvents = useCallback(async () => {
    setEvents(null);
    try {
      const { data } = await api.get('/api/calendar', { params: { scope, from, to } });
      setEvents(data.events);
    } catch (err) {
      setError(parseError(err));
      setEvents([]);
    }
  }, [scope, from, to]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { loadEvents(); }, [loadEvents]);

  function step(by) {
    const d = new Date(year, month + by, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  function goToday() {
    const d = new Date();
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  async function remove() {
    setBusy(true);
    try {
      await api.delete(`/api/calendar/${removing.id}`);
      setRemoving(null);
      await loadEvents();
      toast.ok('Event removed.');
    } catch (err) {
      setRemoving(null);
      toast.err(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  /* Clicking an event opens it for editing when you own it, and does nothing when you do not —
     a universal holiday on a group owner's calendar is there to be read, not changed. */
  function openEvent(ev) {
    const mine = scope === 'universal' ? ev.scope === 'universal' : ev.scope === 'group';
    if (mine && canEdit) setForm({ open: true, event: ev, date: '' });
  }

  /* The server already returned only what overlaps this month, so nothing to filter again. */
  const monthEvents = events || [];
  const scopes = meta?.availableScopes || auth.availableScopes || ['universal'];

  return (
    <Shell
      title="Calendar"
      titleIcon={IconCalendar}
      subtitle={scope === 'group'
        ? `${auth.group?.name || 'Your group'} — your own dates, with the shared holidays`
        : 'Shared across Lesson Plan — holidays and term dates'}
    >
      <ToastStack toast={toast} />

      {error && <Alert tone="danger" className="mb-4" onClose={() => setError('')}>{error}</Alert>}

      {/* ----- Which calendar ----- */}
      {scopes.length > 1 && (
        <div className="mb-4 inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {[
            { key: 'universal', label: 'Universal', icon: IconGlobe },
            { key: 'group', label: 'Group', icon: IconUsers },
          ].filter((t) => scopes.includes(t.key)).map(({ key: k, label, icon: Icon }) => (
            <button
              key={k}
              type="button"
              onClick={() => setScope(k)}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-bold transition duration-200',
                scope === k
                  ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-600/30'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-brand-700'
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      )}

      {/* A group owner is a reader on the universal calendar. Say why, and where their own is,
          rather than leaving them hunting for an Add button that is not there. */}
      {meta && !canWrite && meta.writeScope && meta.writeScope !== scope && (
        <Alert tone="info" className="mb-4">
          This calendar is read-only for you — it is shared across Lesson Plan. Dates you add go
          on your group's own calendar.{' '}
          <button type="button" className="font-semibold text-brand-700 underline underline-offset-2" onClick={() => setScope(meta.writeScope)}>
            Switch to Group
          </button>
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
        {/* ----- The month ----- */}
        <Card padded={false} className="order-1">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 sm:p-5">
            <div className="flex items-center gap-1">
              <IconButton icon={IconArrow} label="Previous month" className="rotate-180" onClick={() => step(-1)} />
              <IconButton icon={IconArrow} label="Next month" onClick={() => step(1)} />
              <h2 className="ml-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {MONTHS[month]} {year}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={goToday}>Today</Button>
              {canWrite && (
                <Button size="sm" icon={IconPlus} onClick={() => setForm({ open: true, event: null, date: todayKey() })}>
                  <span className="hidden sm:inline">Add event</span>
                </Button>
              )}
            </div>
          </div>

          <div className="p-3 sm:p-5">
            {events === null ? (
              <Loading label="Opening the calendar…" />
            ) : (
              <MonthGrid
                year={year}
                month={month}
                events={events}
                canWrite={canWrite}
                onPickDay={(d) => setForm({ open: true, event: null, date: d })}
                onOpenEvent={openEvent}
              />
            )}
          </div>
        </Card>

        {/* ----- The side column ----- */}
        <div className="order-2 flex flex-col gap-5">
          <Card title={`Events in ${MONTHS[month]}`} icon={IconCalendar} padded={false}>
            {events === null ? (
              <Loading />
            ) : (
              <EventList
                events={monthEvents}
                month={month}
                scope={scope}
                canEdit={canEdit}
                canDelete={canDelete}
                onEdit={(ev) => setForm({ open: true, event: ev, date: '' })}
                onDelete={setRemoving}
              />
            )}
          </Card>

          <Card title="What the colours mean" padded>
            <ul className="grid grid-cols-2 gap-y-2.5">
              {Object.entries(TYPES).map(([k, t]) => (
                <li key={k} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: t.color }} />
                  <span className="truncate text-xs font-medium text-slate-700">{t.label}</span>
                </li>
              ))}
            </ul>
          </Card>

          {canWrite && (
            <p className="text-xs leading-relaxed text-slate-500">
              Click any day on the grid to add something on that date.
            </p>
          )}
        </div>
      </div>

      {events !== null && !monthEvents.length && !canWrite && (
        <Card className="mt-5">
          <EmptyState icon={IconCalendar} title={`Nothing in ${MONTHS[month]}`}>
            Holidays and term dates appear here as soon as they are published.
          </EmptyState>
        </Card>
      )}

      <EventForm
        open={form.open}
        event={form.event}
        date={form.date}
        scope={scope}
        toast={toast}
        onClose={() => setForm({ open: false, event: null, date: '' })}
        onSaved={loadEvents}
      />

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={busy}
        title={`Delete "${removing?.title}"?`}
        message="This cannot be undone. Everybody who can see this calendar loses the date."
      />
    </Shell>
  );
}