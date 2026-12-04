/* =============================================================================================
 *  src/api/apiConfig.js
 *  The ONE place the backend address lives. Nothing else in the app writes a URL.
 *
 *  It picks the right backend on its own, so the same code works on your machine and on
 *  Railway with nothing to change:
 *
 *    1. REACT_APP_API_URL, if you ever set it in a .env file (you do not have to)
 *    2. running on localhost  ->  http://localhost:5000
 *    3. anywhere else         ->  HOSTED_API_URL below
 *
 *  When your backend gets its Railway URL, put it in HOSTED_API_URL and change nothing else.
 *
 *  NOTE: Create React App only reads variables that start with REACT_APP_.
 * ============================================================================================= */

/** Your backend once it is hosted. Replace this when you deploy the backend. */
const HOSTED_API_URL = 'https://lessonplan-production-a838d5b5.up.railway.app';

/** Your backend when you run `npm start` inside the backend folder. */
const LOCAL_API_URL = 'http://localhost:5000';

const isLocalhost =
  typeof window !== 'undefined' &&
  /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(window.location.hostname);

/* Pick the backend, drop any trailing slash, and put https:// on the front if it was left
 * off. Without a scheme the browser reads the address as a folder on your own site, so every
 * request would quietly go to the wrong place — and only once you deploy, which is the worst
 * time to find out. */
const chosen = (process.env.REACT_APP_API_URL || (isLocalhost ? LOCAL_API_URL : HOSTED_API_URL))
  .trim()
  .replace(/\/+$/, '');

export const API_BASE_URL = /^https?:\/\//i.test(chosen) ? chosen : `https://${chosen}`;

/** Where this app is being served from. Used in the "cannot reach the server" message. */
export const APP_ORIGIN = typeof window !== 'undefined' ? window.location.origin : '';

/** The localStorage key the session token is kept under. */
export const TOKEN_KEY = 'lessonplan_token';

/* One line in the browser console on boot, so "which backend am I talking to?" is never a guess. */
if (typeof window !== 'undefined') {
  console.info(`[lesson-plan] frontend ${APP_ORIGIN} -> api ${API_BASE_URL}`);
}