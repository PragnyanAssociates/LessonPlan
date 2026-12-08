/* =============================================================================================
 *  src/components/Library/Library.jsx
 *  ---------------------------------------------------------------------------------------------
 *  THE LIBRARY MODULE — the whole thing in one file.
 *
 *    1. ScopeTabs ...... Universal / My group. Shows itself ONLY when there are two shelves,
 *                        so the company team never sees a Group tab. Opens on Universal.
 *    2. TaxonomyPanel .. create, rename, switch off and delete syllabuses, classes, subjects
 *    3. BookForm ....... add/edit. Academic books take syllabus + class + subject;
 *                        general books take an author instead.
 *    4. Shelf UI ....... stat strip, chips, view switch, compact card, table, cover zoom
 *    5. Library ........ the screen: filters, the grid, and the "Manage lists" portal
 *
 *  Styled to match Welcome.jsx — same brand/accent palette, same rounded-2xl surfaces, same
 *  soft lift on hover, same staggered entrance.
 *
 *  Page order, top to bottom: the shelf you are on, then what is on it, then how to search it.
 *    tabs (Universal / group)  ->  counts  ->  chips  ->  search + filters + view  ->  books
 *
 *  Who may do what is decided by the SERVER. This file only draws what the server allows,
 *  from meta.canWrite / canEdit / canDelete.
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { parseError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Shell from '../Shell';
import {
  IconCap, IconGrid, formatDate,
  Alert, Badge, Button, Card, ConfirmDialog, EmptyState, Field, IconBooks, IconCompass,
  IconExternal, IconFilter, IconGlobe, IconLayers, IconPencil, IconPlus, IconSearch,
  IconShapes, IconSparkle, IconTrash, IconUsers, IconX, IconButton, Input, Loading, Modal,
  Select, Textarea, Toggle, ToastStack, cx, useToast,
} from '../Ui';

/* =============================================================================================
 *  0. LOCAL MOTION + ICONS
 *  Keyframes match Welcome.jsx so the app and the landing page feel like one product.
 * ============================================================================================= */

const KEYFRAMES = `
@keyframes libRise { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:none } }
.lib-rise { opacity:0; animation:libRise .45s cubic-bezier(.22,1,.36,1) forwards }
@media (prefers-reduced-motion: reduce) {
  .lib-rise { animation:none !important; opacity:1 !important; transform:none !important }
}
`;

const SVG = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

const IconRows = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} {...SVG}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

const IconZoom = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} {...SVG}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5M11 8.5v5M8.5 11h5" />
  </svg>
);

/* The group shelf is labelled "Group" everywhere rather than by its own name. One short, stable
   word reads better in a tab than "uday's school", and it never overflows. */
const GROUP_LABEL = 'Group';

/* Soft blobs behind the page, same palette as the landing screen. */
function Backdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -right-[12%] -top-[18%] h-[42vw] w-[42vw] rounded-full bg-gradient-to-br from-brand-100/50 to-brand-50/20" />
      <div className="absolute -left-[10%] top-[42%] h-[30vw] w-[30vw] rounded-full bg-accent-50/50" />
      <div className="absolute bottom-[4%] right-[8%] h-[22vw] w-[22vw] rounded-full bg-brand-50/60" />
    </div>
  );
}

/* Page buttons, styled like the landing page: brand fill, soft shadow, a small lift on hover.
   Local so the shared Button in Ui.jsx keeps working the same way on every other screen. */
const BTN_BASE =
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold transition duration-200 active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50';

const BTN_VARIANT = {
  primary: 'bg-brand-600 text-white shadow-md shadow-brand-600/25 outline-brand-600 hover:-translate-y-0.5 hover:bg-brand-700 hover:shadow-lg hover:shadow-brand-600/30',
  outline: 'border border-slate-200 bg-white text-slate-700 shadow-sm outline-brand-600 hover:-translate-y-0.5 hover:border-brand-300 hover:text-brand-700 hover:shadow-md',
  soft: 'border border-brand-200 bg-brand-50 text-brand-700 outline-brand-600 hover:-translate-y-0.5 hover:bg-brand-100 hover:shadow-sm',
};

function Btn({ variant = 'primary', icon: Icon, children, className, ...rest }) {
  return (
    <button type="button" className={cx(BTN_BASE, BTN_VARIANT[variant], 'px-3 py-2.5 sm:px-3.5', className)} {...rest}>
      {Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  );
}

/* Tab bar. The selected tab is a bright brand gradient with a coloured shadow — the old dark
   navy pill read as "a button" rather than "the one you are on", which is the whole job here. */
function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cx('inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm', className)}>
      {tabs.map(({ key, label, icon: Icon, count }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-pressed={active}
            className={cx(
              'inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-bold transition duration-200 sm:flex-none',
              active
                ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-600/30'
                : 'text-slate-500 hover:bg-slate-50 hover:text-brand-700'
            )}
          >
            {Icon && <Icon className="h-4 w-4" />}
            {label}
            {count !== undefined && (
              <span className={cx('rounded-full px-1.5 text-[10px] font-bold', active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500')}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* =============================================================================================
 *  1. SCOPE TABS
 * ============================================================================================= */

export function ScopeTabs({ available = ['universal'], value, onChange }) {
  /* One shelf means there is nothing to switch between — draw nothing at all. */
  if (!available || available.length < 2) return null;

  return (
    <Tabs
      tabs={[
        { key: 'universal', label: 'Universal', icon: IconGlobe },
        { key: 'group', label: GROUP_LABEL, icon: IconUsers },
      ].filter((t) => available.includes(t.key))}
      value={value}
      onChange={onChange}
      className="w-full sm:w-auto"
    />
  );
}

/* =============================================================================================
 *  2. TAXONOMY PANEL
 *  One component used three times. Syllabuses, classes and subjects only differ in the fields
 *  they carry, so they share one code path.
 * ============================================================================================= */

const TAXONOMY = {
  syllabuses: {
    label: 'Syllabus', plural: 'Syllabus types', icon: IconCompass,
    fields: ['name', 'code', 'description'], requires: ['name', 'code'],
    placeholder: { name: 'Central Board of Secondary Education', code: 'CBSE' },
    help: 'A board or programme. Books hang off these, and plans are sold by syllabus.',
  },
  classes: {
    label: 'Class', plural: 'Classes', icon: IconLayers,
    fields: ['name', 'code'], requires: ['name'],
    placeholder: { name: 'Class 10', code: 'C10' },
    help: 'The year or grade an academic book belongs to.',
  },
  subjects: {
    label: 'Subject', plural: 'Subjects', icon: IconShapes,
    fields: ['name', 'code'], requires: ['name'],
    placeholder: { name: 'Mathematics', code: 'MAT' },
    help: 'The subject an academic book belongs to.',
  },
};

export function TaxonomyPanel({ type, scope, canWrite, onChanged, toast }) {
  const def = TAXONOMY[type];
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);   // null | {} for new | the row
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/library/taxonomy/${type}`, { params: { scope } });
      setItems(data.items);
      setError('');
    } catch (err) {
      setError(parseError(err));
      setItems([]);
    }
  }, [type, scope]);

  useEffect(() => { load(); }, [load]);

  function open(row) {
    setEditing(row || {});
    setForm(row
      ? { name: row.name || '', code: row.code || '', description: row.description || '', is_active: !!row.is_active }
      : { name: '', code: '', description: '', is_active: true });
  }

  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      const body = { is_active: form.is_active };
      def.fields.forEach((f) => { body[f] = form[f] ?? ''; });

      if (editing?.id) await api.patch(`/api/library/taxonomy/${type}/${editing.id}`, body);
      else await api.post(`/api/library/taxonomy/${type}`, body);

      setEditing(null);
      await load();
      onChanged?.();
      toast?.ok(`${def.label} ${editing?.id ? 'updated' : 'added'}.`);
    } catch (err) {
      toast?.err(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.delete(`/api/library/taxonomy/${type}/${removing.id}`);
      setRemoving(null);
      await load();
      onChanged?.();
      toast?.ok(`${def.label} removed.`);
    } catch (err) {
      setRemoving(null);
      toast?.err(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  const missing = def.requires.filter((f) => !String(form[f] || '').trim());

  return (
    <Card
      title={def.plural}
      subtitle={def.help}
      icon={def.icon}
      padded={false}
      actions={canWrite && <Button size="sm" icon={IconPlus} onClick={() => open(null)}>Add</Button>}
    >
      {error && <div className="px-4 pt-4 sm:px-5"><Alert tone="danger">{error}</Alert></div>}

      {items === null ? (
        <Loading />
      ) : !items.length ? (
        <EmptyState
          icon={def.icon}
          title={`No ${def.plural.toLowerCase()} yet`}
          action={canWrite && <Button icon={IconPlus} onClick={() => open(null)}>{`Add a ${def.label.toLowerCase()}`}</Button>}
        >
          {scope === 'group' ? 'Anything you add here stays inside your group.' : 'Anything you add here is visible to everybody.'}
        </EmptyState>
      ) : (
        <div className="p-4 sm:p-5">
          <ul className="flex flex-col gap-2">
            {items.map((row) => (
              <li key={row.id} className={cx('flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 transition hover:border-brand-200 hover:bg-brand-50/40', !row.is_active && 'bg-slate-50')}>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className={cx('truncate text-sm font-bold', row.is_active ? 'text-slate-900' : 'text-slate-400 line-through')}>
                      {row.name}
                    </span>
                    {row.code && <Badge tone="primary">{row.code}</Badge>}
                    {!row.is_active && <Badge tone="neutral">Off</Badge>}
                  </p>
                  {row.description && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{row.description}</p>}
                </div>

                {canWrite && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <IconButton icon={IconPencil} label="Edit" onClick={() => open(row)} />
                    <IconButton icon={IconTrash} label="Delete" variant="dangerSoft" onClick={() => setRemoving(row)} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ----- Add / edit ----- */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        size="sm"
        title={editing?.id ? `Edit ${def.label.toLowerCase()}` : `Add a ${def.label.toLowerCase()}`}
        subtitle={scope === 'group' ? 'Only your group will see this.' : 'Everybody on Lesson Plan will see this.'}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={save} loading={busy} disabled={!!missing.length}>
              {editing?.id ? 'Save changes' : `Add ${def.label.toLowerCase()}`}
            </Button>
          </>
        }
      >
        <form onSubmit={save} className="flex flex-col gap-4">
          <Field label="Name" required>
            <Input autoFocus placeholder={def.placeholder.name} value={form.name || ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>

          {def.fields.includes('code') && (
            <Field label="Short code" required={def.requires.includes('code')} hint="Saved in capitals. Used in badges and filters.">
              <Input placeholder={def.placeholder.code} value={form.code || ''} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
            </Field>
          )}

          {def.fields.includes('description') && (
            <Field label="Description" hint="Optional.">
              <Textarea rows={2} value={form.description || ''} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </Field>
          )}

          <Toggle checked={!!form.is_active} onChange={(v) => setForm((f) => ({ ...f, is_active: v }))} label="Visible to readers" />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={busy}
        title={`Delete ${removing?.name}?`}
        message={`This cannot be undone. If any book still uses this ${def.label.toLowerCase()} the delete is refused — switch it off instead.`}
      />
    </Card>
  );
}

/* =============================================================================================
 *  3. BOOK FORM
 * ============================================================================================= */

const EMPTY_BOOK = {
  book_type: 'academic', title: '', author: '', publisher: '', description: '',
  language: 'English', edition_year: '', page_count: '', cover_url: '',
  syllabus_id: '', class_id: '', subject_id: '', external_url: '', file_url: '', is_active: true,
};

export function BookForm({ open, onClose, book, meta, scope, onSaved, toast }) {
  const [form, setForm] = useState(EMPTY_BOOK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setForm(book
      ? {
          ...EMPTY_BOOK, ...book,
          syllabus_id: book.syllabus_id || '', class_id: book.class_id || '', subject_id: book.subject_id || '',
          edition_year: book.edition_year || '', page_count: book.page_count || '',
          author: book.author || '', publisher: book.publisher || '', description: book.description || '',
          language: book.language || '', cover_url: book.cover_url || '',
          external_url: book.external_url || '', file_url: book.file_url || '',
          is_active: !!book.is_active,
        }
      : EMPTY_BOOK);
  }, [open, book]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const academic = form.book_type === 'academic';

  const problems = useMemo(() => {
    const list = [];
    if (!String(form.title).trim()) list.push('a title');
    if (academic) {
      if (!form.syllabus_id) list.push('a syllabus');
      if (!form.class_id) list.push('a class');
      if (!form.subject_id) list.push('a subject');
    } else if (!String(form.author).trim()) {
      list.push('an author');
    }
    if (!String(form.external_url).trim() && !String(form.file_url).trim()) list.push('a link');
    return list;
  }, [form, academic]);

  async function save(e) {
    e?.preventDefault();
    if (problems.length) return;
    setBusy(true);
    setError('');
    try {
      const body = {
        book_type: form.book_type,
        title: form.title.trim(),
        author: form.author?.trim() || null,
        publisher: form.publisher?.trim() || null,
        description: form.description?.trim() || null,
        language: form.language?.trim() || null,
        edition_year: form.edition_year || null,
        page_count: form.page_count || null,
        cover_url: form.cover_url?.trim() || null,
        external_url: form.external_url?.trim() || null,
        file_url: form.file_url?.trim() || null,
        is_active: form.is_active,
        syllabus_id: academic ? form.syllabus_id : null,
        class_id: academic ? form.class_id : null,
        subject_id: academic ? form.subject_id : null,
      };

      if (book?.id) await api.patch(`/api/library/books/${book.id}`, body);
      else await api.post('/api/library/books', body);

      onSaved?.();
      onClose();
      toast?.ok(`Book ${book?.id ? 'updated' : 'added'}.`);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={book?.id ? 'Edit book' : 'Add a book'}
      subtitle={scope === 'group'
        ? 'This book will only be visible inside your group.'
        : 'This book will be visible to every reader whose plan covers its syllabus.'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={busy} disabled={!!problems.length}>
            {book?.id ? 'Save changes' : 'Add book'}
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        {error && <Alert tone="danger">{error}</Alert>}

        {/* ----- Which kind of book ----- */}
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['academic', IconBooks, 'Academic', 'Belongs to a syllabus, class and subject.'],
            ['general', IconSparkle, 'General', 'Free reading — Rich Dad Poor Dad and the like.'],
          ].map(([key, Icon, label, text]) => {
            const active = form.book_type === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setForm((f) => ({ ...f, book_type: key }))}
                className={cx('flex items-start gap-3 rounded-xl border p-3.5 text-left transition',
                  active ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-300')}
              >
                <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', active ? 'bg-brand-500 text-white' : 'bg-slate-100 text-slate-500')}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{label}</span>
                  <span className="block text-xs leading-snug text-slate-500">{text}</span>
                </span>
              </button>
            );
          })}
        </div>

        <Field label="Title" required>
          <Input autoFocus placeholder="Mathematics Textbook for Class 10" value={form.title} onChange={set('title')} />
        </Field>

        {/* ----- Where it belongs ----- */}
        {academic ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Syllabus" required>
              <Select value={form.syllabus_id} onChange={set('syllabus_id')}>
                <option value="">Select</option>
                {meta.syllabuses.map((s) => (
                  <option key={s.id} value={s.id}>{s.code ? `${s.code} — ${s.name}` : s.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Class" required>
              <Select value={form.class_id} onChange={set('class_id')}>
                <option value="">Select</option>
                {meta.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Subject" required>
              <Select value={form.subject_id} onChange={set('subject_id')}>
                <option value="">Select</option>
                {meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Author" required={!academic} hint={academic ? 'Optional for an academic book.' : undefined}>
            <Input placeholder="Robert T. Kiyosaki" value={form.author} onChange={set('author')} />
          </Field>
          <Field label="Publisher" hint="Optional.">
            <Input placeholder={academic ? 'NCERT' : 'Plata Publishing'} value={form.publisher} onChange={set('publisher')} />
          </Field>
        </div>

        <hr className="border-slate-200" />

        <Field label="Link to the book" required hint="A PDF link or a web page. One of these two is enough.">
          <Input placeholder="https://ncert.nic.in/textbook.pdf" value={form.external_url} onChange={set('external_url')} />
        </Field>

        <Field label="File link" hint="Optional — use this when the file is on your own storage.">
          <Input placeholder="https://storage.example.com/book.pdf" value={form.file_url} onChange={set('file_url')} />
        </Field>

        <Field label="Cover image link" hint="Optional.">
          <Input placeholder="https://…/cover.jpg" value={form.cover_url} onChange={set('cover_url')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Language"><Input placeholder="English" value={form.language} onChange={set('language')} /></Field>
          <Field label="Edition year"><Input type="number" inputMode="numeric" placeholder="2024" value={form.edition_year} onChange={set('edition_year')} /></Field>
          <Field label="Pages"><Input type="number" inputMode="numeric" placeholder="248" value={form.page_count} onChange={set('page_count')} /></Field>
        </div>

        <Field label="Description" hint="Optional. A line or two about the book.">
          <Textarea rows={2} value={form.description} onChange={set('description')} />
        </Field>

        <Toggle checked={!!form.is_active} onChange={(v) => setForm((f) => ({ ...f, is_active: v }))} label="Visible to readers" />

        {!!problems.length && <Alert tone="warning">Still needed: {problems.join(', ')}.</Alert>}
      </form>
    </Modal>
  );
}

/* =============================================================================================
 *  4. SHELF UI
 * ============================================================================================= */

/* ----- 4.1 Stat strip. Same treatment as the four-up strip on the landing page. ----- */

function StatStrip({ stats }) {
  return (
    <div className="lib-rise mb-4 grid grid-cols-3 gap-x-2 gap-y-2 rounded-2xl border border-brand-100/70 bg-brand-50/60 px-3 py-2.5 backdrop-blur sm:gap-x-5 sm:divide-x sm:divide-brand-200/60 sm:px-5 sm:py-3">
      {stats.map(({ label, value, icon: Icon, tone }, i) => (
        <div key={label} className={cx('flex min-w-0 items-center gap-2 sm:gap-3', i && 'sm:pl-5')}>
          <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white shadow-sm sm:h-10 sm:w-10 sm:rounded-xl',
            tone === 'accent' ? 'text-accent-500' : tone === 'info' ? 'text-indigo-500' : 'text-brand-600')}>
            <Icon className="h-[45%] w-[45%]" />
          </span>
          <span className="min-w-0">
            <span className="block text-base font-extrabold leading-none text-slate-900 sm:text-xl">{value}</span>
            <span className="mt-1 block truncate text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-[11px]">{label}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/* ----- 4.2 Chips + view switch ----- */

function Chips({ value, onChange, chips }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-1.5 sm:gap-2">
      {chips.map(({ key, label, icon: Icon, count }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            className={cx(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition duration-200 sm:px-3.5 sm:text-[13px]',
              active
                ? 'border-transparent bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-600/30 ring-2 ring-brand-200'
                : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700'
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
            {count !== undefined && (
              <span className={cx('rounded-full px-1.5 text-[10px] font-bold', active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500')}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function ViewSwitch({ value, onChange }) {
  return (
    <div className="flex shrink-0 rounded-xl border border-slate-200 bg-white p-1">
      {[['grid', IconGrid, 'Grid view'], ['list', IconRows, 'Table view']].map(([key, Icon, label]) => (
        <button
          key={key}
          type="button"
          aria-label={label}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cx('grid h-8 w-8 place-items-center rounded-lg transition duration-200',
            value === key
              ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-600/30'
              : 'text-slate-400 hover:bg-slate-50 hover:text-brand-600')}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}

/* ----- 4.3 Cover, shared by the card, the table and the zoom ----- */

function Cover({ book, className, imgClass, fit = 'cover' }) {
  const general = book.book_type === 'general';
  return (
    <div className={cx('relative overflow-hidden bg-ink-50', className)}>
      {book.cover_url ? (
        <img
          src={book.cover_url}
          alt=""
          loading="lazy"
          /* absolute + inset-0 pins the picture to the box. Set as a normal in-flow image it
             renders at its NATURAL height — a 1200px cover then spills out and hides the
             title underneath, which is exactly what used to happen here.
             fit="contain" shrinks a tall portrait cover to fit a short box whole, instead of
             cropping it — which is what lets the card be short without losing the artwork. */
          className={cx('absolute inset-0 h-full w-full', fit === 'contain' ? 'object-contain' : 'object-cover', imgClass)}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      ) : (
        <span className={cx('grid h-full w-full place-items-center',
          general ? 'bg-gradient-to-br from-accent-50 to-accent-200' : 'bg-gradient-to-br from-brand-50 to-brand-200')}>
          <IconBooks className={cx('h-1/3 w-1/3', general ? 'text-accent-600' : 'text-brand-600')} />
        </span>
      )}
    </div>
  );
}

/* ----- 4.4 Compact card. Six to a row on a desktop, so everything inside is small by design. */

function BookCard({ book, index, onOpen, delay }) {
  const general = book.book_type === 'general';
  const meta = general
    ? [book.author, book.publisher].filter(Boolean).join(' · ')
    : [book.syllabus_name, book.class_name, book.subject_name].filter(Boolean).join(' · ');

  /* The whole card is the button. Clicking anywhere opens the full record — the cover, every
     field, the description and the Open link — instead of cramming that onto a tile. */
  return (
    <button
      type="button"
      onClick={() => onOpen(book)}
      style={{ animationDelay: `${delay}ms` }}
      className="lib-rise group flex w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-600/10"
    >
      {/* A short 4:3 panel with the whole cover scaled down inside it. A 3:4 box showed the
          cover full-bleed but made every card ~80px taller for no extra information. */}
      <div className="relative">
        <Cover
          book={book}
          fit="contain"
          className="aspect-[4/3] w-full bg-gradient-to-br from-slate-50 to-brand-50/70"
          imgClass="p-1.5 transition duration-300 group-hover:scale-[1.06]"
        />

        {index !== undefined && (
          <span className="absolute left-1.5 top-1.5 rounded-md bg-ink-900/70 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
            {index + 1}
          </span>
        )}
        {!book.is_active && (
          <span className="absolute right-1.5 top-1.5 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
            Hidden
          </span>
        )}
        <span className={cx('absolute bottom-1.5 right-1.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide shadow-sm',
          general ? 'bg-accent-500 text-white' : 'bg-brand-600 text-white')}>
          {general ? 'General' : 'Academic'}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-0.5 border-t border-slate-100 p-2 sm:p-2.5">
        <h3 className="line-clamp-2 text-[11.5px] font-bold leading-snug text-ink-900 sm:text-[12px]">{book.title}</h3>
        {meta && <p className="line-clamp-1 text-[10px] leading-relaxed text-ink-500">{meta}</p>}
        <p className="mt-auto pt-1 text-[9px] font-medium uppercase tracking-wide text-ink-400">
          {book.language || (general ? 'Reading' : 'Academic')}
          {book.edition_year ? ` · ${book.edition_year}` : ''}
        </p>
      </div>
    </button>
  );
}

/* ----- 4.5 Table view. Columns drop away as the screen narrows rather than scrolling off. */

function BookTable({ books, onOpen, onZoom }) {
  const TH = 'px-3 py-2.5 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500';
  const TD = 'px-3 py-2.5 align-middle';

  return (
    <div className="lib-rise overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full border-collapse">
        <thead className="border-b border-slate-200 bg-slate-50/80">
          <tr>
            <th className={cx(TH, 'w-10 text-center')}>#</th>
            <th className={cx(TH, 'w-16')}>Cover</th>
            <th className={TH}>Book</th>
            <th className={cx(TH, 'hidden w-28 sm:table-cell')}>Kind</th>
            <th className={cx(TH, 'hidden lg:table-cell')}>Where it sits</th>
            <th className={cx(TH, 'hidden w-28 xl:table-cell')}>Language</th>
            <th className={cx(TH, 'hidden w-28 xl:table-cell')}>Added</th>
            <th className={cx(TH, 'w-10')}><span className="sr-only">Open</span></th>
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-100">
          {books.map((book, i) => {
            const general = book.book_type === 'general';
            const where = general
              ? [book.author, book.publisher].filter(Boolean).join(' · ')
              : [book.syllabus_name, book.class_name, book.subject_name].filter(Boolean).join(' · ');

            return (
              <tr
                key={book.id}
                onClick={() => onOpen(book)}
                className="cursor-pointer transition hover:bg-brand-50/50"
              >
                <td className={cx(TD, 'text-center text-xs font-bold text-slate-400')}>{i + 1}</td>

                <td className={TD}>
                  {/* Its own button, so a click on the thumbnail zooms instead of opening the
                      record. stopPropagation keeps it from reaching the row underneath. */}
                  <button
                    type="button"
                    aria-label={`Zoom the cover of ${book.title}`}
                    onClick={(e) => { e.stopPropagation(); onZoom(book); }}
                    className="group/zoom relative block h-14 w-10 overflow-hidden rounded-md border border-slate-200 transition hover:border-brand-400 hover:shadow-md"
                  >
                    <Cover book={book} className="h-full w-full" />
                    <span className="absolute inset-0 grid place-items-center bg-ink-900/55 opacity-0 transition group-hover/zoom:opacity-100">
                      <IconZoom className="h-4 w-4 text-white" />
                    </span>
                  </button>
                </td>

                <td className={cx(TD, 'min-w-0')}>
                  <p className="line-clamp-2 text-[13px] font-bold leading-snug text-ink-900">{book.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-500 lg:hidden">{where}</p>
                  {!book.is_active && <span className="mt-1 inline-block"><Badge tone="neutral">Hidden</Badge></span>}
                </td>

                <td className={cx(TD, 'hidden sm:table-cell')}>
                  <Badge tone={general ? 'accent' : 'primary'}>{general ? 'General' : 'Academic'}</Badge>
                </td>

                <td className={cx(TD, 'hidden text-[12px] text-ink-600 lg:table-cell')}>{where || '—'}</td>
                <td className={cx(TD, 'hidden text-[12px] text-ink-600 xl:table-cell')}>{book.language || '—'}</td>
                <td className={cx(TD, 'hidden whitespace-nowrap text-[12px] text-ink-500 xl:table-cell')}>
                  {book.created_at ? formatDate(book.created_at) : '—'}
                </td>

                <td className={cx(TD, 'text-right')}>
                  <span className="inline-grid h-7 w-7 place-items-center rounded-lg text-slate-300 transition group-hover:text-brand-600">
                    <IconExternal className="h-3.5 w-3.5" />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ----- 4.6 Cover zoom ----- */

function CoverZoom({ book, onClose }) {
  if (!book) return null;
  return (
    <Modal open onClose={onClose} size="md" title={book.title} subtitle="Cover">
      <div className="flex justify-center">
        <Cover book={book} className="aspect-[3/4] w-full max-w-[380px] rounded-xl border border-slate-200" />
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------------------------------
 *  4.7 THE FULL RECORD — everything about one book, including the description and the Open link.
 *  Edit and Delete live here too, so the tiles stay clean and nobody deletes a book by
 *  mis-clicking a small bin icon on a grid.
 * ------------------------------------------------------------------------------------------ */

function BookDetail({ book, canEdit, canDelete, onClose, onEdit, onDelete }) {
  if (!book) return null;
  const general = book.book_type === 'general';
  const link = book.external_url || book.file_url;

  const Row = ({ label, value }) =>
    value ? (
      <div className="flex justify-between gap-4 border-b border-ink-100 py-2 last:border-0">
        <dt className="shrink-0 text-xs font-semibold uppercase tracking-wide text-ink-400">{label}</dt>
        <dd className="text-right text-sm font-semibold text-ink-800">{value}</dd>
      </div>
    ) : null;

  return (
    <Modal open onClose={onClose} title={book.title} size="lg">
      <div className="grid gap-5 sm:grid-cols-[11rem_1fr]">
        <Cover book={book} className="mx-auto aspect-[3/4] w-40 rounded-xl border border-ink-100 sm:mx-0 sm:w-full" />

        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap gap-2">
            <Badge tone={general ? 'accent' : 'primary'}>{general ? 'General' : 'Academic'}</Badge>
            {book.scope === 'group' && <Badge tone="info">Group shelf</Badge>}
            {!book.is_active && <Badge tone="neutral">Hidden</Badge>}
          </div>

          <dl>
            {general ? (
              <>
                <Row label="Author" value={book.author} />
                <Row label="Publisher" value={book.publisher} />
              </>
            ) : (
              <>
                <Row label="Board" value={book.syllabus_name} />
                <Row label="Class" value={book.class_name} />
                <Row label="Subject" value={book.subject_name} />
                <Row label="Author" value={book.author} />
                <Row label="Publisher" value={book.publisher} />
              </>
            )}
            <Row label="Language" value={book.language} />
            <Row label="Edition" value={book.edition_year} />
            <Row label="Added" value={book.created_at ? formatDate(book.created_at) : null} />
          </dl>

          {book.description && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Description</p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-600">{book.description}</p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2 border-t border-ink-100 pt-4">
            {link ? (
              <a
                href={link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-ink-900"
              >
                <IconExternal className="h-4 w-4" /> Open the book
              </a>
            ) : (
              <span className="text-sm text-ink-400">No link on this book yet.</span>
            )}
            {canEdit && <Button variant="outline" icon={IconPencil} onClick={() => onEdit(book)}>Edit</Button>}
            {canDelete && <Button variant="dangerSoft" icon={IconTrash} onClick={() => onDelete(book)}>Delete</Button>}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* =============================================================================================
 *  5. THE LIBRARY SCREEN
 * ============================================================================================= */

const NO_FILTERS = { book_type: '', syllabus_id: '', class_id: '', subject_id: '', q: '' };

export default function Library() {
  const auth = useAuth();
  const toast = useToast();

  const [scope, setScope] = useState('universal');   // always opens on Universal
  const [view, setView] = useState('books');          // books | manage
  const [cardView, setCardView] = useState('grid');   // grid | list
  const [viewing, setViewing] = useState(null);       // the book whose full record is open
  const [zooming, setZooming] = useState(null);       // the book whose cover is enlarged
  const [meta, setMeta] = useState(null);
  const [books, setBooks] = useState(null);       // the FILTERED list — what the grid shows
  const [allBooks, setAllBooks] = useState(null); // the whole shelf — what the counts show
  const [error, setError] = useState('');

  const [filters, setFilters] = useState(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);

  const [editing, setEditing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  /* Three separate answers from the server, not one. A role may be allowed to add a book but
     not delete one, so a single flag would either hide a button they should have or show one
     that comes back refused. */
  const canWrite = !!meta?.canWrite;
  const canEdit = !!meta?.canEdit;
  const canDelete = !!meta?.canDelete;

  const loadMeta = useCallback(async () => {
    try {
      const { data } = await api.get('/api/library/meta', { params: { scope } });
      setMeta(data);
      setError('');
    } catch (err) {
      setError(parseError(err));
    }
  }, [scope]);

  const loadBooks = useCallback(async () => {
    setBooks(null);
    try {
      const params = { scope };
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
      const { data } = await api.get('/api/library/books', { params });
      setBooks(data.books);
    } catch (err) {
      setError(parseError(err));
      setBooks([]);
    }
  }, [scope, filters]);

  /* A second, UNFILTERED read of the same shelf. The counts have to describe the shelf, not the
     current filter — otherwise clicking "Academic" rewrote Total books to 1 and General to 0,
     which made the chips useless exactly when you needed them to say what else was there. It
     only re-runs when the shelf changes, so filtering and typing cost nothing extra. */
  const loadCounts = useCallback(async () => {
    try {
      const { data } = await api.get('/api/library/books', { params: { scope } });
      setAllBooks(data.books);
    } catch {
      setAllBooks([]);
    }
  }, [scope]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { loadBooks(); }, [loadBooks]);
  useEffect(() => { loadCounts(); }, [loadCounts]);

  const refresh = useCallback(() => { loadBooks(); loadCounts(); }, [loadBooks, loadCounts]);

  /* Switching shelf clears the filters — the lists are different on each one. */
  function changeScope(next) {
    setScope(next);
    setFilters(NO_FILTERS);
  }

  async function removeBook() {
    setBusy(true);
    try {
      await api.delete(`/api/library/books/${removing.id}`);
      setRemoving(null);
      refresh();
      toast.ok('Book removed.');
    } catch (err) {
      setRemoving(null);
      toast.err(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  const activeFilters = Object.values(filters).filter(Boolean).length;

  /* Always from the whole shelf, never from the filtered list. */
  const totalCount = allBooks?.length;
  const academicCount = (allBooks || []).filter((b) => b.book_type === 'academic').length;
  const generalCount = (allBooks || []).filter((b) => b.book_type === 'general').length;

  /* Manage lists only exists on a shelf you can write to. On Universal a group owner is a
     reader, so there is one tab left — and a tab bar with one tab is just a label. Hide it. */
  const viewTabs = useMemo(
    () =>
      canWrite
        ? [
            { key: 'books', label: 'Books', icon: IconBooks, count: totalCount },
            { key: 'manage', label: 'Manage lists', icon: IconFilter },
          ]
        : [],
    [totalCount, canWrite]
  );

  /* Switching to a shelf without a Manage tab must not strand you on the hidden one. */
  useEffect(() => {
    if (!canWrite && view !== 'books') setView('books');
  }, [canWrite, view]);

  return (
    <Shell
      title="Library"
      titleIcon={IconBooks}
      subtitle={scope === 'group'
        ? `${auth.group?.name || GROUP_LABEL} — private to your group`
        : 'Universal shelf — shared across Lesson Plan'}
    >
      <style>{KEYFRAMES}</style>
      <ToastStack toast={toast} />
      <div className="relative z-0">
      <Backdrop />

      {error && <Alert tone="danger" className="mb-4" onClose={() => setError('')}>{error}</Alert>}

      {/* ----- Which shelf, and what to do on it. Tabs FIRST — the counts below belong to
              whichever shelf is selected, so they have to read as its children. ----- */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ScopeTabs
          available={meta?.availableScopes || auth.availableScopes}
          value={scope}
          onChange={changeScope}
        />
        {viewTabs.length > 1 && (
          <Tabs tabs={viewTabs} value={view} onChange={setView} className="w-full sm:w-auto" />
        )}
      </div>

      <StatStrip
        stats={[
          { label: 'Total books', value: totalCount ?? '—', icon: IconBooks },
          { label: 'Academic', value: allBooks ? academicCount : '—', icon: IconCap, tone: 'info' },
          { label: 'General', value: allBooks ? generalCount : '—', icon: IconLayers, tone: 'accent' },
        ]}
      />

      {/* A group owner can add books, but only to their OWN shelf. On the universal tab they
          are a reader, so the Add / edit / delete buttons are gone — this line says why, and
          where their shelf is, instead of leaving them hunting for a button that moved. */}
      {meta && !canWrite && meta.writeScope && meta.writeScope !== scope && (
        <Alert tone="info" className="mb-4">
          This shelf is read-only for you — it is shared across Lesson Plan. Books you add go on
          your own shelf.{' '}
          <button
            type="button"
            className="font-semibold text-brand-700 underline underline-offset-2"
            onClick={() => changeScope(meta.writeScope)}
          >
            Switch to {auth.group?.name || GROUP_LABEL}
          </button>
        </Alert>
      )}

      {!meta ? (
        <Loading label="Opening the library…" />
      ) : view === 'manage' ? (
        /* ----------------- THE CREATION PORTAL ----------------- */
        <>
          <Alert tone="info" className="mb-4">
            {scope === 'group'
              ? 'Everything you add on this tab belongs to your group alone. Nobody outside it ever sees it.'
              : 'Everything you add on this tab is universal — every Lesson Plan reader can see it.'}
          </Alert>
          <div className="grid gap-5 xl:grid-cols-3">
            {['syllabuses', 'classes', 'subjects'].map((type) => (
              <TaxonomyPanel
                key={`${type}-${scope}`}
                type={type}
                scope={scope}
                canWrite={canWrite}
                toast={toast}
                onChanged={() => { loadMeta(); refresh(); }}
              />
            ))}
          </div>
        </>
      ) : (
        /* ----------------- THE BOOKS ----------------- */
        <>
          <div className="lib-rise mb-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            {/* Chips first: they say WHICH list you are looking at. Everything under them is
                how to narrow that list, which is why the search row sits below. */}
            <Chips
              value={filters.book_type || 'all'}
              onChange={(k) => setFilters((f) => ({ ...f, book_type: k === 'all' ? '' : k }))}
              chips={[
                { key: 'all', label: 'All books', icon: IconGrid, count: totalCount ?? 0 },
                { key: 'academic', label: 'Academic', icon: IconCap, count: academicCount },
                { key: 'general', label: 'General', icon: IconLayers, count: generalCount },
              ]}
            />

            {/* One row from sm up. On a phone the search takes its own line (basis-full) and
                the controls sit beneath it, rather than four things fighting over 320px. */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 basis-full sm:basis-0">
                <Input
                  icon={IconSearch}
                  placeholder="Search by title, author or publisher"
                  value={filters.q}
                  onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                />
              </div>

              <div className="flex flex-1 items-center gap-2 sm:flex-none">
                <Btn
                  variant={showFilters || activeFilters ? 'soft' : 'outline'}
                  icon={IconFilter}
                  onClick={() => setShowFilters((v) => !v)}
                >
                  <span className="hidden md:inline">Filters</span>
                  {activeFilters > 0 && (
                    <span className="rounded-full bg-brand-500 px-1.5 text-[10px] font-bold text-white">{activeFilters}</span>
                  )}
                </Btn>

                <ViewSwitch value={cardView} onChange={setCardView} />

                {/* The one place to add a book. It used to be in the header bar AND a tile in
                    the grid; three doors to one room is two too many. */}
                {canWrite && (
                  <Btn icon={IconPlus} className="ml-auto sm:ml-0" onClick={() => { setEditing(null); setFormOpen(true); }}>
                    <span className="hidden md:inline">Add book</span>
                  </Btn>
                )}
              </div>
            </div>

            {showFilters && (
              <div className="animate-fade-up mt-3 grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Kind">
                  <Select value={filters.book_type} onChange={(e) => setFilters((f) => ({ ...f, book_type: e.target.value }))}>
                    <option value="">All books</option>
                    <option value="academic">Academic</option>
                    <option value="general">General</option>
                  </Select>
                </Field>
                <Field label="Syllabus">
                  <Select value={filters.syllabus_id} onChange={(e) => setFilters((f) => ({ ...f, syllabus_id: e.target.value }))}>
                    <option value="">Any</option>
                    {meta.syllabuses.map((s) => <option key={s.id} value={s.id}>{s.code || s.name}</option>)}
                  </Select>
                </Field>
                <Field label="Class">
                  <Select value={filters.class_id} onChange={(e) => setFilters((f) => ({ ...f, class_id: e.target.value }))}>
                    <option value="">Any</option>
                    {meta.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <Field label="Subject">
                  <Select value={filters.subject_id} onChange={(e) => setFilters((f) => ({ ...f, subject_id: e.target.value }))}>
                    <option value="">Any</option>
                    {meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </Field>
              </div>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
              {scope === 'universal' && !auth.isStaff && (
                <span>
                  Filtered to your plan:{' '}
                  <b className="text-slate-800">{auth.syllabuses.map((s) => s.code).join(', ') || 'no syllabus yet'}</b>
                </span>
              )}
              {activeFilters > 0 && (
                <button type="button" onClick={() => setFilters(NO_FILTERS)} className="ml-auto inline-flex items-center gap-1 font-bold text-brand-600">
                  <IconX className="h-3 w-3" /> Clear filters
                </button>
              )}
            </div>
          </div>

          {books === null ? (
            <Loading label="Fetching books…" />
          ) : !books.length ? (
            <Card>
              <EmptyState
                icon={IconBooks}
                title={activeFilters ? 'Nothing matches those filters' : 'No books on this shelf yet'}
                action={
                  activeFilters
                    ? <Btn variant="outline" onClick={() => setFilters(NO_FILTERS)}>Clear filters</Btn>
                    : canWrite && <Btn icon={IconPlus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add the first book</Btn>
                }
              >
                {!activeFilters && scope === 'universal' && !auth.isStaff
                  ? 'Academic books show up here once they are published for one of your syllabuses.'
                  : undefined}
              </EmptyState>
            </Card>
          ) : cardView === 'list' ? (
            <BookTable books={books} onOpen={setViewing} onZoom={setZooming} />
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {books.map((b, i) => (
                <BookCard key={b.id} book={b} index={i} onOpen={setViewing} delay={Math.min(i, 12) * 35} />
              ))}
            </div>
          )}
        </>
      )}

      </div>
      {/* ---------------------------------------------------------------------------------
          Every dialog lives OUTSIDE the wrapper above.

          That wrapper is `relative z-0`, which creates a stacking context — and a stacking
          context traps its children's z-index no matter how high they go. A Modal at z-50
          inside a z-0 context still loses to the page header at z-30 outside it, so the
          header painted on top of the open dialog. Moving them out puts them back in the
          root context, where z-50 means what it says.
          --------------------------------------------------------------------------------- */}
      <BookDetail
        book={viewing}
        canEdit={canEdit}
        canDelete={canDelete}
        onClose={() => setViewing(null)}
        onEdit={(book) => { setViewing(null); setEditing(book); setFormOpen(true); }}
        onDelete={(book) => { setViewing(null); setRemoving(book); }}
      />

      <CoverZoom book={zooming} onClose={() => setZooming(null)} />

      {meta && (
        <BookForm
          open={formOpen}
          onClose={() => setFormOpen(false)}
          book={editing}
          meta={meta}
          scope={scope}
          toast={toast}
          onSaved={refresh}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={removeBook}
        loading={busy}
        title={`Delete "${removing?.title}"?`}
        message="This cannot be undone. To hide it from readers instead, edit the book and switch off 'Visible to readers'."
      />
    </Shell>
  );
}