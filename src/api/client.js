/* =============================================================================================
 *  src/api/client.js
 *  ---------------------------------------------------------------------------------------------
 *  Every call to the backend goes through here. Built on the browser's own `fetch`, so there
 *  is NO package to install and nothing for webpack to get wrong.
 *
 *  It is used exactly like axios, on purpose:
 *
 *      const { data } = await api.get('/api/auth/me');
 *      const { data } = await api.post('/api/auth/login', { identifier, password });
 *
 *  Sections:
 *    1. The session token
 *    2. request() ..... adds the token, handles 401, turns a bad status into a thrown error
 *    3. api ........... get / post / patch / delete
 *    4. parseError .... turns any failure into a sentence a person can read
 * ============================================================================================= */

import { API_BASE_URL, APP_ORIGIN, TOKEN_KEY, USING_LOCAL_API } from './apiConfig';

/* =============================================================================================
 *  1. THE SESSION TOKEN
 * ============================================================================================= */

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null; // private browsing
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* the session just will not survive a refresh */
  }
}

export const clearToken = () => setToken(null);

/* =============================================================================================
 *  2. REQUEST
 * ============================================================================================= */

/** Turns { page: 2, q: 'abc' } into "?page=2&q=abc", skipping empty values. */
function queryString(params) {
  if (!params) return '';
  const usable = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  );
  if (!usable.length) return '';
  return `?${new URLSearchParams(usable.map(([k, v]) => [k, String(v)]))}`;
}

async function request(method, path, { body, params, signal } = {}) {
  const url = API_BASE_URL + path + queryString(params);
  const token = getToken();

  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (networkError) {
    /* fetch only rejects when the request never reached the server at all. */
    const err = new Error('Network Error');
    err.code = 'ERR_NETWORK';
    err.cause = networkError;
    throw err;
  }

  /* Read the body. A 204, or anything that is not JSON, simply gives us null. */
  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (res.ok) return { data, status: res.status };

  /* Shaped like an axios error so parseError below reads the same either way. */
  const err = new Error(data?.message || `Request failed with status ${res.status}`);
  err.response = { status: res.status, data };

  /* 401 means the token is missing or stale: drop it and go back to sign in.
   * 403 is left alone on purpose — that is "your role cannot do this", not "sign in again". */
  if (res.status === 401) {
    clearToken();
    const here = window.location.pathname;
    if (!['/', '/signin', '/signup'].includes(here)) window.location.replace('/signin');
  }

  throw err;
}

/* =============================================================================================
 *  3. API
 * ============================================================================================= */

export const api = {
  get: (path, options) => request('GET', path, options),
  post: (path, body, options) => request('POST', path, { ...options, body }),
  patch: (path, body, options) => request('PATCH', path, { ...options, body }),
  put: (path, body, options) => request('PUT', path, { ...options, body }),
  delete: (path, options) => request('DELETE', path, options),
};

/* =============================================================================================
 *  4. ERRORS THE USER CAN ACTUALLY READ
 * ============================================================================================= */

export function parseError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;

  /* The browser could not reach the backend at all. This is the message you will see most
   * while setting things up, so it says exactly what to check. */
  if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
    return (
      `Cannot reach the server at ${API_BASE_URL}. ` +
      (USING_LOCAL_API
        ? /* They pointed themselves at a local backend on purpose, via .env.local. */
          `You are pointed at a local backend, so run \`npm start\` in the backend folder — or ` +
          `delete lesson/.env.local and restart to use the hosted backend instead.`
        : /* The normal case: the hosted backend. Nothing to start, so do not say "start it". */
          `Check your internet connection and that the Railway backend service is awake.`) +
      ` CLIENT_URL on the backend must also be unset, or include ${APP_ORIGIN}.`
    );
  }

  const data = error.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  if (data?.message) return data.message;

  const status = error.response?.status;
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'That was not found.';
  if (status === 429) return 'Too many attempts. Please wait a moment and try again.';
  if (status >= 500) return 'The server had a problem. Please try again in a moment.';

  return error.message || fallback;
}

export default api;