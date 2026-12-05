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

  const items = [{ to: '/dashboard', label: 'Dashboard', icon: IconGrid }];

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
              active ? 'bg-brand-500 text-white' : 'text-slate-300 hover:bg-ink-700 hover:text-white'
            )}
          >
            <item.icon className="h-[18px] w-[18px] shrink-0" />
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

export default function Shell({ title, subtitle, actions, children }) {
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
      <div className="px-4 py-5">
        <Brand to={null} onDark />
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <NavList items={items} onNavigate={() => setDrawer(false)} />
      </div>

      <div className="border-t border-white/10 px-3 py-3">
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-ink-700 hover:text-white"
        >
          <IconLogOut className="h-[18px] w-[18px]" />
          Sign out
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen font-sans">
      {/* ----- Sidebar, large screens ----- */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink-800 lg:flex">{sidebar}</aside>

      {/* ----- Drawer, small screens ----- */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Dismiss menu" onClick={() => setDrawer(false)} className="absolute inset-0 cursor-default bg-ink-900/55" />
          <aside className="animate-fade-up relative flex h-full w-[82vw] max-w-xs flex-col bg-ink-800">
            <button
              type="button"
              onClick={() => setDrawer(false)}
              aria-label="Close menu"
              className="absolute right-3 top-5 grid h-9 w-9 place-items-center rounded-xl text-white/80 hover:bg-white/10"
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

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[17px] font-bold leading-tight text-slate-900 sm:text-xl">{title}</h1>
              {subtitle && <p className="truncate text-xs text-slate-500 sm:text-[13px]">{subtitle}</p>}
            </div>

            {actions && <div className="hidden items-center gap-2 sm:flex">{actions}</div>}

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