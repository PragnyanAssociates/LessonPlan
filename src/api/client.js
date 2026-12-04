/* =============================================================================================
 *  src/api/client.js
 *  One axios instance for the whole app, plus one function that turns any failure into a
 *  sentence a person can read.
 *
 *  Screens call api.get / api.post and never think about the token or the base URL.
 * ============================================================================================= */

import axios from 'axios';
import { API_BASE_URL, APP_ORIGIN, TOKEN_KEY } from './apiConfig';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 25000,
  headers: { 'Content-Type': 'application/json' },
});

/* ----- The session token -------------------------------------------------------------------- */

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;   // private browsing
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

/* Attach the token to every request automatically. */
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/* 401 means the token is missing or stale, so drop it and go back to sign in.
 * 403 is left alone on purpose — that is "your role cannot do this", not "sign in again". */
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error?.response?.status === 401) {
      clearToken();
      const path = window.location.pathname;
      if (!['/', '/signin', '/signup'].includes(path)) window.location.replace('/signin');
    }
    return Promise.reject(error);
  }
);

/* ----- Errors the user can actually read ----------------------------------------------------- */

export function parseError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;

  /* The browser could not reach the backend at all. This is the message you will see most
   * often while setting things up, so it says exactly what to check. */
  if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
    return (
      `Cannot reach the server at ${API_BASE_URL}. ` +
      `Check the backend is running, and that CLIENT_URL on the backend is either unset or ` +
      `includes ${APP_ORIGIN}.`
    );
  }
  if (error.code === 'ECONNABORTED') return 'The server took too long to answer. Please try again.';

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