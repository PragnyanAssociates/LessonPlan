/* =============================================================================================
 *  src/api/apiConfig.js
 *  The ONE place the backend address lives. Nothing else in the app writes a URL.
 *
 *  THE RULE: the app always talks to your HOSTED backend on Railway.
 *
 *  It does not matter where the frontend itself is running. `npm start` on your machine, the
 *  built app on Railway, a phone on your wifi — all of them call the same hosted backend. So
 *  you never have to start the backend locally just to open a screen, and there is no second
 *  address that can drift out of date.
 *
 *  WHY IT USED TO BREAK: the old version switched to http://localhost:5000 whenever the page
 *  was served from localhost. That is the wrong default. It means `npm start` is dead on
 *  arrival unless you also remember to run the backend, which is exactly the error you saw.
 *
 *  WANT TO USE A LOCAL BACKEND? That is now something you ask for, not something that happens
 *  to you. Create a file called  lesson/.env.local  containing one line:
 *
 *      REACT_APP_API_URL=http://localhost:5000
 *
 *  then stop and restart `npm start`. Delete the file to go back to the hosted backend.
 *  Use .env.local, NOT .env — Create React App's .gitignore already ignores .env.local, so it
 *  stays off GitHub on its own.
 *
 *  NOTE: Create React App only reads variables that start with REACT_APP_, and it reads them
 *  once at startup. Changing the file while the server is running does nothing.
 * ============================================================================================= */

/** Your backend on Railway. This is the address the app uses unless you override it. */
const HOSTED_API_URL = 'https://lessonplan-production-a838d5b5.up.railway.app';

/* The override, if you made the .env.local file described above. Empty the rest of the time. */
const override = (process.env.REACT_APP_API_URL || '').trim();

/* Pick the address, drop any trailing slash, and put https:// on the front if it was left off.
 * Without a scheme the browser reads the address as a folder on your own site, so every request
 * would quietly go to the wrong place. An override that already says http:// is left alone, so
 * http://localhost:5000 still works. */
const chosen = (override || HOSTED_API_URL).replace(/\/+$/, '');

export const API_BASE_URL = /^https?:\/\//i.test(chosen) ? chosen : `https://${chosen}`;

/** True when you are pointed at a local backend on purpose. Used only for console messages. */
export const USING_LOCAL_API = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|\/|$)/i
  .test(API_BASE_URL);

/** Where this app is being served from. Used in the "cannot reach the server" message. */
export const APP_ORIGIN = typeof window !== 'undefined' ? window.location.origin : '';

/** The localStorage key the session token is kept under. */
export const TOKEN_KEY = 'lessonplan_token';

/* One line in the browser console on boot, so "which backend am I talking to?" is never a guess. */
if (typeof window !== 'undefined') {
  console.info(
    `[lesson-plan] frontend ${APP_ORIGIN} -> api ${API_BASE_URL}` +
      (override ? '  (from REACT_APP_API_URL)' : '  (hosted)')
  );
}