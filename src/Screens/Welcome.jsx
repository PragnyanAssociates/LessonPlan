/* =============================================================================================
 *  src/Screens/Welcome.jsx
 *  ---------------------------------------------------------------------------------------------
 *  The public landing page — the first thing somebody sees. No sign-in, no database, no API.
 *
 *  A signed-in visitor is sent on to their dashboard (section 7) — the sales page is for
 *  visitors only. The buttons really navigate, and the icons come from components/Ui.jsx so
 *  every screen shares one set.
 *
 *  Sections:
 *    1. Data .......... the words shown in the cards, kept together so they are easy to edit
 *    2. Navbar
 *    3. Hero
 *    4. Features
 *    5. CallToAction
 *    6. Footer
 *    7. Welcome ....... puts the five pieces together
 * ============================================================================================= */

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Brand,
  Button,
  FullPageLoader,
  IconArrow,
  IconBooks,
  IconCap,
  IconCheck,
  IconShield,
  IconUsers,
} from '../components/Ui';

/* =============================================================================================
 *  1. DATA
 * ============================================================================================= */

const FEATURES = [
  {
    icon: IconBooks,
    title: 'One library, every board',
    text: 'Academic books arranged by syllabus, class and subject — plus a general shelf for everything else.',
  },
  {
    icon: IconUsers,
    title: 'Built for schools and groups',
    text: 'Buy seats for your whole team, hand out roles, and keep your own material private to your group.',
  },
  {
    icon: IconShield,
    title: 'You decide who can do what',
    text: 'Roles are yours to design. Give a coordinator the library and nothing else.',
  },
];

const HERO_POINTS = ['Verified email and phone', 'Pick multiple syllabuses', 'Group seats from 5'];

const PANEL_POINTS = [
  'Books sorted by syllabus, class and subject',
  'A general shelf for free reading',
  'Your own private shelf if you are a group',
  'Roles so your team sees only their screens',
];

/* =============================================================================================
 *  2. NAVBAR
 * ============================================================================================= */

function Navbar({ goSignIn, goSignUp }) {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
      <Brand to={null} />

      {/* whitespace-nowrap stops "Get started" breaking onto two lines on a phone. */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <Button variant="ghost" onClick={goSignIn} className="px-3 sm:px-3.5">
          Sign in
        </Button>
        <Button onClick={goSignUp} className="px-3.5 sm:px-4">
          Get started
          <IconArrow className="hidden h-4 w-4 sm:block" />
        </Button>
      </div>
    </header>
  );
}

/* =============================================================================================
 *  3. HERO
 *  Two columns on a large screen. On a phone the panel drops underneath the text.
 * ============================================================================================= */

function Hero({ goSignIn, goSignUp }) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-8 pt-4 sm:pt-10">
      <div className="grid animate-fade-up items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        {/* ----- Left: the pitch ----- */}
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1 text-[11px] font-bold text-accent-600">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400" />
            Lesson planning for Indian classrooms
          </span>

          <h1 className="mt-4 text-[34px] font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl">
            Plan every lesson from
            <span className="text-brand-500"> one shelf</span>.
          </h1>

          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-slate-500 sm:text-base">
            Choose the syllabuses you teach and Lesson Plan narrows the whole library down to the books you
            actually need — Telangana, Andhra Pradesh, CBSE, ICSE and more. Teach on your own, or bring your
            whole school.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button size="lg" iconRight={IconArrow} onClick={goSignUp}>
              Create your account
            </Button>
            <Button size="lg" variant="outline" onClick={goSignIn}>
              I already have one
            </Button>
          </div>

          <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-500">
            {HERO_POINTS.map((point) => (
              <li key={point} className="flex items-center gap-1.5">
                <IconCheck className="h-4 w-4 text-green-600" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        {/* ----- Right: the panel ----- */}
        <div className="rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-brand-50 p-6 shadow-lift sm:p-8">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white">
            <IconCap className="h-6 w-6" />
          </span>

          <p className="mt-5 text-lg font-bold text-slate-900">What you get on day one</p>

          <ul className="mt-4 flex flex-col gap-3">
            {PANEL_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm text-slate-700">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-green-100 text-green-700">
                  <IconCheck className="h-3 w-3" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* =============================================================================================
 *  4. FEATURES
 * ============================================================================================= */

function Features() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <div className="grid gap-4 sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div
            key={title}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <Icon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 text-[15px] font-bold text-slate-900">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* =============================================================================================
 *  5. CALL TO ACTION
 * ============================================================================================= */

function CallToAction({ goSignUp }) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-14">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-ink-800 to-ink-900 px-6 py-10 text-center sm:px-10 sm:py-12">
        <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Ready to set up your shelf?
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-slate-300">
          Create an account, pick your syllabuses, and your library is filtered for you from the first
          minute.
        </p>
        <button
          type="button"
          onClick={goSignUp}
          className="mx-auto mt-6 inline-flex items-center gap-2 rounded-xl bg-accent-400 px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-accent-500 active:bg-accent-600"
        >
          Get started
          <IconArrow className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

/* =============================================================================================
 *  6. FOOTER
 * ============================================================================================= */

function Footer() {
  return (
    <footer className="border-t border-slate-200 py-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 text-xs text-slate-500 sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-500 text-white">
            <IconCap className="h-4 w-4" />
          </span>
          <span className="font-bold text-slate-700">Lesson Plan</span>
        </div>
        <p>© {new Date().getFullYear()} SmartEdz LLP, Hyderabad. All rights reserved.</p>
      </div>
    </footer>
  );
}

/* =============================================================================================
 *  7. THE SCREEN
 * ============================================================================================= */

export default function Welcome() {
  const navigate = useNavigate();
  const { user, loading, homeFor } = useAuth();
  const goSignIn = () => navigate('/signin');
  const goSignUp = () => navigate('/signup');

  /* Somebody already signed in has no use for the sales page — send them to their dashboard.
     This is also the safety net for any stray link: App.js sends unknown paths to "/", and
     from here a signed-in person carries on to their own screen instead of seeing
     "Get started" again. */
  useEffect(() => {
    if (!loading && user) navigate(homeFor(user), { replace: true });
  }, [loading, user, homeFor, navigate]);

  if (loading || user) return <FullPageLoader label="Opening Lesson Plan…" />;

  return (
    <div className="page-bg min-h-screen font-sans">
      <Navbar goSignIn={goSignIn} goSignUp={goSignUp} />
      <Hero goSignIn={goSignIn} goSignUp={goSignUp} />
      <Features />
      <CallToAction goSignUp={goSignUp} />
      <Footer />
    </div>
  );
}