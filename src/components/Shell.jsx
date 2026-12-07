/* =============================================================================================
 *  src/components/Shell.jsx
 *  ---------------------------------------------------------------------------------------------
 *  The frame every signed-in screen sits inside: a dark sidebar on the left, a sticky header,
 *  and the page itself.
 *
 *  On a large screen the sidebar is always there. Below that it becomes a drawer behind the
 *  hamburger, so nothing is ever squashed on a phone.
 *
 *    1. buildNav .. the menu, worked out from who is signed in
 *    2. NavList
 *    3. Shell ..... the layout
 *
 *  A screen uses it like this:
 *      <Shell title="Library" subtitle="…" actions={<Button>Add book</Button>}>
 *        …the page…
 *      </Shell>
 * ============================================================================================= */

import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  IconArrow, IconBell,
  Badge, Brand, IconBooks, IconCap, IconChevronDown, IconGrid, IconLogOut, IconMenu, IconShield,
  IconCard, IconSettings, IconUsers, IconX, cx, initials,
} from './Ui';

/* =============================================================================================
 *  1. THE MENU
 *  Nothing a person cannot open is ever shown.
 * ============================================================================================= */

export function buildNav({ user, isStaff, isGroupUser, can }) {
  if (!user) return [];

  /* can() comes from AuthContext and answers "does this person's role allow it?". For an
     individual customer it always says yes — they hold no role, so their menu is decided by
     what they have paid for, exactly as it was before roles existed. */
  const allow = typeof can === 'function' ? can : () => true;

  /* ===== WHERE YOUR FLATICON IMAGES GO ======================================================
   * Every line below may carry an `iconUrl`. Add it and that picture replaces the built-in
   * line drawing for that menu item; leave it out and the drawing stays. Either works, and you
   * can do them one at a time.
   *
   *   from the web:   iconUrl: 'https://cdn-icons-png.flaticon.com/512/xxxxx/xxxxx.png'
   *   from the app:   put the file in  lesson/public/icons/library.png
   *                   then write       iconUrl: '/icons/library.png'
   *
   * The second way is the better one for a real site: the picture is served from your own
   * domain, so it keeps working if Flaticon changes a URL or blocks hot-linking. 20x20 is the
   * drawn size, so a 64px PNG is plenty.
   *
   * A URL that fails to load hides itself rather than leaving a broken-image box.
   * ========================================================================================= */
  const items = [{ to: '/dashboard', label: 'Dashboard', icon: IconGrid /* , iconUrl: '/icons/dashboard.png' */ }];

  if (allow('library')) items.push({ to: '/library', label: 'Library', icon: IconBooks });

  /* Users & roles. Same screen both sides of the wall, named for the side you are on:
     your company manages staff, a group manages the people in its school. */
  if (allow('team')) {
    items.push({
      to: '/team',
      label: isGroupUser ? 'Members & roles' : 'Users & roles',
      icon: IconShield,
    });
  }

  /* The company side. Each sits behind its own permission, so you can give somebody Payments
     without giving them Pricing. A group account never sees any of them. */
  if (allow('customers')) items.push({ to: '/customers', label: 'Customers', icon: IconUsers });
  if (allow('payments')) items.push({ to: '/payments', label: 'Payments', icon: IconCard });
  if (allow('plans')) items.push({ to: '/pricing', label: 'Plans & pricing', icon: IconCap });

  /* A group account gets its own area. Company staff never do — groups belong to customers. */
  if (isGroupUser && allow('settings')) items.push({ to: '/group', label: 'My group', icon: IconUsers });

  /* Only a paying customer has a plan to look at. The billing module covers both shapes of
     customer: an individual always has it, a group member only if their role was given it. */
  if (!isStaff && allow('billing')) {
    items.push({ to: '/plans', label: 'Plan & billing', icon: IconCap });
  }

  /* Always last, and never gated — everybody can change their own password. */
  items.push({ to: '/account', label: 'My account', icon: IconSettings });
  return items;
}

/* =============================================================================================
 *  2. NAV LIST
 * ============================================================================================= */

function NavList({ items, onNavigate }) {
  const { pathname } = useLocation();
  return (
    <nav className="flex flex-col gap-1">
      {items.map((item) => {
        const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cx(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
              active
                ? 'bg-brand-50 text-brand-700'
                : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900'
            )}
          >
            {/* ----- THE ICON -------------------------------------------------------------
              * Two ways to draw it, and the picture always wins when there is one:
              *
              *   iconUrl   a picture — this is where your Flaticon images go. Paste the URL
              *             (or drop the file in public/ and use "/icons/library.png") onto the
              *             matching line in buildNav() below.
              *   icon      the built-in line drawing, used whenever there is no picture.
              *
              * The picture is NOT greyed out when inactive. A Flaticon icon is usually full
              * colour, and fading it would just make it look broken rather than unselected —
              * the tinted pill behind the active row already says which one you are on.
              * ---------------------------------------------------------------------------- */}
            {item.iconUrl ? (
              <img
                src={item.iconUrl}
                alt=""
                className="h-[20px] w-[20px] shrink-0 object-contain"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <item.icon className="h-[18px] w-[18px] shrink-0" />
            )}
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/* =============================================================================================
 *  3. SHELL
 * ============================================================================================= */

const ROLE_LABEL = {
  owner: 'Company owner',
  team: 'Team member',
  individual: 'Individual plan',
  group_owner: 'Group owner',
  group_member: 'Group member',
};

export default function Shell({ title, subtitle, titleIcon: TitleIcon, actions, children }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);

  const items = useMemo(() => buildNav(auth), [auth]);

  /* Close the drawer whenever the route changes. */
  useEffect(() => setDrawer(false), [pathname]);

  /* Close the avatar menu on any click outside it. */
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menu]);

  function signOut() {
    auth.signOut();
    navigate('/signin', { replace: true });
  }

  /* The job they hold ("Content editor") is more use to them than the account type ("Team"),
     so show that when they have one and fall back to the type when they do not. */
  const roleLabel = auth.roleName || ROLE_LABEL[auth.user?.role] || auth.user?.role;

  const sidebar = (
    <>
      <div className="border-b border-ink-100 px-4 py-5">
        <Brand to={null} />
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-400">Main menu</p>
        <NavList items={items} onNavigate={() => setDrawer(false)} />

        {/* A quiet nudge toward the Library, for the empty bottom half of the sidebar. It is
            shown only to people who can actually open it — pointing somebody at a door their
            role keeps locked is worse than showing them nothing. */}
        {items.some((i) => i.to === '/library') && (
          <Link
            to="/library"
            onClick={() => setDrawer(false)}
            className="mt-6 block rounded-2xl border border-brand-100 bg-brand-50/70 p-4 transition hover:border-brand-200 hover:bg-brand-50"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white shadow-card">
              <IconBooks className="h-[18px] w-[18px] text-brand-600" />
            </span>
            <p className="mt-3 text-sm font-bold leading-snug text-ink-800">
              Build better<br />lesson plans
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-500">
              Organise and share your learning resources with ease.
            </p>
            <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-brand-700">
              Open the library <IconArrow className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen font-sans">
      {/* ----- Sidebar, large screens ----- */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-ink-100 bg-white lg:flex">{sidebar}</aside>

      {/* ----- Drawer, small screens ----- */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Dismiss menu" onClick={() => setDrawer(false)} className="absolute inset-0 cursor-default bg-ink-900/55" />
          <aside className="animate-fade-up relative flex h-full w-[82vw] max-w-xs flex-col border-r border-ink-100 bg-white">
            <button
              type="button"
              onClick={() => setDrawer(false)}
              aria-label="Close menu"
              className="absolute right-3 top-5 grid h-9 w-9 place-items-center rounded-xl text-ink-400 hover:bg-ink-100 hover:text-ink-700"
            >
              <IconX className="h-[18px] w-[18px]" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      {/* ----- The page ----- */}
      <div className="page-bg flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white lg:hidden"
            >
              <IconMenu className="h-[18px] w-[18px]" />
            </button>

            {/* The icon chip gives each screen a mark you recognise before you have read the
                word — useful when you are flicking between Library and Payments all day. */}
            {TitleIcon && (
              <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 sm:grid">
                <TitleIcon className="h-5 w-5" />
              </span>
            )}

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[17px] font-bold leading-tight text-ink-900 sm:text-xl">{title}</h1>
              {subtitle && <p className="truncate text-xs text-ink-500 sm:text-[13px]">{subtitle}</p>}
            </div>

            {actions && <div className="hidden items-center gap-2 sm:flex">{actions}</div>}

            {/* The bell is a placeholder until notifications are built. It carries no dot,
                because a dot that never means anything teaches people to ignore real ones. */}
            <button
              type="button"
              aria-label="Notifications"
              title="Notifications are not switched on yet"
              className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl border border-ink-200 bg-white text-ink-400 transition hover:bg-ink-50 hover:text-ink-700 sm:grid"
            >
              <IconBell className="h-[18px] w-[18px]" />
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setMenu((v) => !v); }}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 transition hover:bg-slate-50"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-xs font-bold text-white">
                  {initials(auth.user?.full_name)}
                </span>
                <span className="hidden max-w-[140px] text-left leading-tight md:block">
                  <span className="block truncate text-[13px] font-bold text-slate-900">{auth.user?.full_name}</span>
                  <span className="block truncate text-[11px] text-slate-500">{roleLabel}</span>
                </span>
                <IconChevronDown className="hidden h-3.5 w-3.5 text-slate-400 md:block" />
              </button>

              {menu && (
                <div className="animate-fade-up absolute right-0 top-[calc(100%+8px)] w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift">
                  <div className="border-b border-slate-200 px-4 py-3">
                    <p className="truncate text-sm font-bold text-slate-900">{auth.user?.full_name}</p>
                    <p className="truncate text-xs text-slate-500">{auth.user?.email}</p>
                    <Badge tone="primary" className="mt-2">{roleLabel}</Badge>
                  </div>
                  <Link to="/account" className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                    <IconSettings className="h-4 w-4" /> My account
                  </Link>
                  <button type="button" onClick={signOut} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50">
                    <IconLogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* On a phone the page actions move under the title, so nothing is cut off. */}
          {actions && <div className="flex flex-wrap gap-2 px-4 pb-3 sm:hidden">{actions}</div>}
        </header>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6">
          <div className="mx-auto w-full max-w-[1280px]">{children}</div>
        </main>
      </div>
    </div>
  );
}