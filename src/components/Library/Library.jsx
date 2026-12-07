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
 *    4. BookCard
 *    5. Library ........ the screen: filters, the grid, and the "Manage lists" portal
 *
 *  Who may do what is decided by the SERVER. This file only draws what the server allows,
 *  from meta.canWrite.
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { parseError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Shell from '../Shell';
import {
  FilterChips, StatTiles, ViewToggle, IconCap, IconGrid, formatDate,
  Alert, Badge, Button, Card, ConfirmDialog, EmptyState, Field, IconBooks, IconCompass,
  IconExternal, IconFilter, IconGlobe, IconLayers, IconPencil, IconPlus, IconSearch,
  IconShapes, IconSparkle, IconTrash, IconUsers, IconX, IconButton, Input, Loading, Modal,
  PillTabs, Select, Textarea, Toggle, ToastStack, cx, useToast,
} from '../Ui';

/* =============================================================================================
 *  1. SCOPE TABS
 * ============================================================================================= */

export function ScopeTabs({ available = ['universal'], value, onChange, groupName }) {
  /* One shelf means there is nothing to switch between — draw nothing at all. */
  if (!available || available.length < 2) return null;

  return (
    <PillTabs
      tabs={[
        { key: 'universal', label: 'Universal', icon: IconGlobe },
        { key: 'group', label: groupName || 'My group', icon: IconUsers },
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
              <li key={row.id} className={cx('flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3', !row.is_active && 'bg-slate-50')}>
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
 *  4. BOOK CARD
 * ============================================================================================= */

function BookCard({ book, index, onOpen }) {
  const general = book.book_type === 'general';
  const meta = general
    ? [book.author, book.publisher].filter(Boolean).join(' · ')
    : [book.syllabus_name, book.class_name, book.subject_name].filter(Boolean).join(' · ');

  /* The whole card is the button. Clicking anywhere on it opens the full record — the cover,
     every field, the description and the Open link — instead of cramming all of that onto a
     tile the size of a playing card. */
  return (
    <button
      type="button"
      onClick={() => onOpen(book)}
      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white text-left shadow-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
    >
      <div className="relative aspect-[3/4] w-full shrink-0 overflow-hidden bg-ink-50">
        {book.cover_url ? (
          <img
            src={book.cover_url}
            alt=""
            loading="lazy"
            /* absolute + inset-0 pins the picture to the box. Set as a normal in-flow image it
               renders at its NATURAL height — a 1200px cover then spills out and hides the
               title and buttons underneath, which is exactly what used to happen here. */
            className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        ) : (
          <span className={cx('grid h-full w-full place-items-center', general ? 'bg-gradient-to-br from-accent-50 to-accent-200' : 'bg-gradient-to-br from-brand-50 to-brand-200')}>
            <IconBooks className={cx('h-10 w-10', general ? 'text-accent-600' : 'text-brand-600')} />
          </span>
        )}

        {index !== undefined && (
          <span className="absolute left-2.5 top-2.5 rounded-lg bg-ink-900/70 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
            #{index + 1}
          </span>
        )}
        {!book.is_active && (
          <span className="absolute right-2.5 top-2.5"><Badge tone="neutral">Hidden</Badge></span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <h3 className="line-clamp-2 text-sm font-bold uppercase leading-snug tracking-wide text-ink-900">
          {book.title}
        </h3>
        {meta && <p className="line-clamp-2 text-xs leading-relaxed text-ink-500">{meta}</p>}
        <p className="mt-auto pt-2 text-[11px] text-ink-400">
          {book.language || (general ? 'General reading' : 'Academic')}
          {book.edition_year ? ` · ${book.edition_year}` : ''}
          {book.scope === 'group' ? ' · Group shelf' : ''}
        </p>
      </div>
    </button>
  );
}

/* ---------------------------------------------------------------------------------------------
 *  THE FULL RECORD — everything about one book, including the description and the Open link.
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
        <div className="relative mx-auto aspect-[3/4] w-40 overflow-hidden rounded-xl border border-ink-100 bg-ink-50 sm:mx-0 sm:w-full">
          {book.cover_url ? (
            <img
              src={book.cover_url}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <span className={cx('grid h-full w-full place-items-center', general ? 'bg-gradient-to-br from-accent-50 to-accent-200' : 'bg-gradient-to-br from-brand-50 to-brand-200')}>
              <IconBooks className={cx('h-10 w-10', general ? 'text-accent-600' : 'text-brand-600')} />
            </span>
          )}
        </div>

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
  const [meta, setMeta] = useState(null);
  const [books, setBooks] = useState(null);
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

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { loadBooks(); }, [loadBooks]);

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
      await loadBooks();
      toast.ok('Book removed.');
    } catch (err) {
      setRemoving(null);
      toast.err(parseError(err));
    } finally {
      setBusy(false);
    }
  }

  const activeFilters = Object.values(filters).filter(Boolean).length;
  const academicCount = (books || []).filter((b) => b.book_type === 'academic').length;
  const generalCount = (books || []).filter((b) => b.book_type === 'general').length;

  const viewTabs = useMemo(() => {
    const tabs = [{ key: 'books', label: 'Books', icon: IconBooks, count: books?.length }];
    if (canWrite) tabs.push({ key: 'manage', label: 'Manage lists', icon: IconFilter });
    return tabs;
  }, [books, canWrite]);

  return (
    <Shell
      title="Library"
      titleIcon={IconBooks}
      subtitle={scope === 'group'
        ? `${auth.group?.name || 'Your group'} — private to your group`
        : 'Universal shelf — shared across Lesson Plan'}
    >
      <ToastStack toast={toast} />

      {error && <Alert tone="danger" className="mb-4" onClose={() => setError('')}>{error}</Alert>}

      <StatTiles
        stats={[
          { label: 'Total books', value: books?.length ?? '—', icon: IconBooks },
          { label: 'Academic', value: books ? academicCount : '—', icon: IconCap, tone: 'info' },
          { label: 'General', value: books ? generalCount : '—', icon: IconLayers, tone: 'accent' },
        ]}
      />

      {/* ----- Tabs: the shelf, then what to do on it. Both INSIDE the page. ----- */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ScopeTabs
          available={meta?.availableScopes || auth.availableScopes}
          value={scope}
          onChange={changeScope}
          groupName={auth.group?.name}
        />
        <PillTabs tabs={viewTabs} value={view} onChange={setView} className="w-full sm:w-auto" />
      </div>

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
            Switch to {auth.group?.name || 'your shelf'}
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
                onChanged={() => { loadMeta(); loadBooks(); }}
              />
            ))}
          </div>
        </>
      ) : (
        /* ----------------- THE BOOKS ----------------- */
        <>
          <Card padded={false} className="mb-5">
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    icon={IconSearch}
                    placeholder="Search by title, author or publisher"
                    value={filters.q}
                    onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                  />
                </div>
                <Button
                  variant={showFilters || activeFilters ? 'soft' : 'outline'}
                  icon={IconFilter}
                  className="shrink-0"
                  onClick={() => setShowFilters((v) => !v)}
                >
                  <span className="hidden sm:inline">Filters</span>
                  {activeFilters > 0 && (
                    <span className="rounded-full bg-brand-500 px-1.5 text-[10px] font-bold text-white">{activeFilters}</span>
                  )}
                </Button>
                {/* The one place to add a book. It used to be in the header bar AND a tile in
                    the grid; three doors to one room is two too many. */}
                {canWrite && (
                  <Button icon={IconPlus} className="shrink-0" onClick={() => { setEditing(null); setFormOpen(true); }}>
                    <span className="hidden sm:inline">Add book</span>
                  </Button>
                )}
              </div>

              {showFilters && (
                <div className="animate-fade-up grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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

              {/* Chips do the narrowing that the "Kind" dropdown in Filters also does, and both
                  write to the same piece of state — so picking Academic here ticks Academic
                  there. Two controls that disagree about the same list is worse than one. */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <FilterChips
                  value={filters.book_type || 'all'}
                  onChange={(k) => setFilters((f) => ({ ...f, book_type: k === 'all' ? '' : k }))}
                  chips={[
                    { key: 'all', label: 'All books', icon: IconGrid, count: (books || []).length },
                    { key: 'academic', label: 'Academic', icon: IconCap, count: academicCount },
                    { key: 'general', label: 'General', icon: IconLayers, count: generalCount },
                  ]}
                />
                <ViewToggle value={cardView} onChange={setCardView} />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500">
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
          </Card>

          {books === null ? (
            <Loading label="Fetching books…" />
          ) : !books.length ? (
            <Card>
              <EmptyState
                icon={IconBooks}
                title={activeFilters ? 'Nothing matches those filters' : 'No books on this shelf yet'}
                action={
                  activeFilters
                    ? <Button variant="outline" onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button>
                    : canWrite && <Button icon={IconPlus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add the first book</Button>
                }
              >
                {!activeFilters && scope === 'universal' && !auth.isStaff
                  ? 'Academic books show up here once they are published for one of your syllabuses.'
                  : undefined}
              </EmptyState>
            </Card>
          ) : (
            <div className={cardView === 'list'
              ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'
              : 'grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6'}>
              {books.map((b, i) => (
                <BookCard key={b.id} book={b} index={i} onOpen={setViewing} />
              ))}
            </div>
          )}
        </>
      )}

      <BookDetail
        book={viewing}
        canEdit={canEdit}
        canDelete={canDelete}
        onClose={() => setViewing(null)}
        onEdit={(book) => { setViewing(null); setEditing(book); setFormOpen(true); }}
        onDelete={(book) => { setViewing(null); setRemoving(book); }}
      />

      {meta && (
        <BookForm
          open={formOpen}
          onClose={() => setFormOpen(false)}
          book={editing}
          meta={meta}
          scope={scope}
          toast={toast}
          onSaved={loadBooks}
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