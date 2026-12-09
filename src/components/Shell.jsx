/* =============================================================================================
 *  src/components/Shell.jsx
 *  ---------------------------------------------------------------------------------------------
 *  The frame every signed-in screen sits inside: a sidebar on the left, a sticky header, and the
 *  page itself.
 *
 *  On a large screen the sidebar is always there. Below that it becomes a drawer behind the
 *  hamburger, so nothing is ever squashed on a phone.
 *
 *    1. settingsTabs .. which tabs the merged Settings screen offers this person
 *    2. buildNav ...... the menu, worked out from who is signed in
 *    3. NavList
 *    4. Shell ......... the layout
 *    5. PageFrame ..... Shell, or nothing at all when a screen is embedded in another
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
  Brand, IconBooks, IconCalendar, IconCap, IconGrid, IconLogOut, IconMenu, IconShield,
  IconCard, IconSettings, IconUsers, IconX, cx, initials,
} from './Ui';

/* =============================================================================================
 *  1. THE SETTINGS TABS
 *  ---------------------------------------------------------------------------------------------
 *  The set-up screens used to be a row each in the sidebar — four on the customer side, four on
 *  the company side. None of them is a place you WORK; they are places you go once to set
 *  something up and then rarely return to. That made the menu look like the app, when the app
 *  is really the Library. They are tabs behind one Settings door now, on both sides.
 *
 *      CUSTOMER SIDE          COMPANY SIDE
 *      Plan & billing         Customers
 *      My group               Payments
 *      Members & roles        Plans & pricing
 *                             Users & roles
 *
 *  Nobody ever sees both lists: the company tabs sit behind universal-scope permissions that a
 *  customer's role can never hold, and `!isStaff` keeps Plan & billing off your own staff.
 *
 *  This lives here, next to buildNav, because the menu and the Settings screen have to agree:
 *  the sidebar shows Settings only when there is at least one tab to show inside it, and the
 *  screen draws exactly the tabs listed here. One list, read twice.
 * ============================================================================================= */

export function settingsTabs({ isStaff, isGroupUser, can }) {
  const allow = typeof can === 'function' ? can : () => true;
  const tabs = [];

  /* ----- The customer side ----- */

  /* Only a paying customer has a plan to look at — staff never do. */
  if (!isStaff && allow('billing')) {
    tabs.push({ key: 'billing', label: 'Plan & billing', icon: IconCard });
  }
  /* A group account gets its own area. Company staff never do — groups belong to customers. */
  if (isGroupUser && allow('settings')) {
    tabs.push({ key: 'group', label: 'My group', icon: IconUsers });
  }

  /* ----- The company side -----
     Each one is its own permission, exactly as it was when they were three sidebar rows, so a
     team member can be given Payments without being given Pricing. Nothing here is gated on
     `isStaff`: these are universal-scope modules, and a customer's role cannot hold them. */
  if (allow('customers')) {
    tabs.push({ key: 'customers', label: 'Customers', icon: IconUsers });
  }
  if (allow('payments')) {
    tabs.push({ key: 'payments', label: 'Payments', icon: IconCard });
  }
  if (allow('plans')) {
    tabs.push({ key: 'pricing', label: 'Plans & pricing', icon: IconCap });
  }

  /* ----- Both sides ----- */

  /* Same screen both sides of the wall, named for the side you are on. Last in the row on
     purpose: it is the one you open least, whichever side you are on. */
  if (allow('team')) {
    tabs.push({ key: 'team', label: isGroupUser ? 'Members & roles' : 'Users & roles', icon: IconShield });
  }
  return tabs;
}

/* =============================================================================================
 *  2. THE MENU
 *  Nothing a person cannot open is ever shown.
 * ============================================================================================= */

export function buildNav(auth) {
  const { user, can } = auth;
  if (!user) return [];

  /* can() comes from AuthContext and answers "does this person's role allow it?". For an
     individual customer it always says yes — they hold no role, so their menu is decided by
     what they have paid for, exactly as it was before roles existed. */
  const allow = typeof can === 'function' ? can : () => true;

  /* ===== WHERE YOUR FLATICON IMAGES GO ======================================================
   * Every line below may carry an `iconUrl`. Add it and that picture replaces the built-in
   * line drawing for that menu item; leave it out and the drawing stays.
   *
   *   from the web:   iconUrl: 'https://cdn-icons-png.flaticon.com/512/xxxxx/xxxxx.png'
   *   from the app:   put the file in  lesson/public/icons/library.png
   *                   then write       iconUrl: '/icons/library.png'
   *
   * A URL that fails to load hides itself rather than leaving a broken-image box.
   * ========================================================================================= */
  const items = [{ to: '/dashboard', label: 'Dashboard', icon: IconGrid /* , iconUrl: '/icons/dashboard.png' */ }];

  if (allow('library')) items.push({ to: '/library', label: 'Library', icon: IconBooks });

  /* Customers, Payments and Plans & pricing are deliberately NOT here any more. They are tabs
     inside Settings — see settingsTabs above — which is why the company owner's menu is now the
     same shape as everybody else's: Dashboard, Library, Settings. */

  /* One door for the set-up screens. Hidden entirely when there is nothing behind it, rather
     than opening onto an empty page. */
  if (settingsTabs(auth).length) {
    items.push({ to: '/settings', label: 'Settings', icon: IconSettings });
  }

  /* My account is deliberately NOT here. It hangs off the profile chip in the header instead —
     that chip is already your name and your face, so it is where people look for it. */
  return items;
}

/* =============================================================================================
 *  3. NAV LIST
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
              *   iconUrl   a picture — this is where your Flaticon images go.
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
 *  4. SHELL
 * ============================================================================================= */

const ROLE_LABEL = {
  owner: 'Company owner',
  team: 'Team member',
  individual: 'Individual plan',
  group_owner: 'Group owner',
  group_member: 'Group member',
};

/* The sidebar's brand block and the page header are both exactly this tall, so the rule under
   each one lands on the same pixel and reads as a single line across the whole app. Two blocks
   sized by their own padding will never line up — their contents are different heights. */
const BAR = 'h-[72px]';

export default function Shell({ title, subtitle, titleIcon: TitleIcon, actions, children }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [drawer, setDrawer] = useState(false);

  const items = useMemo(() => buildNav(auth), [auth]);

  /* Close the drawer whenever the route changes. */
  useEffect(() => setDrawer(false), [pathname]);

  function signOut() {
    auth.signOut();
    navigate('/signin', { replace: true });
  }

  /* The job they hold ("Content editor") is more use to them than the account type ("Team"),
     so show that when they have one and fall back to the type when they do not. */
  const roleLabel = auth.roleName || ROLE_LABEL[auth.user?.role] || auth.user?.role;

  const sidebar = (
    <>
      <div className={cx('flex shrink-0 items-center border-b border-slate-200 px-4', BAR)}>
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
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        {sidebar}
      </aside>

      {/* ----- Drawer, small screens ----- */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Dismiss menu" onClick={() => setDrawer(false)} className="absolute inset-0 cursor-default bg-ink-900/55" />
          <aside className="animate-fade-up relative flex h-full w-[82vw] max-w-xs flex-col border-r border-slate-200 bg-white">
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
          <div className={cx('flex items-center gap-3 px-4 sm:px-6', BAR)}>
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

            {/* Straight to the calendar, next to the bell — the two things you glance at
                rather than navigate to. It lights up while you are on it. */}
            <Link
              to="/calendar"
              aria-label="Calendar"
              title="Calendar"
              className={cx(
                'hidden h-10 w-10 shrink-0 place-items-center rounded-xl border transition sm:grid',
                pathname.startsWith('/calendar')
                  ? 'border-brand-200 bg-brand-50 text-brand-600'
                  : 'border-slate-200 bg-white text-ink-400 hover:bg-ink-50 hover:text-brand-600'
              )}
            >
              <IconCalendar className="h-[18px] w-[18px]" />
            </Link>

            {/* The bell is a placeholder until notifications are built. It carries no dot,
                because a dot that never means anything teaches people to ignore real ones. */}
            <button
              type="button"
              aria-label="Notifications"
              title="Notifications are not switched on yet"
              className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-ink-400 transition hover:bg-ink-50 hover:text-ink-700 sm:grid"
            >
              <IconBell className="h-[18px] w-[18px]" />
            </button>

            {/* ----- Who you are, and the way out -----
                The chip IS the link to My account — one click instead of open-menu-then-click,
                and it is why My account no longer needs a row in the sidebar. Sign out sits
                beside it rather than inside a menu: it is the one thing people hunt for, and
                hiding the exit behind a chevron is not a kindness. */}
            <Link
              to="/account"
              title="My account"
              className={cx(
                'flex shrink-0 items-center gap-2 rounded-xl border px-2 py-1.5 transition',
                pathname === '/account'
                  ? 'border-brand-200 bg-brand-50'
                  : 'border-slate-200 bg-white hover:border-brand-200 hover:bg-brand-50/60'
              )}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-500 text-xs font-bold text-white">
                {initials(auth.user?.full_name)}
              </span>
              <span className="hidden max-w-[140px] text-left leading-tight md:block">
                <span className="block truncate text-[13px] font-bold text-slate-900">{auth.user?.full_name}</span>
                <span className="block truncate text-[11px] text-slate-500">{roleLabel}</span>
              </span>
            </Link>

            <button
              type="button"
              onClick={signOut}
              title="Sign out"
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-red-100 bg-red-50 px-2.5 text-[13px] font-semibold text-red-700 transition hover:border-red-200 hover:bg-red-100 sm:px-3"
            >
              <IconLogOut className="h-4 w-4" />
              <span className="hidden lg:inline">Sign out</span>
            </button>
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

/* =============================================================================================
 *  5. PAGE FRAME
 *  ---------------------------------------------------------------------------------------------
 *  A screen that can stand on its own OR sit inside another one. Plan & billing, My group and
 *  Members & roles are all three now reached through Settings, which already draws the Shell —
 *  so when they are embedded they must render their content and nothing else. Two Shells inside
 *  each other means two sidebars, two headers and two sets of page padding.
 * ============================================================================================= */

export function PageFrame({ embedded = false, children, ...shellProps }) {
  if (embedded) return <>{children}</>;
  return <Shell {...shellProps}>{children}</Shell>;
}