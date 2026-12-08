/* =============================================================================================
 *  src/components/Ui.jsx
 *  ---------------------------------------------------------------------------------------------
 *  THE DESIGN SYSTEM. Every screen imports from this one file, so a button looks the same
 *  everywhere and changing the look is one edit instead of fifteen.
 *
 *  Nothing in here knows about the backend or the router — it is all presentation.
 *
 *    1.  Helpers ........ cx, initials, rupees, formatDate, titleCase
 *    2.  Icons .......... plain inline SVG, so there is no icon package to install
 *    3.  Brand
 *    4.  Button / IconButton
 *    5.  Form controls .. Field, Input, Select, Textarea, PasswordInput, Toggle, Checkbox
 *    6.  Surfaces ....... Card, StatCard, Badge, StatusBadge, Alert, EmptyState
 *    7.  Loading ........ Spinner, Loading, FullPageLoader
 *    8.  Table .......... scrolls sideways on a phone instead of breaking the page
 *    9.  Modal .......... Modal, ConfirmDialog
 *    10. Tabs ........... pills INSIDE the page, never a bar across the top
 *    11. Toasts ......... useToast + ToastStack
 *    12. AuthLayout ..... the frame Sign in and Sign up sit in
 * ============================================================================================= */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

/* =============================================================================================
 *  1. HELPERS
 * ============================================================================================= */

export const cx = (...parts) => parts.filter(Boolean).join(' ');

export function initials(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** 1234.5 -> "₹1,234.50"   1234 -> "₹1,234" */
export function rupees(value) {
  const n = Number(value || 0);
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: n % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(value, { withTime = false } = {}) {
  if (!value) return '—';
  const d = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(value);
  const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  if (!withTime) return date;
  return `${date}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
}

/** 'prefer_not_to_say' -> 'Prefer not to say' */
export const titleCase = (s = '') =>
  String(s).replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/* =============================================================================================
 *  2. ICONS
 * ============================================================================================= */

const svg = (paths, strokeWidth = 2) =>
  function Icon({ className = 'w-5 h-5' }) {
    return (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {paths}
      </svg>
    );
  };

export const IconCap = svg(<><path d="M22 10 12 5 2 10l10 5 10-5Z" /><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" /></>);
export const IconMail = svg(<><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m2 7 10 6 10-6" /></>);
export const IconPhone = svg(<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />);
export const IconLock = svg(<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>);
export const IconUser = svg(<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>);
export const IconUsers = svg(<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>);
export const IconAtSign = svg(<><circle cx="12" cy="12" r="4" /><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" /></>);
export const IconCheck = svg(<path d="m5 13 4 4L19 7" />, 3);
export const IconCheckCircle = svg(<><path d="M22 11.1V12a10 10 0 1 1-5.9-9.1" /><path d="m9 11 3 3L22 4" /></>);
export const IconArrow = svg(<path d="M5 12h14M13 6l6 6-6 6" />, 2.2);
export const IconEye = svg(<><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>);
export const IconEyeOff = svg(<><path d="M9.9 4.2A10.9 10.9 0 0 1 12 4c6.4 0 10 7 10 7a18 18 0 0 1-2.4 3.4M6.6 6.6A18 18 0 0 0 2 11s3.6 7 10 7a10.9 10.9 0 0 0 4.4-.9" /><path d="M10 10a3 3 0 0 0 4 4" /><path d="m2 2 20 20" /></>);
export const IconAlert = svg(<><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></>);
export const IconShield = svg(<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></>);
export const IconBooks = svg(<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>);
export const IconGrid = svg(<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>);
export const IconSettings = svg(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" /></>);
export const IconLogOut = svg(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>);
export const IconMenu = svg(<path d="M3 6h18M3 12h18M3 18h18" />);
export const IconX = svg(<path d="M18 6 6 18M6 6l12 12" />);
export const IconChevronDown = svg(<path d="m6 9 6 6 6-6" />);
export const IconPlus = svg(<path d="M12 5v14M5 12h14" />, 2.2);
export const IconList = svg(<><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1.2" /><circle cx="3.5" cy="12" r="1.2" /><circle cx="3.5" cy="18" r="1.2" /></>);
export const IconBell = svg(<><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></>);
export const IconPencil = svg(<><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></>);
export const IconTrash = svg(<><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M10 11v6M14 11v6" /></>);
export const IconSearch = svg(<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>);
export const IconFilter = svg(<path d="M4 6h16M7 12h10M10 18h4" />, 2.2);
export const IconExternal = svg(<><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" /></>);
export const IconRupee = svg(<path d="M6 3h12M6 8h12M16 21 7 12h2a5 5 0 0 0 0-9" />, 2);
export const IconCard = svg(<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>);
export const IconGlobe = svg(<><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z" /></>);
export const IconSparkle = svg(<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />);
export const IconCompass = svg(<><circle cx="12" cy="12" r="10" /><path d="m16 8-2 6-6 2 2-6Z" /></>);
export const IconLayers = svg(<><path d="m12 2 10 5-10 5L2 7Z" /><path d="m2 12 10 5 10-5M2 17l10 5 10-5" /></>);
export const IconShapes = svg(<><circle cx="7" cy="17" r="4" /><path d="M14 3h7v7h-7z" /><path d="m10.5 3 4 8h-8Z" /></>);
export const IconCrown = svg(<path d="M3 7l4 4 5-7 5 7 4-4-2 12H5Z" />);
export const IconCopy = svg(<><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>);
export const IconRefresh = svg(<><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></>);
export const IconKey = svg(<><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 9.3-9.3M17 5l3 3M14 8l3 3" /></>);
export const IconCalendar = svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
export const IconChart = svg(<><path d="M3 3v18h18" /><path d="M7 15l4-5 3 3 5-7" /></>);

/* =============================================================================================
 *  3. BRAND
 * ============================================================================================= */

export function Brand({ to = '/', onDark = false, compact = false }) {
  const inner = (
    <span className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-card">
        <IconCap className="h-5 w-5" />
      </span>
      {!compact && (
        <span className="min-w-0 leading-tight">
          <span className={cx('block truncate text-[15px] font-bold tracking-tight', onDark ? 'text-white' : 'text-slate-900')}>
            Lesson Plan
          </span>
          <span className={cx('block truncate text-[10px] font-semibold uppercase tracking-[0.14em]', onDark ? 'text-slate-400' : 'text-slate-400')}>
            by SmartEdz
          </span>
        </span>
      )}
    </span>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}

/* =============================================================================================
 *  4. BUTTONS
 * ============================================================================================= */

/* The primary button is NAVY — the same colour as the sidebar, so the thing you are meant to
 * press and the frame around the app read as one piece. `brand` is the lighter SmartEdz blue,
 * kept for the places a navy block would be too heavy. */
const VARIANTS = {
  primary: 'bg-ink-800 text-white hover:bg-ink-900 active:bg-ink-900 shadow-card',
  brand: 'bg-brand-500 text-white hover:bg-brand-600 active:bg-brand-700 shadow-card',
  accent: 'bg-accent-400 text-white hover:bg-accent-500 active:bg-accent-600',
  soft: 'bg-ink-50 text-ink-700 hover:bg-ink-100',
  outline: 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50',
  ghost: 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  dangerSoft: 'bg-red-50 text-red-700 hover:bg-red-100',
};

const SIZES = { sm: 'px-3 py-1.5 text-[13px]', md: 'px-4 py-2.5 text-sm', lg: 'px-5 py-3 text-[15px]' };

export function Button({
  variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight,
  loading = false, className, children, ...rest
}) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition',
        'disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[variant], SIZES[size], className
      )}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        Icon && <Icon className="h-4 w-4" />
      )}
      {children}
      {IconRight && !loading && <IconRight className="h-4 w-4" />}
    </button>
  );
}

export function IconButton({ icon: Icon, label, variant = 'outline', className, ...rest }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl transition disabled:opacity-50', VARIANTS[variant], className)}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/* =============================================================================================
 *  5. FORM CONTROLS
 * ============================================================================================= */

export function Field({ label, hint, error, required, children, className }) {
  return (
    <label className={cx('block', className)}>
      {label && (
        <span className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-slate-800">
          {label}
          {required && <span className="text-red-600">*</span>}
        </span>
      )}
      {children}
      {error ? (
        <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      )}
    </label>
  );
}

const CONTROL =
  'w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition ' +
  'placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';

export function Input({ icon: Icon, invalid, className, ...rest }) {
  const border = invalid ? 'border-red-400' : 'border-slate-300';
  if (!Icon) return <input {...rest} className={cx(CONTROL, border, className)} />;
  return (
    <span className="relative block">
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input {...rest} className={cx(CONTROL, border, 'pl-10', className)} />
    </span>
  );
}

export function Select({ invalid, className, children, ...rest }) {
  return (
    <select {...rest} className={cx(CONTROL, invalid ? 'border-red-400' : 'border-slate-300', className)}>
      {children}
    </select>
  );
}

export function Textarea({ invalid, rows = 3, className, ...rest }) {
  return (
    <textarea {...rest} rows={rows} className={cx(CONTROL, 'resize-y', invalid ? 'border-red-400' : 'border-slate-300', className)} />
  );
}

export function PasswordInput({ show, onToggleShow, invalid, ...rest }) {
  return (
    <span className="relative block">
      <IconLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input {...rest} type={show ? 'text' : 'password'} className={cx(CONTROL, invalid ? 'border-red-400' : 'border-slate-300', 'pl-10 pr-11')} />
      <button
        type="button"
        onClick={onToggleShow}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
      >
        {show ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
      </button>
    </span>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={cx('inline-flex items-center gap-2.5', disabled ? 'opacity-50' : 'cursor-pointer')}>
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-brand-500' : 'bg-slate-300')}
      >
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
      {label && <span className="text-sm text-slate-700">{label}</span>}
    </label>
  );
}

/* `...rest` lands on the real <input>, so aria-label, name, data-* and the rest reach the thing
 * a screen reader and a test actually look at. The visible box is a <span>, so without this
 * there would be nothing on the input to name it. */
export function Checkbox({ checked, onChange, label, disabled, className, ...rest }) {
  return (
    <label className={cx('inline-flex select-none items-center gap-2 text-sm', disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer', className)}>
      {/* The real input comes FIRST in the DOM so the box after it can use Tailwind's `peer`
          to show a focus ring. The input is visually hidden, so without this a keyboard user
          tabbing through a grid of these has no idea which one they are on. */}
      <input type="checkbox" className="peer sr-only" checked={!!checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} {...rest} />
      <span className={cx('grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[6px] border transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 peer-focus-visible:ring-offset-2', checked ? 'border-brand-500 bg-brand-500' : 'border-slate-300 bg-white')}>
        {checked && <IconCheck className="h-3 w-3 text-white" />}
      </span>
      {label && <span className="text-slate-700">{label}</span>}
    </label>
  );
}

/* =============================================================================================
 *  6. SURFACES
 * ============================================================================================= */

export function Card({ title, subtitle, icon: Icon, actions, padded = true, className, children }) {
  return (
    <section className={cx('rounded-2xl border border-slate-200 bg-white shadow-card', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0">
              {title && <h2 className="truncate text-[15px] font-bold text-slate-900">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? 'p-4 sm:p-5' : ''}>{children}</div>
    </section>
  );
}

const TONE_BG = {
  primary: 'bg-brand-50 text-brand-600',
  accent: 'bg-accent-50 text-accent-600',
  success: 'bg-green-50 text-green-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
  info: 'bg-sky-50 text-sky-700',
};

export function StatCard({ label, value, sub, icon: Icon, tone = 'primary' }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-1.5 text-2xl font-bold leading-none text-slate-900">{value}</p>
          {sub && <p className="mt-1.5 truncate text-xs text-slate-500">{sub}</p>}
        </div>
        {Icon && (
          <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', TONE_BG[tone] || TONE_BG.primary)}>
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
    </div>
  );
}

const BADGE_TONE = {
  neutral: 'bg-slate-100 text-slate-600',
  primary: 'bg-brand-50 text-brand-700',
  accent: 'bg-accent-50 text-accent-600',
  success: 'bg-green-100 text-green-700',
  warning: 'bg-amber-100 text-amber-700',
  danger: 'bg-red-100 text-red-700',
  info: 'bg-sky-100 text-sky-700',
};

export function Badge({ tone = 'neutral', icon: Icon, children, className }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold', BADGE_TONE[tone], className)}>
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </span>
  );
}

/** The status words used all over the app, always the same colour. */
export function StatusBadge({ value }) {
  const map = {
    active: 'success', paid: 'success',
    pending: 'warning', created: 'warning',
    suspended: 'danger', failed: 'danger', cancelled: 'danger',
    expired: 'neutral',
  };
  return <Badge tone={map[value] || 'neutral'}>{titleCase(value || '—')}</Badge>;
}

const ALERT_TONE = {
  info: ['bg-brand-50', 'text-brand-700', IconAlert],
  success: ['bg-green-50', 'text-green-700', IconCheckCircle],
  warning: ['bg-amber-50', 'text-amber-700', IconAlert],
  danger: ['bg-red-50', 'text-red-700', IconAlert],
};

export function Alert({ tone = 'info', title, children, onClose, className }) {
  const [bg, fg, Icon] = ALERT_TONE[tone] || ALERT_TONE.info;
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('flex items-start gap-3 rounded-xl px-4 py-3 text-sm', bg, fg, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 break-words">
        {title && <p className="font-bold">{title}</p>}
        {children}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss" className="shrink-0 opacity-60 hover:opacity-100">
          <IconX className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = IconAlert, title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-500">
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* =============================================================================================
 *  7. LOADING
 * ============================================================================================= */

export function Spinner({ className = 'h-5 w-5' }) {
  return <span aria-label="Loading" className={cx('inline-block animate-spin rounded-full border-2 border-brand-500 border-t-transparent', className)} />;
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-sm text-slate-500">
      <Spinner />
      {label}
    </div>
  );
}

export function FullPageLoader({ label = 'Loading…' }) {
  return (
    <div className="page-bg grid min-h-screen place-items-center">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <Spinner />
        {label}
      </div>
    </div>
  );
}

/* =============================================================================================
 *  8. TABLE
 *  The wrapper scrolls sideways by itself, so a wide table never stretches the whole page.
 * ============================================================================================= */

export function Table({ head, children, minWidth = 640, className }) {
  return (
    <div className={cx('-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0', className)}>
      <table className="w-full border-collapse text-sm" style={{ minWidth }}>
        {head && <thead><tr className="border-b border-slate-200">{head}</tr></thead>}
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Th({ children, align = 'left', className }) {
  return (
    <th className={cx('whitespace-nowrap px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400',
      align === 'right' && 'text-right', align === 'center' && 'text-center', align === 'left' && 'text-left', className)}>
      {children}
    </th>
  );
}

export function Td({ children, align = 'left', className, ...rest }) {
  return (
    <td {...rest} className={cx('px-3 py-3 align-middle text-slate-800',
      align === 'right' && 'text-right', align === 'center' && 'text-center', className)}>
      {children}
    </td>
  );
}

export function Tr({ children, className, ...rest }) {
  return <tr {...rest} className={cx('border-b border-slate-100 transition hover:bg-slate-50', className)}>{children}</tr>;
}

/* =============================================================================================
 *  9. MODAL
 * ============================================================================================= */

export function Modal({ open, onClose, title, subtitle, size = 'md', footer, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      {/* The backdrop and the X both close this, so they carry different labels — two
          controls with the same name is confusing with a screen reader. */}
      <button type="button" aria-label="Dismiss dialog" onClick={onClose} className="absolute inset-0 cursor-default bg-ink-900/55" />
      <div className={cx('animate-fade-up relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-lift sm:rounded-2xl', widths[size])}>
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <IconButton icon={IconX} label="Close" variant="ghost" onClick={onClose} />
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Delete', loading }) {
  return (
    <Modal
      open={open} onClose={onClose} title={title} size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  );
}

/* =============================================================================================
 *  10. TABS — pills inside the page
 * ============================================================================================= */

export function PillTabs({ tabs, value, onChange, className }) {
  if (!tabs || tabs.length < 2) return null;
  return (
    <div className={cx('flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-1', className)} role="tablist">
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={cx(
              'flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition',
              active ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500 hover:text-slate-900'
            )}
          >
            {tab.icon && <tab.icon className="h-4 w-4" />}
            {tab.label}
            {tab.count !== undefined && tab.count !== null && (
              <span className={cx('rounded-full px-1.5 py-0.5 text-[10px] font-bold', active ? 'bg-brand-50 text-brand-700' : 'bg-slate-200 text-slate-500')}>
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* =============================================================================================
 *  11. TOASTS
 *      const toast = useToast();   toast.ok('Saved');   <ToastStack toast={toast} />
 * ============================================================================================= */

export function useToast() {
  const [items, setItems] = useState([]);
  const timers = useRef({});

  const push = useCallback((tone, message) => {
    const id = Math.random().toString(36).slice(2);
    setItems((list) => [...list, { id, tone, message }]);
    timers.current[id] = setTimeout(() => {
      setItems((list) => list.filter((t) => t.id !== id));
      delete timers.current[id];
    }, 4200);
  }, []);

  useEffect(() => () => {
    Object.values(timers.current).forEach(clearTimeout);
    timers.current = {};
  }, []);

  return useMemo(() => ({
    ok: (m) => push('success', m),
    err: (m) => push('danger', m),
    info: (m) => push('info', m),
    items,
    dismiss: (id) => setItems((list) => list.filter((t) => t.id !== id)),
  }), [items, push]);
}

export function ToastStack({ toast }) {
  if (!toast?.items?.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-4 z-[60] flex flex-col items-center gap-2 sm:left-auto sm:right-5 sm:items-end">
      {toast.items.map((t) => (
        <div key={t.id} className="pointer-events-auto w-full max-w-sm">
          <Alert tone={t.tone} onClose={() => toast.dismiss(t.id)} className="shadow-lift">{t.message}</Alert>
        </div>
      ))}
    </div>
  );
}

/* =============================================================================================
 *  12. AUTH LAYOUT — the frame Sign in and Sign up sit in
 * ============================================================================================= */

const SELLING_POINTS = [
  [IconShield, 'Real verification', 'A code goes to your email and your phone before the account exists.'],
  [IconCheckCircle, 'Only your syllabuses', 'Academic books appear when your plan covers that board.'],
  [IconUsers, 'Groups included', 'Buy seats, add your team, and keep your own private shelf.'],
];

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="page-bg min-h-screen font-sans">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-8 px-5 py-8 lg:grid-cols-[1fr_1.05fr]">
        <aside className="hidden lg:block">
          <Brand />
          <h2 className="mt-8 text-3xl font-bold leading-tight tracking-tight text-slate-900">
            Everything you teach,
            <br />
            on one shelf.
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-500">
            Choose the syllabuses you work with and Lesson Plan filters the whole library down to the books
            you actually need.
          </p>
          <ul className="mt-8 flex flex-col gap-4">
            {SELLING_POINTS.map(([Icon, heading, text]) => (
              <li key={heading} className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900">{heading}</span>
                  <span className="block text-[13px] leading-relaxed text-slate-500">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>

        <main className="w-full">
          <div className="mb-6 lg:hidden"><Brand /></div>
          <div className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-5 shadow-lift sm:p-7">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-5 text-center text-sm text-slate-500">{footer}</div>}
        </main>
      </div>
    </div>
  );
}

/* =============================================================================================
 *  13. PAGE FURNITURE — the look every screen shares
 *
 *  These four pieces are what make the screens feel like one app rather than nine. They live
 *  here, not in any screen, so a change to the look is one edit in one file.
 * ============================================================================================= */

/**
 * The row of light stat tiles that sits under a page heading — Total books · Academic · General.
 *
 * This replaced a dark gradient banner. The banner looked striking in isolation and wrong in
 * use: it pushed the actual content below the fold, repeated the heading already in the header
 * bar, and fought the white sidebar. These say the same numbers in a quarter of the height.
 *
 * `stats` is [{ label, value, icon, tone }]. tone picks the icon tint: brand (default),
 * accent, success, info.
 */
const TILE_TONES = {
  brand: 'bg-brand-50 text-brand-600',
  accent: 'bg-accent-50 text-accent-500',
  success: 'bg-emerald-50 text-emerald-600',
  info: 'bg-indigo-50 text-indigo-600',
};

export function StatTiles({ stats = [], className }) {
  if (!stats.length) return null;
  return (
    <div className={cx('mb-5 flex flex-wrap gap-3', className)}>
      {stats.map((s) => (
        <div
          key={s.label}
          className="flex min-w-[9.5rem] flex-1 items-center gap-3 rounded-2xl border border-ink-100 bg-white px-4 py-3 shadow-card sm:flex-none"
        >
          {s.icon && (
            <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', TILE_TONES[s.tone] || TILE_TONES.brand)}>
              <s.icon className="h-5 w-5" />
            </span>
          )}
          <span className="min-w-0">
            <span className="block text-xl font-black leading-none text-ink-900">{s.value}</span>
            <span className="mt-1 block truncate text-[11px] font-bold uppercase tracking-wide text-ink-400">
              {s.label}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The row of section tabs at the top of a screen — Plan & billing · My group · Members & roles.
 *
 * Different from PillTabs on purpose. PillTabs is a small grey segmented control for switching a
 * list in place; these are full-size tabs that swap the whole page under them, so the selected
 * one is a solid brand block rather than a white pill on grey. At a glance you can tell which
 * screen you are on from across the room, which is the entire point of a tab.
 */
export function SectionTabs({ tabs, value, onChange, className }) {
  if (!tabs || !tabs.length) return null;
  return (
    <div className={cx('border-b border-slate-200 pb-4', className)}>
      <div className="flex flex-wrap gap-2" role="tablist">
        {tabs.map((t) => {
          const active = t.key === value;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.key)}
              className={cx(
                'inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-[13px] font-semibold transition duration-200 sm:px-4 sm:text-sm',
                active
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700'
              )}
            >
              {t.icon && <t.icon className="h-4 w-4" />}
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A row of counted chips for narrowing a list — All (12) · Academic (9) · General (3).
 *
 * Different from PillTabs on purpose: tabs switch between screens-within-a-screen, chips filter
 * the one list you are already looking at. Using tabs for both makes it unclear which a click
 * is about to do.
 */
export function FilterChips({ chips, value, onChange, className }) {
  if (!chips || chips.length < 2) return null;
  return (
    <div className={cx('flex flex-wrap gap-2', className)} role="group">
      {chips.map((c) => {
        const active = c.key === value;
        return (
          <button
            key={c.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(c.key)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition',
              active
                ? 'border-ink-800 bg-ink-800 text-white shadow-card'
                : 'border-ink-200 bg-white text-ink-600 hover:border-ink-300 hover:text-ink-900'
            )}
          >
            {c.icon && <c.icon className="h-3.5 w-3.5" />}
            {c.label}
            {c.count !== undefined && c.count !== null && (
              <span className={cx('text-[11px] font-bold', active ? 'text-white/70' : 'text-ink-400')}>
                ({c.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Grid or list. Two buttons, one pressed. */
export function ViewToggle({ value, onChange, className }) {
  const opt = (key, Icon, label) => (
    <button
      key={key}
      type="button"
      aria-label={label}
      aria-pressed={value === key}
      onClick={() => onChange(key)}
      className={cx(
        'grid h-9 w-9 place-items-center rounded-lg transition',
        value === key ? 'bg-ink-800 text-white shadow-card' : 'text-ink-400 hover:bg-ink-100 hover:text-ink-700'
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
  return (
    <div className={cx('flex gap-1 rounded-xl border border-ink-200 bg-white p-1', className)}>
      {opt('grid', IconGrid, 'Grid view')}
      {opt('list', IconList, 'List view')}
    </div>
  );
}

/**
 * The dashed "add one" card that sits first in a grid. Being the same size and shape as the
 * real cards, it shows where a new one will land instead of hiding the action in a toolbar.
 */
export function AddCard({ title, body, actionLabel, onClick, icon: Icon = IconPlus }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-[16rem] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50/50 p-6 text-center transition hover:border-brand-400 hover:bg-brand-50/60"
    >
      <span className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-dashed border-ink-300 text-ink-400 transition group-hover:border-brand-400 group-hover:text-brand-600">
        <Icon className="h-6 w-6" />
      </span>
      <span className="text-base font-bold text-ink-800">{title}</span>
      {body && <span className="max-w-[16rem] text-sm leading-relaxed text-ink-500">{body}</span>}
      {actionLabel && (
        <span className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-ink-800 px-4 py-2 text-sm font-semibold text-white transition group-hover:bg-ink-900">
          <Icon className="h-4 w-4" /> {actionLabel}
        </span>
      )}
    </button>
  );
}