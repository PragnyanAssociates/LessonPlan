/* =============================================================================================
 *  src/Screens/Welcome.jsx
 *  ---------------------------------------------------------------------------------------------
 *  Public landing page. One viewport tall, never scrolls, fluid from 320px to 4K.
 *
 *  The hero scene is split by what each technique is actually good at:
 *    • laptop shell, base, glare, shadows ....... CSS            (0 KB)
 *    • the dashboard inside the screen .......... live HTML      (0 KB, always sharp, cycles)
 *    • books / plant / pencils .................. optional PNGs  (~10 KB each, see below)
 *    • paper plane + trail ...................... inline SVG     (~1 KB)
 *
 *  OPTIONAL ART — drop these in `public/hero/` and they fade in automatically. If a file is
 *  missing the layout stays correct and simply renders without it, so nothing breaks.
 *      public/hero/books.webp     ~520x400   transparent, trimmed tight
 *      public/hero/plant.webp     ~400x560
 *      public/hero/pencils.webp   ~300x380
 *  (AVIF is smaller still — add books.avif etc. and they'll be preferred.)
 *
 *  No new dependencies: motion is CSS keyframes + React state, and it honours
 *  prefers-reduced-motion. If you'd rather drive it with framer-motion, the structure maps
 *  one-to-one onto <motion.div> with variants.
 *
 *    1.  Motion + helpers
 *    2.  Icons
 *    3.  Data
 *    4.  Buttons
 *    5.  Backdrop
 *    6.  Navbar
 *    7.  Hero copy
 *    8.  Screen UI (the dynamic part)
 *    9.  Device scene
 *   10.  Strip + feature cards
 *   11.  Welcome
 * ============================================================================================= */

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  FullPageLoader,
  IconArrow,
  IconBooks,
  IconCap,
  IconCheck,
  IconShield,
  IconUsers,
} from '../components/Ui';

/* =============================================================================================
 *  1. MOTION + HELPERS
 *  Keyframes live in the component so no tailwind.config change is needed.
 * ============================================================================================= */

const KEYFRAMES = `
@keyframes lpRise   { from { opacity:0; transform:translateY(18px) } to { opacity:1; transform:none } }
@keyframes lpFloat  { 0%,100% { transform:translateY(0) } 50% { transform:translateY(-12px) } }
@keyframes lpDrift  { 0%,100% { transform:translateY(0) rotate(0deg) } 50% { transform:translateY(-9px) rotate(-3deg) } }
@keyframes lpView   { from { opacity:0; transform:translateY(8px) scale(.985) } to { opacity:1; transform:none } }
@keyframes lpPulse  { 0%,100% { opacity:1; transform:scale(1) } 50% { opacity:.45; transform:scale(.8) } }
@keyframes lpSweep  { from { background-position:200% 0 } to { background-position:-200% 0 } }
@keyframes lpFill   { from { width:12% } to { width:78% } }
@keyframes lpType   { from { width:0 } to { width:100% } }
@keyframes lpTrail  { to { stroke-dashoffset:-56 } }

.lp-rise  { opacity:0; animation:lpRise .7s cubic-bezier(.22,1,.36,1) forwards }
.lp-float { animation:lpFloat 7s ease-in-out infinite }
.lp-drift { animation:lpDrift 5.5s ease-in-out infinite }
.lp-view  { animation:lpView .5s cubic-bezier(.22,1,.36,1) }
.lp-dot   { animation:lpPulse 1.8s ease-in-out infinite }
.lp-fill  { animation:lpFill 3s cubic-bezier(.4,0,.2,1) forwards }
.lp-type  { animation:lpType 1.1s steps(22) forwards }
.lp-trail { stroke-dasharray:6 8; animation:lpTrail 1.6s linear infinite }
.lp-sweep {
  background-image:linear-gradient(90deg,#e2e8f0 0%,#f1f5f9 40%,#e2e8f0 80%);
  background-size:200% 100%;
  animation:lpSweep 2.4s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .lp-rise,.lp-float,.lp-drift,.lp-view,.lp-dot,.lp-fill,.lp-type,.lp-trail,.lp-sweep {
    animation:none !important; opacity:1 !important; transform:none !important;
  }
}
`;

const prefersReduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* Entrance helper — `delay` is in ms. */
const rise = (delay = 0) => ({ animationDelay: `${delay}ms` });

/* ---------------------------------------------------------------------------------------------
 *  3D ARTWORK — Microsoft Fluent Emoji (MIT licensed), hot-linked from jsDelivr.
 *
 *  Nothing to download, nothing in the repo. `art('books')` returns a ready 3D PNG URL.
 *
 *  FOR PRODUCTION: download these same files once into `public/art/` keeping the filenames
 *  (1f4da_3d.png etc.) and change ASSET_BASE to '/art'. Same images, one fewer origin to
 *  connect to, and you stop depending on someone else's CDN. That single line is the only edit.
 * ------------------------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------------------------
 *  HERO ARTWORK
 *
 *  Point HERO_ART at your rendered illustration (no extension) and it replaces the built-in CSS
 *  laptop. Leave it null and the CSS version renders instead, so the page is never empty.
 *
 *  Export these four files, all the SAME artwork at different sizes/formats:
 *      public/art/hero.avif      1280px wide   ~45 KB   ← what nearly everyone gets
 *      public/art/hero@2x.avif   2560px wide   ~130 KB  ← retina
 *      public/art/hero.webp      1280px wide   ~110 KB  ← Safari < 16 fallback
 *      public/art/hero.png       1280px wide   ~600 KB  ← last resort, rarely downloaded
 *
 *  Then add this ONE line to index.html, inside <head>. It matters more than anything in this
 *  file — it starts the download before React has even parsed, which is what actually makes it
 *  feel instant:
 *      <link rel="preload" as="image" href="/art/hero.avif" type="image/avif" fetchpriority="high">
 * ------------------------------------------------------------------------------------------- */

/* Resolves to public/art/hero.avif — no extension here, HeroArt adds it from HERO_FORMATS.
   Set this back to null to fall back to the built-in CSS laptop. */
const HERO_ART = '/art/hero';

/* List only the formats you actually exported, best first. Adding 'webp' covers the few
   browsers without AVIF. Set HERO_HAS_2X once a hero@2x.<format> file exists — leave it false
   and retina screens simply use the 1x file rather than asking for one that isn't there. */
const HERO_FORMATS = ['avif'];
const HERO_HAS_2X = false;

/* A ~400 byte blurred thumbnail of the same art, inlined so something appears on frame one.
   Generate with: npx sharp-cli -i hero.png -o lqip.jpg resize 24 && base64 lqip.jpg */
const HERO_LQIP = '';

const ASSET_BASE = 'https://cdn.jsdelivr.net/gh/shuding/fluentui-emoji-unicode/assets';

const ART = {
  books: '1f4da',   // 📚
  plant: '1fab4',   // 🪴
  cap: '1f393',     // 🎓
  people: '1f465',  // 👥
  lock: '1f512',    // 🔒
  memo: '1f4dd',    // 📝
};

const art = (key) => `${ASSET_BASE}/${ART[key]}_3d.png`;

/* Hides itself if the asset can't be reached, so the layout never breaks around a missing image. */
function Art({ name, className, style }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <img
      src={art(name)}
      alt=""
      aria-hidden="true"
      decoding="async"
      onError={() => setOk(false)}
      className={className}
      style={style}
    />
  );
}

/* =============================================================================================
 *  2. ICONS
 *  Only what Ui.jsx does not already export.
 * ============================================================================================= */

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

const IconLayers = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} {...S}>
    <path d="M12 3l9 5-9 5-9-5 9-5z" />
    <path d="M3 13l9 5 9-5M3 17l9 5 9-5" />
  </svg>
);

const IconBolt = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} {...S}>
    <path d="M13 2L4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5z" />
  </svg>
);

const IconBell = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} {...S}>
    <path d="M18 8a6 6 0 10-12 0c0 7-2 8-2 8h16s-2-1-2-8" />
    <path d="M10.3 21a2 2 0 003.4 0" />
  </svg>
);

const IconSearch = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} {...S}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);

/* =============================================================================================
 *  3. DATA
 * ============================================================================================= */

const HERO_POINTS = ['Verified email and phone', 'Pick multiple syllabuses', 'Group seats from 5'];

const STRIP = [
  { icon: IconBooks, title: 'Multi-Board Support', text: 'TS, AP, CBSE, ICSE & more', tone: 'brand' },
  { icon: IconLayers, title: 'Complete Library', text: 'Syllabus-wise academic books', tone: 'accent' },
  { icon: IconUsers, title: 'For Individuals & Schools', text: 'Teachers, teams & institutions', tone: 'brand' },
  { icon: IconBolt, title: 'Quick & Simple', text: 'Plan, organize and teach faster', tone: 'accent' },
];

const FEATURES = [
  {
    icon: IconBooks,
    pic: 'books',
    title: 'One library, every board',
    text: 'Academic books arranged by syllabus, class and subject — a general shelf for everything else.',
    tone: 'brand',
  },
  {
    icon: IconUsers,
    pic: 'people',
    title: 'Built for schools and groups',
    text: 'Buy seats for your whole team, hand out roles, and keep your own material private.',
    tone: 'accent',
  },
  {
    icon: IconShield,
    pic: 'lock',
    title: 'You decide who can do what',
    text: 'Roles are yours to design. Give a coordinator the library and nothing else.',
    tone: 'brand',
  },
];

/* The four nav items the mock cycles through, then two that stay put. */
const NAV = ['Dashboard', 'Library', 'Create Plan', 'My Boards'];
const NAV_STATIC = ['Team', 'Settings'];

const TILES = [
  { icon: IconBooks, title: 'Library', text: 'Manage books', tone: 'accent' },
  { icon: IconCap, title: 'Create Plan', text: 'Build lessons', tone: 'brand' },
  { icon: IconLayers, title: 'My Boards', text: 'Organize classes', tone: 'brand' },
  { icon: IconUsers, title: 'Team', text: 'Manage roles', tone: 'accent' },
];

const BOARDS = ['TS Class 8', 'CBSE Class 9', 'ICSE Class 7'];
const SHELF = [
  { c: 'bg-brand-500', t: 'Mathematics' },
  { c: 'bg-accent-400', t: 'Science' },
  { c: 'bg-emerald-500', t: 'Telugu' },
  { c: 'bg-violet-500', t: 'Social' },
];

/* Nothing scrolls, so the lower blocks step aside when there isn't room. The strip is sized to
   fit a phone (2x2, smaller type), so it only needs height — not width — to appear. */
const SHOW_TALL = 'hidden [@media(min-height:620px)]:block';
const SHOW_TALLER = 'hidden lg:[@media(min-height:980px)]:block';

const tone = (t) => (t === 'accent' ? 'bg-accent-50 text-accent-500' : 'bg-brand-50 text-brand-600');

/* =============================================================================================
 *  4. BUTTONS
 *  Local to this page so the landing-only orange / outline treatment never leaks into Ui.jsx.
 * ============================================================================================= */

const BTN =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition-[transform,background-color,box-shadow] duration-200 active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

const Primary = ({ children, onClick, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`${BTN} bg-brand-600 text-white shadow-lg shadow-brand-600/25 outline-brand-600 hover:-translate-y-0.5 hover:bg-brand-700 hover:shadow-xl hover:shadow-brand-600/30 ${className}`}
  >
    {children}
  </button>
);

const Outline = ({ children, onClick, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`${BTN} border border-slate-200 bg-white text-slate-700 shadow-sm outline-brand-600 hover:-translate-y-0.5 hover:border-brand-300 hover:text-brand-700 hover:shadow-md ${className}`}
  >
    {children}
  </button>
);

/* =============================================================================================
 *  5. BACKDROP
 * ============================================================================================= */

function Backdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -right-[14%] -top-[26%] h-[52vw] w-[52vw] rounded-full bg-gradient-to-br from-brand-100/70 to-brand-50/30" />
      <div className="absolute right-[10%] top-[6%] h-[28vw] w-[28vw] rounded-full bg-brand-50/80" />
      <div className="absolute -left-[12%] top-[34%] h-[26vw] w-[26vw] rounded-full bg-accent-50/60" />
    </div>
  );
}

/* =============================================================================================
 *  6. NAVBAR
 * ============================================================================================= */

/* Brand only, centred. Sign in / Create account live in the hero, so repeating them up here
   just gave the eye two competing places to click. */
function Navbar() {
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-[1560px] shrink-0 items-center justify-center px-[clamp(1rem,3vw,2.5rem)] pb-[clamp(.5rem,1.6vh,1.4rem)] pt-[clamp(1.5rem,5vh,4rem)]">
      <div className="lp-rise flex items-center gap-2.5 sm:gap-3" style={rise(0)}>
        <span className="grid h-[clamp(38px,5.4vh,68px)] w-[clamp(38px,5.4vh,68px)] place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/25">
          <IconCap className="h-[55%] w-[55%]" />
        </span>
        <span className="leading-none">
          <span className="block text-[clamp(1.2rem,5vw,1.6rem)] font-extrabold tracking-tight text-slate-900 lg:text-[clamp(1.5rem,2.1vw,2.25rem)]">
            Lesson Plan
          </span>
          <span className="mt-1.5 block text-[clamp(.55rem,2vw,.7rem)] font-bold uppercase tracking-[.22em] text-slate-400 lg:text-[clamp(.62rem,.78vw,.88rem)]">
            by SmartEdz
          </span>
        </span>
      </div>
    </header>
  );
}

/* =============================================================================================
 *  7. HERO COPY
 * ============================================================================================= */

function HeroCopy({ goSignIn, goSignUp }) {
  return (
    <div className="min-w-0 text-center lg:text-left">
      <span
        className="lp-rise inline-flex items-center gap-2 rounded-full bg-accent-50 px-3 py-1.5 text-[clamp(.62rem,2.6vw,.8rem)] font-bold text-accent-600 lg:text-[clamp(.7rem,.85vw,.9rem)]"
        style={rise(120)}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-accent-400 lp-dot" />
        Lesson planning for Indian classrooms
      </span>

      <h1
        className="lp-rise mt-[clamp(.6rem,1.6vh,1.1rem)] text-[clamp(1.7rem,6.4vw,2.6rem)] font-extrabold leading-[1.08] tracking-tight text-slate-900 lg:text-[clamp(2rem,3.5vw,3.5rem)]"
        style={rise(200)}
      >
        Plan every lesson from{' '}
        <span className="relative whitespace-nowrap text-brand-600">
          one shelf.
          <svg
            viewBox="0 0 200 10"
            preserveAspectRatio="none"
            className="absolute -bottom-1 left-0 h-[.28em] w-full text-accent-400"
          >
            <path d="M2 7 C60 1, 140 1, 198 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </svg>
        </span>
      </h1>

      <p
        className="lp-rise mx-auto mt-[clamp(.6rem,1.8vh,1.2rem)] max-w-[46ch] text-[clamp(.8rem,3.4vw,.95rem)] leading-relaxed text-slate-500 lg:mx-0 lg:max-w-[52ch] lg:text-[clamp(.9rem,1.1vw,1.1rem)]"
        style={rise(280)}
      >
        Choose the syllabuses you teach and Lesson Plan narrows the whole library down to the books you
        actually need — Telangana, Andhra Pradesh, CBSE, ICSE and more. Teach on your own, or bring your
        whole school.
      </p>

      <div
        className="lp-rise mt-[clamp(.9rem,2.2vh,1.6rem)] flex flex-wrap justify-center gap-3 lg:justify-start"
        style={rise(360)}
      >
        <Primary
          onClick={goSignUp}
          className="px-[clamp(1rem,2vw,1.9rem)] py-[clamp(.6rem,1.4vh,1rem)] text-[clamp(.85rem,1.05vw,1.05rem)]"
        >
          Create your account
          <IconArrow className="h-4 w-4" />
        </Primary>
        <Outline
          onClick={goSignIn}
          className="px-[clamp(1.4rem,2.4vw,2.2rem)] py-[clamp(.6rem,1.4vh,1rem)] text-[clamp(.85rem,1.05vw,1.05rem)]"
        >
          Sign in
        </Outline>
      </div>

      <ul
        className="lp-rise mt-[clamp(.9rem,2.2vh,1.5rem)] flex flex-wrap justify-center gap-x-[clamp(.9rem,2vw,2rem)] gap-y-2 text-[clamp(.7rem,2.9vw,.85rem)] text-slate-600 lg:justify-start lg:text-[clamp(.8rem,.95vw,.98rem)]"
        style={rise(440)}
      >
        {HERO_POINTS.map((point) => (
          <li key={point} className="flex items-center gap-1.5">
            <IconCheck className="h-4 w-4 shrink-0 text-green-600" />
            {point}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* =============================================================================================
 *  8. SCREEN UI
 *  Everything inside the laptop. The root sets one font-size and every child sizes in `em`, so
 *  the whole mock UI scales as one piece at any viewport without a single extra breakpoint.
 * ============================================================================================= */

const Bar = ({ w, c = 'lp-sweep' }) => (
  <span className={`block h-[.45em] rounded-full ${c}`} style={{ width: w }} />
);

function ViewDashboard() {
  return (
    <div className="lp-view flex h-full flex-col gap-[.7em]">
      <p className="text-[1.25em] font-bold text-slate-900">Welcome to Lesson Plan 👋</p>

      <div className="grid grid-cols-4 gap-[.55em]">
        {TILES.map(({ icon: Icon, title, text, tone: t }) => (
          <div
            key={title}
            className="rounded-[.5em] border border-slate-100 bg-white p-[.55em] shadow-[0_1px_3px_rgba(15,23,42,.06)]"
          >
            <span className={`grid h-[1.9em] w-[1.9em] place-items-center rounded-[.4em] ${tone(t)}`}>
              <Icon className="h-[55%] w-[55%]" />
            </span>
            <p className="mt-[.45em] truncate text-[.92em] font-bold text-slate-800">{title}</p>
            <p className="truncate text-[.78em] text-slate-400">{text}</p>
          </div>
        ))}
      </div>

      <p className="mt-[.2em] text-[.95em] font-semibold text-slate-700">Continue Planning</p>
      <div className="flex items-center gap-[.6em] rounded-[.5em] border border-slate-100 bg-white p-[.55em] shadow-[0_1px_3px_rgba(15,23,42,.06)]">
        <span className="grid h-[2.2em] w-[2.2em] shrink-0 place-items-center rounded-[.4em] bg-brand-50 text-brand-600">
          <IconBooks className="h-[55%] w-[55%]" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[.35em]">
          <span className="text-[.85em] font-semibold text-slate-700">Photosynthesis — Class 8 Science</span>
          <span className="h-[.4em] w-full overflow-hidden rounded-full bg-slate-100">
            <span className="lp-fill block h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-400" />
          </span>
        </span>
        <IconArrow className="h-[1.1em] w-[1.1em] shrink-0 text-slate-300" />
      </div>
    </div>
  );
}

function ViewLibrary() {
  return (
    <div className="lp-view flex h-full flex-col gap-[.7em]">
      <div className="flex items-center justify-between">
        <p className="text-[1.25em] font-bold text-slate-900">Library</p>
        <span className="rounded-full bg-brand-50 px-[.7em] py-[.25em] text-[.78em] font-semibold text-brand-600">
          248 books
        </span>
      </div>

      <div className="flex gap-[.4em]">
        {['TS', 'AP', 'CBSE', 'ICSE'].map((chip, i) => (
          <span
            key={chip}
            className={`rounded-full px-[.75em] py-[.3em] text-[.78em] font-semibold ${
              i === 0 ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {chip}
          </span>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-4 gap-[.55em]">
        {SHELF.map(({ c, t }) => (
          <div key={t} className="flex flex-col gap-[.4em] rounded-[.5em] border border-slate-100 bg-white p-[.45em]">
            <span className={`flex h-[3.4em] items-end justify-start rounded-[.35em] ${c} p-[.3em]`}>
              <span className="h-[.8em] w-[.25em] rounded-sm bg-white/70" />
            </span>
            <span className="truncate text-[.8em] font-semibold text-slate-700">{t}</span>
            <Bar w="60%" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ViewCreate() {
  return (
    <div className="lp-view flex h-full flex-col gap-[.7em]">
      <p className="text-[1.25em] font-bold text-slate-900">Create Plan</p>

      <div className="grid flex-1 grid-cols-[1fr_1.3fr] gap-[.6em]">
        <div className="flex flex-col gap-[.5em] rounded-[.5em] border border-slate-100 bg-white p-[.6em]">
          {['Syllabus', 'Class', 'Subject'].map((label, i) => (
            <span key={label} className="flex flex-col gap-[.3em]">
              <span className="text-[.75em] font-semibold text-slate-400">{label}</span>
              <span
                className={`flex h-[1.6em] items-center rounded-[.35em] border px-[.4em] text-[.78em] ${
                  i === 0 ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-500'
                }`}
              >
                {['Telangana', 'Class 8', 'Science'][i]}
              </span>
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-[.45em] rounded-[.5em] border border-slate-100 bg-white p-[.6em]">
          <span className="text-[.8em] font-bold text-slate-700">Lesson outline</span>
          <span className="overflow-hidden whitespace-nowrap">
            <span className="lp-type inline-block overflow-hidden align-middle text-[.78em] text-slate-500">
              Objectives, materials, activity…
            </span>
          </span>
          <Bar w="92%" />
          <Bar w="78%" />
          <Bar w="85%" />
          <Bar w="44%" />
          <span className="mt-auto self-end rounded-[.4em] bg-brand-600 px-[.8em] py-[.35em] text-[.78em] font-semibold text-white">
            Save plan
          </span>
        </div>
      </div>
    </div>
  );
}

function ViewBoards() {
  return (
    <div className="lp-view flex h-full flex-col gap-[.7em]">
      <p className="text-[1.25em] font-bold text-slate-900">My Boards</p>

      <div className="grid flex-1 grid-cols-3 gap-[.55em]">
        {BOARDS.map((board, col) => (
          <div key={board} className="flex flex-col gap-[.45em] rounded-[.5em] bg-slate-50 p-[.5em]">
            <span className="truncate text-[.8em] font-bold text-slate-700">{board}</span>
            {Array.from({ length: 3 - (col % 2) }).map((_, i) => (
              <span
                key={i}
                className="flex flex-col gap-[.3em] rounded-[.4em] border border-slate-100 bg-white p-[.45em] shadow-[0_1px_2px_rgba(15,23,42,.05)]"
              >
                <span className={`h-[.3em] w-[1.6em] rounded-full ${col === 1 ? 'bg-accent-400' : 'bg-brand-400'}`} />
                <Bar w="85%" />
                <Bar w="55%" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const VIEWS = [ViewDashboard, ViewLibrary, ViewCreate, ViewBoards];

function Screen({ view }) {
  const View = VIEWS[view];

  return (
    <div
      className="flex h-full w-full overflow-hidden rounded-[.6em] bg-slate-50 text-left"
      style={{ fontSize: 'clamp(5px, .62vw, 10.5px)' }}
    >
      {/* ---------- sidebar ---------- */}
      <aside className="relative flex w-[23%] shrink-0 flex-col gap-[.9em] bg-ink-900 px-[.6em] py-[.8em]">
        <div className="flex items-center gap-[.4em]">
          <span className="grid h-[1.5em] w-[1.5em] place-items-center rounded-[.35em] bg-brand-500 text-white">
            <IconCap className="h-[62%] w-[62%]" />
          </span>
          <span className="truncate text-[.85em] font-bold text-white">Lesson Plan</span>
        </div>

        <div className="relative flex flex-col gap-[.4em]">
          {/* the active pill slides between items — pitch is 1.75em + .4em gap */}
          <span
            className="absolute left-0 h-[1.75em] w-full rounded-[.35em] bg-brand-600 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)]"
            style={{ transform: `translateY(${view * 2.15}em)` }}
          />
          {NAV.map((item, i) => (
            <span
              key={item}
              className={`relative z-10 flex h-[1.75em] items-center truncate rounded-[.35em] px-[.5em] text-[.82em] transition-colors duration-300 ${
                i === view ? 'font-semibold text-white' : 'text-slate-400'
              }`}
            >
              {item}
            </span>
          ))}
          {NAV_STATIC.map((item) => (
            <span
              key={item}
              className="relative z-10 flex h-[1.75em] items-center truncate rounded-[.35em] px-[.5em] text-[.82em] text-slate-400"
            >
              {item}
            </span>
          ))}
        </div>
      </aside>

      {/* ---------- main ---------- */}
      <div className="flex min-w-0 flex-1 flex-col gap-[.65em] p-[.8em]">
        <div className="flex items-center gap-[.5em]">
          <span className="flex min-w-0 flex-1 items-center gap-[.35em] rounded-full bg-slate-100 px-[.6em] py-[.3em] text-slate-400">
            <IconSearch className="h-[.9em] w-[.9em]" />
            <span className="truncate text-[.75em]">Search books, plans…</span>
          </span>
          <span className="relative text-slate-400">
            <IconBell className="h-[1.1em] w-[1.1em]" />
            <span className="lp-dot absolute -right-[.1em] -top-[.1em] h-[.35em] w-[.35em] rounded-full bg-accent-500" />
          </span>
          <span className="grid h-[1.5em] w-[1.5em] shrink-0 place-items-center rounded-full bg-brand-500 text-[.65em] font-bold text-white">
            VB
          </span>
        </div>

        <div key={view} className="min-h-0 flex-1">
          <View />
        </div>
      </div>
    </div>
  );
}

/* =============================================================================================
 *  9. DEVICE SCENE
 *  Either the rendered artwork (when HERO_ART is set) or the CSS laptop with the live screen.
 *  Both get the same float + pointer parallax, so the motion is identical either way.
 * ============================================================================================= */

/* Shared pointer parallax. Fine pointers only; off entirely for reduced motion. */
function useTilt() {
  const ref = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReduced()) return undefined;
    if (!window.matchMedia?.('(pointer: fine)').matches) return undefined;

    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      setTilt({
        x: ((e.clientX - r.left) / r.width - 0.5) * 2,
        y: ((e.clientY - r.top) / r.height - 0.5) * 2,
      });
    };
    const onLeave = () => setTilt({ x: 0, y: 0 });

    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', onLeave);
    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  /* Each layer shifts by a different factor — that difference is what reads as depth. */
  const layer = (depth) => ({
    transform: `translate3d(${tilt.x * depth}px, ${tilt.y * depth}px, 0)`,
    transition: 'transform .45s cubic-bezier(.22,1,.36,1)',
  });

  return { ref, layer };
}

/* The rendered illustration. Every line here exists to make it paint as early as possible:
   AVIF first, 1x/2x so phones never pull the retina file, width+height to reserve the box
   (no layout shift), fetchPriority high, and NO lazy loading — this is the LCP element. */
function HeroArt() {
  const { ref, layer } = useTilt();

  return (
    /* The render carries its own transparent padding, so a negative left margin at lg pulls the
       books back toward the copy — closing a gap that is inside the artwork, not in the layout. */
    <div ref={ref} className="relative flex min-w-0 items-center justify-center lg:-ml-[clamp(1rem,4vw,5rem)]">
      <div className="lp-rise w-full max-w-[1100px]" style={rise(220)}>
        {/* The box is capped in BOTH directions: by width on a narrow phone, by viewport height
            on a short laptop. object-contain keeps the aspect ratio whichever one wins, so the
            art fills as much room as exists and never forces a scrollbar. */}
        <div className="lp-float flex items-center justify-center" style={layer(-8)}>
          {/* display:contents so the <img> is the flex item itself — a <picture> wrapper is
              inline and height:auto, which would swallow the max-height cap below. */}
          <picture className="contents">
            {HERO_FORMATS.map((f) => (
              <source
                key={f}
                type={`image/${f}`}
                srcSet={HERO_HAS_2X ? `${HERO_ART}.${f} 1x, ${HERO_ART}@2x.${f} 2x` : `${HERO_ART}.${f}`}
              />
            ))}
            <img
              src={`${HERO_ART}.${HERO_FORMATS[HERO_FORMATS.length - 1]}`}
              alt="The Lesson Plan dashboard, with the library filtered to one syllabus"
              width={1280}
              height={960}
              decoding="async"
              fetchPriority="high"
              /* Two ceilings, because a phone and a 27" monitor want opposite things. On mobile
                 the copy needs the room, so the art is capped low. From lg it takes as much
                 height as the viewport can spare. Whichever limit binds, the ratio holds. */
              className="h-auto max-h-[clamp(120px,26vh,290px)] w-auto max-w-full select-none object-contain lg:max-h-[clamp(260px,64vh,900px)]"
              style={
                HERO_LQIP
                  ? {
                      backgroundImage: `url(data:image/jpeg;base64,${HERO_LQIP})`,
                      backgroundSize: 'cover',
                    }
                  : undefined
              }
            />
          </picture>
        </div>
      </div>
    </div>
  );
}

function DeviceScene() {
  const [view, setView] = useState(0);
  const { ref, layer } = useTilt();

  /* Cycle the dashboard. Paused for anyone who asked for reduced motion. */
  useEffect(() => {
    if (prefersReduced()) return undefined;
    const id = setInterval(() => setView((v) => (v + 1) % VIEWS.length), 3600);
    return () => clearInterval(id);
  }, []);

  return (
    <div ref={ref} className="relative hidden min-w-0 items-center justify-center lg:flex" style={{ perspective: 1200 }}>
      {/* paper plane + trail — kept clear of the screen so it never sits on top of the UI */}
      <svg
        viewBox="0 0 220 120"
        className="lp-drift pointer-events-none absolute -top-[13%] left-[1%] z-0 w-[26%]"
        style={layer(16)}
      >
        <path
          d="M4 112 C34 70, 70 44, 128 30"
          fill="none"
          stroke="#bfdbfe"
          strokeWidth="3"
          strokeLinecap="round"
          className="lp-trail"
        />
        <path d="M150 6 L214 26 L172 44 L166 72 L150 46 L118 40 Z" fill="#fdba74" />
        <path d="M214 26 L166 72 L172 44 Z" fill="#fb923c" />
      </svg>

      <div className="lp-rise relative z-10 w-full max-w-[640px]" style={rise(260)}>
        <div className="lp-float" style={layer(-6)}>
          {/* soft contact shadow */}
          <div className="absolute -bottom-[6%] left-1/2 h-[8%] w-[78%] -translate-x-1/2 rounded-[50%] bg-slate-900/20 blur-xl" />

          {/* lid */}
          <div className="relative rounded-[clamp(10px,1.1vw,18px)] bg-gradient-to-b from-slate-700 to-ink-900 p-[clamp(5px,.7vw,11px)] shadow-[0_30px_70px_-24px_rgba(15,23,42,.55),0_2px_0_rgba(255,255,255,.12)_inset]">
            <span className="absolute left-1/2 top-[clamp(2px,.25vw,4px)] h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-slate-600" />

            <div className="relative h-[clamp(175px,31vh,340px)] w-full overflow-hidden rounded-[clamp(5px,.6vw,9px)]">
              <Screen view={view} />
              {/* glass glare */}
              <span className="pointer-events-none absolute -left-[20%] -top-[60%] h-[220%] w-[55%] rotate-[18deg] bg-gradient-to-r from-white/0 via-white/10 to-white/0" />
            </div>
          </div>

          {/* hinge + base */}
          <div className="relative left-1/2 h-[clamp(8px,1.1vh,14px)] w-[114%] -translate-x-1/2 bg-gradient-to-b from-slate-300 via-slate-200 to-slate-400 shadow-[0_6px_14px_-4px_rgba(15,23,42,.35)] [clip-path:polygon(1.5%_0,98.5%_0,100%_100%,0_100%)]">
            <span className="absolute left-1/2 top-0 h-[32%] w-[13%] -translate-x-1/2 rounded-b-full bg-slate-400/70" />
          </div>
        </div>

      </div>

      {/* view dots — also click targets, so the scene is steerable */}
      <div className="absolute bottom-[-6%] left-1/2 z-30 flex -translate-x-1/2 gap-1.5">
        {VIEWS.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Show ${NAV[i]}`}
            onClick={() => setView(i)}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === view ? 'w-5 bg-brand-600' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

/* =============================================================================================
 *  10. STRIP + FEATURE CARDS
 * ============================================================================================= */

function Strip() {
  return (
    <div className={`${SHOW_TALL} mx-auto w-full max-w-[1560px] px-[clamp(1rem,4vw,2.5rem)] pt-[clamp(.6rem,2vh,1.4rem)]`}>
      {/* 2x2 and compact on a phone, one row with dividers from sm. The labels stay readable
          rather than truncating, so the whole strip survives a 360px screen. */}
      <div
        className="lp-rise grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-2xl border border-brand-100/70 bg-brand-50/60 px-[clamp(.7rem,2vw,2rem)] py-[clamp(.6rem,1.6vh,1.2rem)] backdrop-blur sm:grid-cols-4 sm:gap-x-6 sm:gap-y-3 sm:divide-x sm:divide-brand-200/60"
        style={rise(520)}
      >
        {STRIP.map(({ icon: Icon, title, text, tone: t }, i) => (
          <div
            key={title}
            className={`group flex min-w-0 items-center gap-2 sm:gap-3 ${i ? 'sm:pl-[clamp(.75rem,1.6vw,2rem)]' : ''}`}
          >
            <span
              className={`grid h-[clamp(24px,7vw,30px)] w-[clamp(24px,7vw,30px)] shrink-0 place-items-center rounded-lg bg-white shadow-sm transition group-hover:-translate-y-0.5 group-hover:shadow-md sm:h-[clamp(28px,3.4vh,44px)] sm:w-[clamp(28px,3.4vh,44px)] sm:rounded-xl ${
                t === 'accent' ? 'text-accent-500' : 'text-brand-600'
              }`}
            >
              <Icon className="h-[50%] w-[50%]" />
            </span>
            <span className="min-w-0">
              <span className="block text-[clamp(.6rem,2.6vw,.72rem)] font-bold leading-tight text-slate-900 sm:truncate sm:text-[clamp(.72rem,.95vw,.95rem)]">
                {title}
              </span>
              <span className="block text-[clamp(.52rem,2.2vw,.62rem)] leading-tight text-slate-500 sm:truncate sm:text-[clamp(.62rem,.8vw,.82rem)]">
                {text}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Cards() {
  return (
    <div className={`${SHOW_TALLER} mx-auto w-full max-w-[1560px] px-[clamp(1rem,4vw,2.5rem)] pt-[clamp(.6rem,2vh,1.4rem)]`}>
      <div className="grid gap-4 sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, pic, title, text, tone: t }, i) => (
          <div
            key={title}
            className={`lp-rise group relative overflow-hidden rounded-2xl border p-[clamp(.9rem,1.6vw,1.4rem)] transition duration-300 hover:-translate-y-1 hover:shadow-xl ${
              t === 'accent' ? 'border-accent-100 bg-accent-50/60' : 'border-brand-100 bg-brand-50/50'
            }`}
            style={rise(600 + i * 90)}
          >
            <Art
              name={pic}
              className="pointer-events-none absolute right-[clamp(.7rem,1.3vw,1.2rem)] top-[clamp(.6rem,1.2vw,1.1rem)] w-[clamp(44px,5vw,76px)] select-none transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-6"
            />
            <span className={`grid h-[clamp(30px,3.6vh,46px)] w-[clamp(30px,3.6vh,46px)] place-items-center rounded-xl ${tone(t)}`}>
              <Icon className="h-[52%] w-[52%]" />
            </span>
            <h3 className="mt-3 text-[clamp(.85rem,1.15vw,1.15rem)] font-extrabold tracking-tight text-slate-900">{title}</h3>
            <p className="mt-1.5 pr-8 text-[clamp(.7rem,.9vw,.9rem)] leading-relaxed text-slate-500">{text}</p>
            <span
              className={`absolute bottom-[clamp(.9rem,1.6vw,1.4rem)] right-[clamp(.9rem,1.6vw,1.4rem)] grid h-8 w-8 place-items-center rounded-full bg-white shadow-sm transition duration-300 group-hover:translate-x-1 ${
                t === 'accent' ? 'text-accent-500' : 'text-brand-600'
              }`}
            >
              <IconArrow className="h-4 w-4" />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =============================================================================================
 *  11. THE SCREEN
 * ============================================================================================= */

export default function Welcome() {
  const navigate = useNavigate();
  const { user, loading, homeFor } = useAuth();
  const goSignIn = () => navigate('/signin');
  const goSignUp = () => navigate('/signup');

  /* Signed in already? Skip the sales page and go to the dashboard. */
  useEffect(() => {
    if (!loading && user) navigate(homeFor(user), { replace: true });
  }, [loading, user, homeFor, navigate]);

  if (loading || user) return <FullPageLoader label="Opening Lesson Plan…" />;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-white font-sans">
      <style>{KEYFRAMES}</style>
      <Backdrop />

      <Navbar />

      <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-center pb-[clamp(.75rem,2.5vh,2rem)]">
        <section className="mx-auto grid w-full max-w-[1700px] items-center gap-x-[clamp(.5rem,1vw,1.25rem)] gap-y-[clamp(.75rem,2.6vh,2rem)] px-[clamp(1rem,3vw,2.25rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <HeroCopy goSignIn={goSignIn} goSignUp={goSignUp} />
          {HERO_ART ? <HeroArt /> : <DeviceScene />}
        </section>

        <Strip />
        <Cards />
      </main>
    </div>
  );
}