/* =============================================================================================
 *  src/components/Ui.jsx
 *  ---------------------------------------------------------------------------------------------
 *  The shared pieces every screen uses. Keeping them here means a button looks the same
 *  everywhere, and changing the look is one edit instead of five.
 *
 *    1. cx .......... joins class names and drops the empty ones
 *    2. Icons ....... plain inline SVG, so there is no icon package to install
 *    3. Brand ....... the Lesson Plan mark and wordmark
 *    4. Button ...... every button in the app
 *    5. Field ....... a label, the input, and the error line under it
 *    6. Input / Select
 *    7. Alert ....... the coloured message box
 *    8. Spinner
 *    9. AuthLayout .. the two-column frame that Sign in and Sign up both sit in
 * ============================================================================================= */

import { Link } from 'react-router-dom';

/* =============================================================================================
 *  1. cx
 * ============================================================================================= */

export const cx = (...parts) => parts.filter(Boolean).join(' ');

/* =============================================================================================
 *  2. ICONS
 * ============================================================================================= */

const svg = (paths, extra = {}) =>
  function Icon({ className = 'w-5 h-5' }) {
    return (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={extra.strokeWidth || 2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {paths}
      </svg>
    );
  };

export const IconCap = svg(
  <>
    <path d="M22 10 12 5 2 10l10 5 10-5Z" />
    <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
  </>
);

export const IconMail = svg(
  <>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m2 7 10 6 10-6" />
  </>
);

export const IconPhone = svg(
  <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
);

export const IconLock = svg(
  <>
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </>
);

export const IconUser = svg(
  <>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </>
);

export const IconAtSign = svg(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
  </>
);

export const IconCheck = svg(<path d="m5 13 4 4L19 7" />, { strokeWidth: 3 });

export const IconCheckCircle = svg(
  <>
    <path d="M22 11.1V12a10 10 0 1 1-5.9-9.1" />
    <path d="m9 11 3 3L22 4" />
  </>
);

export const IconArrow = svg(<path d="M5 12h14M13 6l6 6-6 6" />, { strokeWidth: 2.2 });

export const IconEye = svg(
  <>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </>
);

export const IconEyeOff = svg(
  <>
    <path d="M9.9 4.2A10.9 10.9 0 0 1 12 4c6.4 0 10 7 10 7a18 18 0 0 1-2.4 3.4M6.6 6.6A18 18 0 0 0 2 11s3.6 7 10 7a10.9 10.9 0 0 0 4.4-.9" />
    <path d="M10 10a3 3 0 0 0 4 4" />
    <path d="m2 2 20 20" />
  </>
);

export const IconAlert = svg(
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 8v4M12 16h.01" />
  </>
);

export const IconShield = svg(
  <>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
    <path d="m9 12 2 2 4-4" />
  </>
);

export const IconBooks = svg(
  <>
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
  </>
);

export const IconUsers = svg(
  <>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </>
);

/* =============================================================================================
 *  3. BRAND
 * ============================================================================================= */

export function Brand({ to = '/' }) {
  const inner = (
    <span className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-card">
        <IconCap className="h-5 w-5" />
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-bold tracking-tight text-slate-900">Lesson Plan</span>
        <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          by SmartEdz
        </span>
      </span>
    </span>
  );

  return to ? <Link to={to}>{inner}</Link> : inner;
}

/* =============================================================================================
 *  4. BUTTON
 * ============================================================================================= */

const VARIANTS = {
  primary: 'bg-brand-500 text-white hover:bg-brand-600 active:bg-brand-700 shadow-card',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
  outline: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-[13px]',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-5 py-3 text-[15px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  className,
  children,
  ...rest
}) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition',
        'disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[variant],
        SIZES[size],
        className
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

/* =============================================================================================
 *  5. FIELD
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

/* =============================================================================================
 *  6. INPUT / SELECT
 * ============================================================================================= */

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
  const border = invalid ? 'border-red-400' : 'border-slate-300';
  return (
    <select {...rest} className={cx(CONTROL, border, className)}>
      {children}
    </select>
  );
}

/** A password box with a show/hide eye built in. */
export function PasswordInput({ show, onToggleShow, invalid, ...rest }) {
  return (
    <span className="relative block">
      <IconLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        {...rest}
        type={show ? 'text' : 'password'}
        className={cx(CONTROL, invalid ? 'border-red-400' : 'border-slate-300', 'pl-10 pr-11')}
      />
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

/* =============================================================================================
 *  7. ALERT
 * ============================================================================================= */

const TONES = {
  info: ['bg-brand-50', 'text-brand-700', IconAlert],
  success: ['bg-green-50', 'text-green-700', IconCheckCircle],
  warning: ['bg-amber-50', 'text-amber-700', IconAlert],
  danger: ['bg-red-50', 'text-red-700', IconAlert],
};

export function Alert({ tone = 'info', title, children, onClose, className }) {
  const [bg, fg, Icon] = TONES[tone] || TONES.info;
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cx('flex items-start gap-3 rounded-xl px-4 py-3 text-sm', bg, fg, className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 break-words">
        {title && <p className="font-bold">{title}</p>}
        {children}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss" className="shrink-0 opacity-60 hover:opacity-100">
          ✕
        </button>
      )}
    </div>
  );
}

/* =============================================================================================
 *  8. SPINNER
 * ============================================================================================= */

export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <span
      aria-label="Loading"
      className={cx('inline-block animate-spin rounded-full border-2 border-brand-500 border-t-transparent', className)}
    />
  );
}

export function FullPageLoader({ label = 'Loading…' }) {
  return (
    <div className="grid min-h-screen place-items-center gap-3 page-bg">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <Spinner />
        {label}
      </div>
    </div>
  );
}

/* =============================================================================================
 *  9. AUTH LAYOUT
 *  The frame Sign in and Sign up both sit inside. On a phone the left column is hidden so
 *  the form gets the whole screen.
 * ============================================================================================= */

const SELLING_POINTS = [
  [IconShield, 'Real verification', 'A code goes to your email and your phone before the account exists.'],
  [IconCheckCircle, 'Only your syllabuses', 'Academic books appear when your plan covers that board.'],
  [IconUser, 'Groups included', 'Buy seats, add your team, and hand out roles.'],
];

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="page-bg min-h-screen font-sans">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-8 px-5 py-8 lg:grid-cols-[1fr_1.05fr]">
        {/* ----- Left: the pitch (large screens only) ----- */}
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

        {/* ----- Right: the form ----- */}
        <main className="w-full">
          <div className="mb-6 lg:hidden">
            <Brand />
          </div>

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