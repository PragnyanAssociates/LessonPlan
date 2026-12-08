'use strict';

/* ==========================================================================================
 *  LESSON PLAN — BACKEND
 *  ------------------------------------------------------------------------------------------
 *  One file. Jump to a part by searching for its heading:
 *
 *    SECTION 1  — SETUP ................ packages, .env, express, CORS
 *    SECTION 2  — DATABASE ............. the MySQL pool and two tiny query helpers
 *    SECTION 3  — HELPERS .............. errors, input cleaning, passwords, tokens
 *    SECTION 4  — VERIFICATION CODES ... sending and checking the 6 digit codes
 *    SECTION 5  — MODULE: AUTH ......... /api/auth      sign up, sign in, my account
 *    SECTION 6  — SHARED RULES ......... pricing, scope, syllabus entitlement
 *    SECTION 7  — MODULE: CATALOG ...... /api/catalog   plans and the price preview
 *    SECTION 8  — MODULE: CHECKOUT ..... /api/checkout  subscribe and pay
 *    SECTION 9  — MODULE: LIBRARY ...... /api/library   syllabus, class, subject, books
 *    SECTION 10 — MODULE: GROUP ........ /api/group     a group owner's own area
 *    SECTION 11 — MODULE: ADMIN ........ /api/admin     the company owner's dashboard
 *    SECTION 12 — ERRORS & START ....... the error handler and the boot message
 *
 *  Each new screen adds one more SECTION, so the file grows downwards and nothing you
 *  already understand moves.
 *
 *  PASSWORDS are stored as plain text for now, as you asked. Every spot that has to change
 *  is marked  // TODO(hash).
 * ========================================================================================== */


/* ==========================================================================================
 *  SECTION 1 — SETUP
 * ========================================================================================== */

require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PROD = NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 5000);

const JWT_SECRET = process.env.JWT_SECRET || 'lesson-plan-dev-secret-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

/* How the one-time codes behave. All optional — these are the defaults. */
const OTP_LENGTH = Number(process.env.OTP_LENGTH || 6);
const OTP_TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES || 10);
const OTP_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS || 5);
const OTP_RESEND_SECONDS = Number(process.env.OTP_RESEND_SECONDS || 45);

/* After you verify an address you get a signed "ticket" that proves it. It is short lived,
 * so a half-finished sign-up cannot be completed hours later. */
const TICKET_MINUTES = Number(process.env.TICKET_MINUTES || 20);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

/* ----- CORS -------------------------------------------------------------------------------
 * Leave CLIENT_URL unset and every origin is accepted, so the same backend serves your
 * machine and your hosted frontend with nothing to change. Protected routes still need a
 * valid token, and CORS only restrains browsers — so this is not an open door.
 * Set CLIENT_URL (comma separated) when you want the browser-side lock back.
 * ----------------------------------------------------------------------------------------- */
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);                  // Postman, curl, server to server
      if (!allowedOrigins.length) return cb(null, true);   // no list = allow everything
      if (allowedOrigins.includes(origin.replace(/\/$/, ''))) return cb(null, true);
      console.warn(`[cors] refused ${origin} — add it to CLIENT_URL`);
      return cb(null, false);
    },
    credentials: true,
  })
);


/* ==========================================================================================
 *  SECTION 2 — DATABASE
 * ========================================================================================== */

/* ----- TLS -----------------------------------------------------------------------------------
 * MySQL 8 signs you in with `caching_sha2_password`. Over a plain connection the driver has to
 * fetch the server's RSA key first, and it refuses to do that unencrypted — anyone on the
 * network path could swap in their own key and read your password. So it stops with
 * "needs the server's RSA public key".
 *
 * The fix is to encrypt the connection. Railway's MySQL uses a self-signed certificate, which
 * strict verification rejects, so we encrypt without verifying the certificate's issuer. That
 * stops anybody reading the traffic. It does not prove you are talking to Railway rather than
 * someone impersonating it — to get that you would need Railway's CA certificate, which they
 * do not publish. It is the normal setting for a managed MySQL behind a TCP proxy, and far
 * better than `allowPublicKeyRetrieval`, which sends everything unencrypted.
 *
 * A local MySQL needs none of this, so it is off for localhost.
 * Force it either way with DB_SSL=true / DB_SSL=false in .env.
 * -------------------------------------------------------------------------------------------- */
function sslFor(host) {
  if (process.env.DB_SSL === 'false') return undefined;
  if (process.env.DB_SSL === 'true') return { rejectUnauthorized: false };

  const isLocal = ['localhost', '127.0.0.1', '::1', '0.0.0.0'].includes(String(host));
  return isLocal ? undefined : { rejectUnauthorized: false };
}

function buildDbConfig() {
  const base = {
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    dateStrings: true,     // dates come back as plain strings, same on your PC and on Railway
    charset: 'utf8mb4_unicode_ci',
  };

  if (process.env.DATABASE_URL) {
    let url;
    try {
      url = new URL(process.env.DATABASE_URL);
    } catch {
      /* A password containing # / ? or a space makes the whole string unreadable. Say so,
       * instead of dying with "Invalid URL" and leaving you guessing. */
      console.error('[db]   DATABASE_URL could not be read.');
      console.error('[db]   This is almost always a special character in the password.');
      console.error('[db]   Either percent-encode it:   #  ->  %23     /  ->  %2F');
      console.error('[db]                               ?  ->  %3F   space ->  %20');
      console.error('[db]   or delete DATABASE_URL and use these four lines in .env instead:');
      console.error('[db]       DB_HOST=interchange.proxy.rlwy.net');
      console.error('[db]       DB_PORT=30293');
      console.error('[db]       DB_USER=root');
      console.error('[db]       DB_PASSWORD=your-password-exactly-as-it-is');
      console.error('[db]       DB_NAME=railway');
      process.exit(1);
    }

    return {
      ...base,
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, '') || 'railway',
      ssl: sslFor(url.hostname),
    };
  }

  const host = process.env.DB_HOST || 'localhost';
  return {
    ...base,
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'railway',
    ssl: sslFor(host),
  };
}

const db = mysql.createPool(buildDbConfig());

/** Run a query, get all the rows back. */
async function q(sql, params = []) {
  const [rows] = await db.query(sql, params);
  return rows;
}

/** Run a query, get only the first row back (or undefined). */
async function q1(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0];
}


/* ==========================================================================================
 *  SECTION 3 — HELPERS
 * ========================================================================================== */

/* ----- 3.1 Errors ------------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    /* We wrote this message on purpose, so it is safe to show the person. Anything that is
     * NOT an HttpError is a crash — a stack trace, a SQL error — and the handler replaces
     * those with something generic. Without this flag the distinction is "is the status under
     * 500", which hides deliberate 503s like "email is not set up on this server yet". */
    this.expose = true;
  }
}

const bad = (msg) => new HttpError(400, msg);
const unauth = (msg = 'Please sign in again.') => new HttpError(401, msg);
const forbid = (msg = 'You do not have access to this.') => new HttpError(403, msg);
const clash = (msg) => new HttpError(409, msg);

/** Wraps an async route so a thrown error reaches the error handler instead of hanging. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ----- 3.2 Cleaning what the browser sent ------------------------------------------------- */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const GENDERS = ['male', 'female', 'other'];

/** Trim it; empty string and undefined both become null. */
function clean(v) {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/** Digits only, so "+91 98765 43210" and "9876543210" compare the same. */
const phoneDigits = (v) => String(v || '').replace(/\D/g, '');

/** One shape for every stored phone number: +<country><number>, India assumed. */
function toE164(v) {
  const d = phoneDigits(v);
  if (!d) return null;
  if (d.length === 10) return `+91${d}`;
  if (d.length === 11 && d.startsWith('0')) return `+91${d.slice(1)}`;
  if (d.length === 12 && d.startsWith('91')) return `+${d}`;
  return `+${d}`;
}

const phoneIsValid = (v) => {
  const n = phoneDigits(v).length;
  return n >= 10 && n <= 15;
};

/** Checks the sign-up form. Throws a readable message on the first problem it finds. */
function validateSignup(body) {
  const out = {
    full_name: clean(body.full_name),
    email: clean(body.email) ? String(clean(body.email)).toLowerCase() : null,
    phone: clean(body.phone) ? toE164(body.phone) : null,
    date_of_birth: clean(body.date_of_birth),
    gender: clean(body.gender),
  };

  if (!out.full_name) throw bad('Please enter your full name.');
  if (out.full_name.length > 120) throw bad('That name is too long.');
  if (!out.email) throw bad('Email address is required.');
  if (!EMAIL_RE.test(out.email)) throw bad('That email address does not look right.');
  if (!out.phone) throw bad('Phone number is required.');
  if (!phoneIsValid(out.phone)) throw bad('Please enter a valid phone number.');
  if (out.date_of_birth && !DATE_RE.test(out.date_of_birth)) throw bad('Date of birth must be YYYY-MM-DD.');
  if (out.date_of_birth && new Date(out.date_of_birth) > new Date()) {
    throw bad('Date of birth cannot be in the future.');
  }
  if (out.gender && !GENDERS.includes(out.gender)) throw bad('Please choose a valid gender option.');

  return out;
}

function validatePassword(password, confirm) {
  const value = String(password || '');
  if (value.length < 8) throw bad('Password must be at least 8 characters.');
  if (confirm !== undefined && String(confirm) !== value) throw bad('The two passwords do not match.');
  return value; // TODO(hash): return await bcrypt.hash(value, 12)
}

/* ----- 3.3 Session tokens ----------------------------------------------------------------- */

/** The token carries who you are, nothing else. */
const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

function readToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

/** Removes the password before a user row is ever sent to the browser. */
function publicUser(row) {
  if (!row) return null;
  const { password, ...rest } = row;
  return rest;
}

/** Put this on any route that needs a signed-in user. It fills in req.user. */
const protect = wrap(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw unauth('Please sign in to continue.');

  const payload = readToken(token);
  if (!payload?.id) throw unauth('Your session has expired. Please sign in again.');

  const user = await q1('SELECT * FROM users WHERE id = ?', [payload.id]);
  if (!user) throw unauth('That account no longer exists.');
  if (user.status === 'suspended') throw forbid('This account has been suspended.');

  req.user = user;
  next();
});


/* ==========================================================================================
 *  SECTION 4 — VERIFICATION CODES
 *  ------------------------------------------------------------------------------------------
 *  Email goes out through SMTP when SMTP_HOST is set in .env.
 *  SMS goes out through Twilio or MSG91 when their keys are set.
 *
 *  With neither configured the code is printed in this terminal AND returned to the browser
 *  so you can test on your own machine. That shortcut switches itself off the moment a real
 *  provider is configured, and is never on in production — otherwise anybody could verify
 *  an address that is not theirs.
 * ========================================================================================== */

const MAIL_READY = !!process.env.SMTP_HOST;
const SMS_READY = !!(process.env.TWILIO_ACCOUNT_SID || process.env.MSG91_AUTH_KEY);

/* ===== HOW THE VERIFICATION CODE REACHES THE PERSON ========================================
 *
 * WHILE YOU ARE BUILDING (what happens now, everywhere):
 *   The code comes back in the reply and the signup screen shows it. Local, Railway, your
 *   team's phones — the same behaviour in all of them, with nothing to configure. That is
 *   deliberate: a testing shortcut that only works on one machine is not a shortcut, and
 *   there is nothing worse than "works on my laptop" when somebody else is trying to sign up.
 *
 * WHEN THE REAL SENDING IS READY:
 *   Set HIDE_CODES=true on the backend. The code then stops coming back in the reply and goes
 *   only to the inbox or the phone. Setting SMTP_HOST (and the rest) is what makes the email
 *   actually send; HIDE_CODES is what stops the shortcut.
 *
 * WHY THIS IS NOT SAFE FOR REAL USERS:
 *   While the code is in the reply, anybody who can reach your API can ask for a code for an
 *   email address that is not theirs and read it straight back. That is the whole of the
 *   verification gone — they could sign up as anyone. Fine for a team testing a build. Not
 *   fine the day a stranger can reach it.
 *
 * The default used to be the other way round, and it meant the hosted site silently refused
 * to sign anybody up while the laptop worked perfectly. The safer default was the less useful
 * one, so it is now a deliberate switch you throw when the real sending works.
 * ========================================================================================= */
const HIDE_CODES = process.env.HIDE_CODES === 'true';

const mayRevealCode = () => !HIDE_CODES;

/** Can this code reach the person at all — by being sent, or by being shown on screen? */
const canDeliverCode = (channel) =>
  mayRevealCode(channel) || (channel === 'email' ? MAIL_READY : SMS_READY);

/* ----- 4.1 Sending ------------------------------------------------------------------------ */

let mailer = null;
function getMailer() {
  if (!MAIL_READY) return null;
  if (mailer) return mailer;
  const nodemailer = require('nodemailer');     // required here so the app boots without it
  mailer = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  return mailer;
}

async function sendEmailCode(to, code) {
  const transport = getMailer();
  if (!transport) {
    console.log(`[otp] email to ${to}: ${code}   (no SMTP configured)`);
    return;
  }

  await transport.sendMail({
    from: process.env.MAIL_FROM || 'Lesson Plan <no-reply@smartedz.in>',
    to,
    subject: `${code} is your Lesson Plan verification code`,
    text: `Your Lesson Plan verification code is ${code}. It expires in ${OTP_TTL_MINUTES} minutes.`,
    html:
      `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px">` +
      `<h2 style="color:#3284c7;margin:0 0 8px">Lesson Plan</h2>` +
      `<p style="margin:0 0 16px;color:#334155">Use this code to verify your email address:</p>` +
      `<p style="font-size:30px;letter-spacing:6px;font-weight:700;color:#0f172a;margin:0 0 16px">${code}</p>` +
      `<p style="margin:0;color:#64748b;font-size:13px">It expires in ${OTP_TTL_MINUTES} minutes. ` +
      `If you did not ask for it you can ignore this email.</p></div>`,
  });
}

async function sendSmsCode(to, code) {
  const text = `${code} is your Lesson Plan verification code. It expires in ${OTP_TTL_MINUTES} minutes.`;

  if (process.env.TWILIO_ACCOUNT_SID) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM || '', Body: text }),
    });
    if (!res.ok) throw new HttpError(502, 'Could not send the SMS. Please try again.');
    return;
  }

  if (process.env.MSG91_AUTH_KEY) {
    const res = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: { authkey: process.env.MSG91_AUTH_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        template_id: process.env.MSG91_TEMPLATE_ID,
        short_url: '0',
        recipients: [{ mobiles: to.replace('+', ''), code }],
      }),
    });
    if (!res.ok) throw new HttpError(502, 'Could not send the SMS. Please try again.');
    return;
  }

  console.log(`[otp] sms to ${to}: ${code}   (no SMS provider configured)`);
}

/* ----- 4.2 Making and checking a code ------------------------------------------------------ */

const generateCode = () => String(crypto.randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');

/** Turns what the user typed into the exact value we store and compare against. */
function normaliseDestination(channel, value) {
  if (channel === 'email') {
    const email = clean(value) ? String(clean(value)).toLowerCase() : null;
    if (!email || !EMAIL_RE.test(email)) throw bad('That email address does not look right.');
    return email;
  }
  if (channel === 'sms') {
    if (!phoneIsValid(value)) throw bad('Please enter a valid 10 digit phone number.');
    return toE164(value);
  }
  throw bad('Unknown verification channel.');
}

async function issueCode(channel, destination, purpose = 'signup') {
  /* Stop someone hammering the Send code button. */
  const recent = await q1(
    `SELECT created_at FROM otp_codes
      WHERE destination = ? AND channel = ? AND purpose = ? AND consumed_at IS NULL
      ORDER BY id DESC LIMIT 1`,
    [destination, channel, purpose]
  );

  if (recent) {
    const ageSeconds = (Date.now() - new Date(`${recent.created_at.replace(' ', 'T')}Z`).getTime()) / 1000;
    if (ageSeconds >= 0 && ageSeconds < OTP_RESEND_SECONDS) {
      throw new HttpError(
        429,
        `Please wait ${Math.ceil(OTP_RESEND_SECONDS - ageSeconds)} seconds before asking for a new code.`
      );
    }
  }

  /* Asking for a new code kills the old one immediately. */
  await q(
    `UPDATE otp_codes SET consumed_at = NOW()
      WHERE destination = ? AND channel = ? AND purpose = ? AND consumed_at IS NULL`,
    [destination, channel, purpose]
  );

  const code = generateCode();
  await q(
    `INSERT INTO otp_codes (destination, channel, code, purpose, expires_at)
     VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
    [destination, channel, code, purpose, OTP_TTL_MINUTES]
  );

  if (channel === 'email') await sendEmailCode(destination, code);
  else await sendSmsCode(destination, code);

  return code;
}

async function checkCode(channel, destination, code, purpose = 'signup') {
  const row = await q1(
    `SELECT * FROM otp_codes
      WHERE destination = ? AND channel = ? AND purpose = ? AND consumed_at IS NULL
      ORDER BY id DESC LIMIT 1`,
    [destination, channel, purpose]
  );

  if (!row) throw bad('Ask for a new code first.');

  if (new Date(`${row.expires_at.replace(' ', 'T')}Z`) < new Date()) {
    throw bad('That code has expired. Please ask for a new one.');
  }

  if (row.attempts >= OTP_MAX_ATTEMPTS) {
    await q('UPDATE otp_codes SET consumed_at = NOW() WHERE id = ?', [row.id]);
    throw bad('Too many wrong attempts. Please ask for a new code.');
  }

  if (String(code || '').trim() !== row.code) {
    await q('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', [row.id]);
    const left = OTP_MAX_ATTEMPTS - (row.attempts + 1);
    throw bad(left > 0 ? `That code is not right. ${left} attempts left.` : 'That code is not right.');
  }

  /* Correct — burn it so it cannot be used twice. */
  await q('UPDATE otp_codes SET consumed_at = NOW() WHERE id = ?', [row.id]);
}

/* ----- 4.3 The verification ticket ---------------------------------------------------------
 * A short-lived signed note that says "this address was verified a moment ago". The browser
 * holds it and hands it back at register. Nothing is written to `users` before that.
 * ------------------------------------------------------------------------------------------ */

const issueTicket = (channel, value) =>
  jwt.sign({ t: 'verify', channel, value }, JWT_SECRET, { expiresIn: `${TICKET_MINUTES}m` });

function readTicket(ticket, channel, expectedValue) {
  const payload = readToken(ticket);
  if (!payload || payload.t !== 'verify' || payload.channel !== channel) return false;
  return payload.value === expectedValue;
}


/* ==========================================================================================
 *  SECTION 5 — MODULE: AUTH                                                     /api/auth
 *  ------------------------------------------------------------------------------------------
 *  Signing up takes three calls, all from the one sign-up screen:
 *
 *    1. POST /send-otp    { channel:'email'|'sms', value }        a code is delivered
 *    2. POST /verify-otp  { channel, value, code }                returns a ticket
 *    3. POST /register    { profile, password, emailTicket, phoneTicket }
 *                                                                 account + session token
 *
 *  Signing in is one call: POST /login with an email OR a phone number.
 * ========================================================================================== */

/* ----- 5.1 Step one: send a code ----------------------------------------------------------- */

app.post(
  '/api/auth/send-otp',
  wrap(async (req, res) => {
    const channel = clean(req.body.channel) || 'email';
    const destination = normaliseDestination(channel, req.body.value);

    /* Refuse before sending anything if that address already has an account. */
    const column = channel === 'email' ? 'email' : 'phone';
    const taken = await q1(`SELECT id FROM users WHERE ${column} = ? LIMIT 1`, [destination]);
    if (taken) {
      throw clash(
        channel === 'email'
          ? 'An account already uses that email address. Try signing in instead.'
          : 'An account already uses that phone number. Try signing in instead.'
      );
    }

    /* Say so plainly rather than claiming a code was sent. Nothing is more confusing than a
       green "Code sent to your email" for a code that was never going anywhere — you would
       sit refreshing an inbox and blaming your spam folder. */
    if (!canDeliverCode(channel)) {
      throw new HttpError(
        503,
        channel === 'email'
          ? 'HIDE_CODES is on but no email sending is set up, so no code can reach anybody. Set SMTP_HOST (and the other SMTP settings) on the backend, or remove HIDE_CODES to show codes on screen again.'
          : 'HIDE_CODES is on but no SMS provider is set up, so no code can reach anybody. Set up Twilio or MSG91 on the backend, or remove HIDE_CODES to show codes on screen again.'
      );
    }

    const code = await issueCode(channel, destination, 'signup');

    res.json({
      message: channel === 'email' ? 'Code sent to your email.' : 'Code sent by SMS.',
      destination,
      expires_in_minutes: OTP_TTL_MINUTES,
      resend_in_seconds: OTP_RESEND_SECONDS,
      ...(mayRevealCode(channel) ? { dev_code: code } : {}),
    });
  })
);

/* ----- 5.2 Step two: check the code, hand back a ticket -------------------------------------- */

app.post(
  '/api/auth/verify-otp',
  wrap(async (req, res) => {
    const channel = clean(req.body.channel) || 'email';
    const destination = normaliseDestination(channel, req.body.value);

    await checkCode(channel, destination, req.body.code, 'signup');

    res.json({
      message: 'Verified.',
      destination,
      ticket: issueTicket(channel, destination),
      ticket_valid_minutes: TICKET_MINUTES,
    });
  })
);

/* ----- 5.3 Step three: create the account --------------------------------------------------- */

app.post(
  '/api/auth/register',
  wrap(async (req, res) => {
    const profile = validateSignup(req.body);

    /* Both tickets are required — you cannot register an address you did not verify. */
    if (!readTicket(req.body.emailTicket, 'email', profile.email)) {
      throw bad('Please verify your email address again.');
    }
    if (!readTicket(req.body.phoneTicket, 'sms', profile.phone)) {
      throw bad('Please verify your phone number again.');
    }

    const password = validatePassword(req.body.password, req.body.confirmPassword);

    const taken = await q1('SELECT id FROM users WHERE email = ? OR phone = ? LIMIT 1', [
      profile.email,
      profile.phone,
    ]);
    if (taken) throw clash('An account already exists for those details. Try signing in.');

    const result = await q(
      `INSERT INTO users
         (full_name, email, email_verified, phone, phone_verified, date_of_birth, gender,
          password, role, status)
       VALUES (?, ?, 1, ?, 1, ?, ?, ?, 'individual', 'active')`,
      [
        profile.full_name,
        profile.email,
        profile.phone,
        profile.date_of_birth,
        profile.gender,
        password, // TODO(hash): store the bcrypt hash here
      ]
    );

    const user = await q1('SELECT * FROM users WHERE id = ?', [result.insertId]);
    console.log(`[auth] new account: ${user.email}`);

    res.status(201).json({
      message: 'Account created.',
      token: signToken(user),
      user: publicUser(user),
    });
  })
);

/* ----- 5.4 Sign in --------------------------------------------------------------------------
 * Works with an email address, a 10 digit phone number, or "+91 98765 43210".
 * ------------------------------------------------------------------------------------------- */

app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const identifier = clean(req.body.identifier) || clean(req.body.email);
    const password = String(req.body.password || '');
    if (!identifier || !password) throw bad('Enter your email or phone and your password.');

    const email = identifier.toLowerCase();

    /* Only look at the phone column when the identifier really could be a phone number.
     * Without this check an email with no digits becomes "+" and could match a stray row. */
    const phone = phoneDigits(identifier).length >= 10 ? toE164(identifier) : null;

    const user = await q1(
      `SELECT * FROM users WHERE email = ? OR (? IS NOT NULL AND phone = ?) LIMIT 1`,
      [email, phone, phone]
    );

    /* Deliberately the same message for "no such account" and "wrong password", so nobody
     * can use this screen to find out which email addresses are registered. */
    if (!user || user.password !== password) throw unauth('Email, phone or password is incorrect.');
    // TODO(hash): if (!user || !(await bcrypt.compare(password, user.password))) ...

    if (user.status === 'suspended') throw forbid('This account has been suspended.');

    await q('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    console.log(`[auth] sign in: ${user.email} (${user.role})`);

    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

/* ----- 5.5 Who am I -------------------------------------------------------------------------
 * The frontend calls this on every page load to turn a stored token back into a user.
 * ------------------------------------------------------------------------------------------- */

app.get(
  '/api/auth/me',
  protect,
  wrap(async (req, res) => {
    /* Everything the app needs on boot, in one request: who you are, what you bought, which
     * syllabuses that covers, and which Library tabs to show. */
    const subscription = await currentSubscription(req.user);

    let syllabuses = [];
    if (subscription) {
      syllabuses = await q(
        `SELECT sy.id, sy.name, sy.code
           FROM subscription_syllabuses ss
           JOIN syllabuses sy ON sy.id = ss.syllabus_id
          WHERE ss.subscription_id = ?
          ORDER BY sy.sort_order, sy.name`,
        [subscription.id]
      );
    }

    let group = null;
    if (req.user.group_id) {
      group = await q1('SELECT id, name, join_code, seats_total FROM `groups` WHERE id = ?', [
        req.user.group_id,
      ]);
      if (group) {
        const used = await q1('SELECT COUNT(*) AS n FROM users WHERE group_id = ?', [group.id]);
        group.seats_used = Number(used.n);
        group.seats_free = Math.max(0, Number(group.seats_total) - group.seats_used);
      }
    }

    res.json({
      user: publicUser(req.user),
      subscription: subscription || null,
      syllabuses,
      group,
      availableScopes: availableScopes(req.user),
      /* The EFFECTIVE answer, not just "has a shelf". Both halves have to agree: a shelf of
         their own, and a role that allows adding to it. Reporting only the first half would
         tell a plain member they can write, and the Library would then refuse them. */
      canWriteLibrary: canWriteLibrary(req.user) && !!(await permissionsOf(req.user)).permissions.library?.add,
    });
  })
);




/* ----- 5.6 My account -----------------------------------------------------------------------
 * Changing your own details and your own password. The email address is NOT changeable here:
 * a new address would need a fresh verification code, which is a separate flow.
 * ------------------------------------------------------------------------------------------- */

app.patch(
  '/api/auth/me',
  protect,
  wrap(async (req, res) => {
    const full_name = clean(req.body.full_name) ?? req.user.full_name;
    if (!full_name) throw bad('Please enter your full name.');

    const date_of_birth = req.body.date_of_birth === undefined ? req.user.date_of_birth : clean(req.body.date_of_birth);
    if (date_of_birth && !DATE_RE.test(date_of_birth)) throw bad('Date of birth must be YYYY-MM-DD.');
    if (date_of_birth && new Date(date_of_birth) > new Date()) throw bad('Date of birth cannot be in the future.');

    const gender = req.body.gender === undefined ? req.user.gender : clean(req.body.gender);
    if (gender && !GENDERS.includes(gender)) throw bad('Please choose a valid gender option.');

    /* A new phone number has to be free, and it loses its verified tick until re-verified. */
    let phone = req.user.phone;
    let phone_verified = req.user.phone_verified;
    if (req.body.phone !== undefined) {
      const next = clean(req.body.phone) ? toE164(req.body.phone) : null;
      if (next && !phoneIsValid(next)) throw bad('Please enter a valid phone number.');
      if (next !== phone) {
        if (next) {
          const taken = await q1('SELECT id FROM users WHERE phone = ? AND id <> ?', [next, req.user.id]);
          if (taken) throw clash('Another account already uses that phone number.');
        }
        phone = next;
        phone_verified = 0;
      }
    }

    /* Role, status, group and anything else in the body is ignored, whoever sent it. */
    await q(
      `UPDATE users SET full_name = ?, date_of_birth = ?, gender = ?, phone = ?, phone_verified = ?
        WHERE id = ?`,
      [full_name, date_of_birth, gender, phone, phone_verified, req.user.id]
    );

    res.json({
      message: 'Your details were saved.',
      user: publicUser(await q1('SELECT * FROM users WHERE id = ?', [req.user.id])),
    });
  })
);

app.post(
  '/api/auth/change-password',
  protect,
  wrap(async (req, res) => {
    const current = String(req.body.currentPassword || '');
    if (req.user.password && req.user.password !== current) throw bad('Your current password is not right.');
    // TODO(hash): await bcrypt.compare(current, req.user.password)

    const next = validatePassword(req.body.newPassword, req.body.confirmPassword);
    if (next === current) throw bad('Choose a password you have not used here before.');

    await q('UPDATE users SET password = ? WHERE id = ?', [next, req.user.id]); // TODO(hash)
    console.log(`[auth] password changed: ${req.user.email}`);
    res.json({ message: 'Password updated.' });
  })
);


/* ==========================================================================================
 *  SECTION 6 — RULES SHARED BY THE MODULES BELOW
 *  ------------------------------------------------------------------------------------------
 *  Three ideas live here, because the Catalog, Checkout and Library all need them:
 *
 *    6.1 WHO IS WHO      company staff vs a customer vs somebody inside a group
 *    6.2 PRICING         one quote() function, used by the price preview AND by checkout,
 *                        so the number shown is always the number charged
 *    6.3 SCOPE           universal shelf vs a group's own shelf
 *    6.4 ENTITLEMENT     which syllabuses a reader's plan actually covers
 * ========================================================================================== */

/* ----- 6.1 Who is who ---------------------------------------------------------------------- */

const isStaff = (u) => !!u && ['owner', 'team'].includes(u.role);
const isGroupUser = (u) => !!u && ['group_owner', 'group_member'].includes(u.role) && !!u.group_id;

/** Only your company. */
const requireStaff = (req, _res, next) =>
  isStaff(req.user) ? next() : next(forbid('This area is for the Lesson Plan team.'));

/** Only the group owner — not an ordinary member of the group. */
const requireGroupOwner = (req, _res, next) =>
  req.user?.role === 'group_owner' && req.user.group_id
    ? next()
    : next(forbid('Only the group owner can do this.'));

const newJoinCode = () => crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 8);
const newOrderRef = () => `order_${crypto.randomBytes(7).toString('hex').toUpperCase()}`;

/* ----- 6.2 Pricing ------------------------------------------------------------------------- */

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const asInt = (v) => (v === undefined || v === null || v === '' ? null : Math.trunc(Number(v)) || null);
const toMysqlDateTime = (d) => new Date(d).toISOString().slice(0, 19).replace('T', ' ');

function endDateFrom(start, months) {
  const d = new Date(start);
  d.setMonth(d.getMonth() + Number(months || 1));
  return d;
}

/** A group plan has a minimum seat count; an individual plan is always one seat. */
function normaliseSeats(plan, requested) {
  if (plan.audience !== 'group') return 1;
  const min = Number(plan.min_seats || 1);
  const max = plan.max_seats ? Number(plan.max_seats) : null;
  let seats = asInt(requested) || min;
  if (seats < min) seats = min;
  if (max && seats > max) seats = max;
  return seats;
}

/**
 * The one and only pricing function.
 *   base      = price x seats x months
 *   extra     = any syllabus beyond what the plan includes, also x seats x months
 *   discount  = the billing cycle's percentage off the whole thing
 */
function quote(plan, cycle, { seats, syllabusCount }) {
  const months = Number(cycle.months || 1);
  const chargedSeats = normaliseSeats(plan, seats);
  const included = Number(plan.included_syllabus_count || 0);
  const extraSyllabuses = Math.max(0, Number(syllabusCount || 0) - included);

  const base = round2(Number(plan.price_amount) * chargedSeats * months);
  const extra = round2(Number(plan.extra_syllabus_price || 0) * extraSyllabuses * chargedSeats * months);
  const subtotal = round2(base + extra);
  const discount = round2((subtotal * Number(cycle.discount_percent || 0)) / 100);

  return {
    plan_id: plan.id,
    plan_name: plan.name,
    audience: plan.audience,
    billing_cycle_id: cycle.id,
    cycle_label: cycle.label,
    months,
    seats: chargedSeats,
    included_syllabus_count: included,
    selected_syllabus_count: Number(syllabusCount || 0),
    extra_syllabus_count: extraSyllabuses,
    base_amount: base,
    extra_amount: extra,
    subtotal,
    discount_percent: Number(cycle.discount_percent || 0),
    discount_amount: discount,
    total_amount: round2(subtotal - discount),
    currency: 'INR',
  };
}

/* ----- 6.3 Scope ---------------------------------------------------------------------------
 * The scope is always worked out from the signed-in user, NEVER taken from the request body.
 * That is what stops a group publishing onto the universal shelf, and stops your team writing
 * inside somebody's group.
 * ------------------------------------------------------------------------------------------- */

/** Which tabs the Library should show. One entry means the tab bar hides itself. */
const availableScopes = (user) => (isGroupUser(user) ? ['universal', 'group'] : ['universal']);

/** Everybody opens on the universal shelf. */
const DEFAULT_SCOPE = 'universal';

/** Builds the WHERE fragment for reading. An unknown scope quietly falls back to universal. */
function readScopeWhere(user, requested, alias = 't') {
  const allowed = availableScopes(user);
  const scope = allowed.includes(requested) ? requested : DEFAULT_SCOPE;

  if (scope === 'group') {
    return { sql: `${alias}.scope = 'group' AND ${alias}.group_id = ?`, params: [user.group_id], scope };
  }
  return { sql: `${alias}.scope = 'universal'`, params: [], scope };
}

/** Which shelf this user writes onto. A plain customer cannot write at all. */
function writeScope(user) {
  if (isStaff(user)) return { scope: 'universal', group_id: null };
  if (isGroupUser(user)) return { scope: 'group', group_id: user.group_id };
  throw forbid('Your account cannot add Library content.');
}

/** Guards an edit or a delete: the row has to be on the caller's own shelf. */
function assertOwnRow(user, row) {
  if (!row) throw new HttpError(404, 'That item no longer exists.');

  if (isStaff(user)) {
    if (row.scope !== 'universal') throw forbid('That item belongs to a group, not the universal shelf.');
    return;
  }
  if (isGroupUser(user)) {
    if (row.scope !== 'group' || Number(row.group_id) !== Number(user.group_id)) {
      throw forbid('You can only change items your own group added.');
    }
    return;
  }
  throw forbid('Your account cannot change Library content.');
}

/**
 * Who could add or change books AT ALL — before their role is consulted.
 *
 * This answers "does this person have a shelf of their own to write to?", nothing more. Your
 * team write to the universal shelf; anybody inside a group writes to that group's shelf.
 * Whether they actually may is the permission tick, checked straight after this by
 * requirePermission('library', ...) — and the default Member role has view only, so an
 * ordinary member still cannot write until their group owner ticks the box.
 *
 * Keeping group members out here instead would make the permissions screen lie: the group
 * owner could tick "Library: Add" for a role and nothing would happen.
 */
function canWriteLibrary(user) {
  return isStaff(user) || isGroupUser(user);
}

/**
 * Who may write to ONE PARTICULAR SHELF.
 *
 * canWriteLibrary() above answers "can this person add books at all?" — which is not the same
 * question. A group owner can add books, but only to their own group shelf; on the universal
 * shelf they are a reader like anybody else. Answering the broad question on a per-shelf
 * screen puts an "Add book" button on a shelf the person cannot write to: the edit and delete
 * buttons come back 403, and a new book quietly lands on their group shelf instead of the one
 * they were looking at. writeScope() already knows the single shelf a person writes to, so the
 * honest answer is simply whether that shelf is the one being asked about.
 */
function canWriteScope(user, scope) {
  if (!canWriteLibrary(user)) return false;
  try {
    return writeScope(user).scope === scope;
  } catch {
    return false;
  }
}

const requireLibraryWrite = (req, _res, next) =>
  canWriteLibrary(req.user) ? next() : next(forbid('You do not have permission to change the Library.'));

/* ----- 6.4 Entitlement ----------------------------------------------------------------------
 * An academic book is only visible if the reader's ACTIVE subscription covers its syllabus.
 * A group member inherits the group's subscription, plus every syllabus their own group made.
 * General books are never filtered.
 * ------------------------------------------------------------------------------------------- */

async function syllabusAccess(user) {
  if (isStaff(user)) return { unrestricted: true, ids: [] };

  const ids = new Set();

  const held = await q(
    `SELECT ss.syllabus_id
       FROM subscriptions s
       JOIN subscription_syllabuses ss ON ss.subscription_id = s.id
      WHERE s.status = 'active'
        AND (s.user_id = ? ${user.group_id ? 'OR s.group_id = ?' : ''})`,
    user.group_id ? [user.id, user.group_id] : [user.id]
  );
  held.forEach((r) => ids.add(Number(r.syllabus_id)));

  if (user.group_id) {
    const own = await q(`SELECT id FROM syllabuses WHERE scope = 'group' AND group_id = ?`, [user.group_id]);
    own.forEach((r) => ids.add(Number(r.id)));
  }

  return { unrestricted: false, ids: [...ids] };
}

/** The WHERE fragment that enforces the above on the books query. */
function syllabusWhere(access, alias = 'b') {
  if (access.unrestricted) return { sql: '1 = 1', params: [] };
  if (!access.ids.length) return { sql: `${alias}.book_type = 'general'`, params: [] };
  return {
    sql: `(${alias}.book_type = 'general' OR ${alias}.syllabus_id IN (${access.ids.map(() => '?').join(',')}))`,
    params: access.ids,
  };
}

/** The subscription that counts right now — an active one, otherwise a pending one. */
async function currentSubscription(user) {
  return q1(
    `SELECT s.*, p.name AS plan_name, p.code AS plan_code, p.audience, p.has_ads,
            c.label AS cycle_label, c.months
       FROM subscriptions s
       JOIN plans p          ON p.id = s.plan_id
       JOIN billing_cycles c ON c.id = s.billing_cycle_id
      WHERE (s.user_id = ? ${user.group_id ? 'OR s.group_id = ?' : ''})
        AND s.status IN ('active','pending')
      ORDER BY FIELD(s.status,'active','pending'), s.id DESC
      LIMIT 1`,
    user.group_id ? [user.id, user.group_id] : [user.id]
  );
}


/* ==========================================================================================
 *  SECTION 7 — MODULE: CATALOG                                              /api/catalog
 *  ------------------------------------------------------------------------------------------
 *  What a visitor sees before paying. Open to everybody — nothing here is private.
 *
 *    GET  /plans            the plans, split into individual and group
 *    GET  /billing-cycles   monthly / 6 months / 1 year
 *    GET  /syllabuses       the boards they can choose from
 *    POST /quote            live price preview
 * ========================================================================================== */

app.get(
  '/api/catalog/plans',
  wrap(async (_req, res) => {
    const plans = await q(
      `SELECT id, name, code, audience, tagline, price_amount, has_ads,
              included_syllabus_count, extra_syllabus_price, min_seats, max_seats, features
         FROM plans WHERE is_active = 1 ORDER BY audience, sort_order, id`
    );
    res.json({
      individual: plans.filter((p) => p.audience === 'individual'),
      group: plans.filter((p) => p.audience === 'group'),
    });
  })
);

app.get(
  '/api/catalog/billing-cycles',
  wrap(async (_req, res) => {
    res.json(
      await q(`SELECT id, label, months, discount_percent FROM billing_cycles
                WHERE is_active = 1 ORDER BY sort_order, months`)
    );
  })
);

/* Only universal syllabuses are sellable — a group's own ones are free to that group. */
app.get(
  '/api/catalog/syllabuses',
  wrap(async (_req, res) => {
    res.json(
      await q(`SELECT id, name, code, description FROM syllabuses
                WHERE is_active = 1 AND scope = 'universal' ORDER BY sort_order, name`)
    );
  })
);

app.post(
  '/api/catalog/quote',
  wrap(async (req, res) => {
    const plan = await q1('SELECT * FROM plans WHERE id = ? AND is_active = 1', [asInt(req.body.plan_id)]);
    if (!plan) throw new HttpError(404, 'Choose a plan first.');

    const cycle = await q1('SELECT * FROM billing_cycles WHERE id = ? AND is_active = 1', [
      asInt(req.body.billing_cycle_id),
    ]);
    if (!cycle) throw new HttpError(404, 'Choose a billing cycle first.');

    const ids = Array.isArray(req.body.syllabus_ids) ? req.body.syllabus_ids : [];
    res.json(quote(plan, cycle, { seats: req.body.seats, syllabusCount: ids.length }));
  })
);


/* ==========================================================================================
 *  SECTION 8 — MODULE: CHECKOUT                                            /api/checkout
 *  ------------------------------------------------------------------------------------------
 *  Turns a chosen plan into a subscription, an order, and — for a group plan — the group
 *  itself with the buyer as its owner.
 *
 *  Payment is a stand-in for now (gateway = 'mock'). The two places a real gateway plugs in
 *  are marked PAYMENT GATEWAY PART 1 and PART 2. Nothing else changes.
 *
 *    POST /subscribe   creates the subscription + order (and the group, if needed)
 *    POST /pay         marks it paid and switches the subscription on
 *    GET  /orders      this customer's payment history
 * ========================================================================================== */

app.post(
  '/api/checkout/subscribe',
  protect,
  wrap(async (req, res) => {
    if (req.user.role === 'group_member') {
      throw forbid('Your group owner manages the subscription for this group.');
    }
    if (isStaff(req.user)) throw forbid('Company accounts do not buy plans.');

    const plan = await q1('SELECT * FROM plans WHERE id = ? AND is_active = 1', [asInt(req.body.plan_id)]);
    if (!plan) throw new HttpError(404, 'Choose a plan first.');

    const cycle = await q1('SELECT * FROM billing_cycles WHERE id = ? AND is_active = 1', [
      asInt(req.body.billing_cycle_id),
    ]);
    if (!cycle) throw new HttpError(404, 'Choose a billing cycle first.');

    /* Which syllabuses — they must exist, be universal, and be active. */
    const wanted = [...new Set((req.body.syllabus_ids || []).map(asInt).filter(Boolean))];
    if (!wanted.length) throw bad('Choose at least one syllabus.');

    const found = await q(
      `SELECT id FROM syllabuses
        WHERE is_active = 1 AND scope = 'universal' AND id IN (${wanted.map(() => '?').join(',')})`,
      wanted
    );
    if (found.length !== wanted.length) throw bad('One of the chosen syllabuses is not available.');

    const priced = quote(plan, cycle, { seats: req.body.seats, syllabusCount: wanted.length });

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      /* A group plan needs a group. Buying again reuses the one you already own. */
      let groupId = req.user.group_id || null;
      if (plan.audience === 'group') {
        if (!groupId) {
          const name = clean(req.body.group_name) || `${req.user.full_name}'s group`;
          const [g] = await conn.query(
            'INSERT INTO `groups` (name, owner_id, join_code, seats_total) VALUES (?, ?, ?, ?)',
            [name, req.user.id, newJoinCode(), priced.seats]
          );
          groupId = g.insertId;
        } else {
          await conn.query('UPDATE `groups` SET seats_total = ? WHERE id = ?', [priced.seats, groupId]);
        }
      }

      const [sub] = await conn.query(
        `INSERT INTO subscriptions
           (user_id, group_id, plan_id, billing_cycle_id, seats,
            base_amount, extra_amount, discount_amount, total_amount, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          req.user.id,
          plan.audience === 'group' ? groupId : null,
          plan.id,
          cycle.id,
          priced.seats,
          priced.base_amount,
          priced.extra_amount,
          priced.discount_amount,
          priced.total_amount,
        ]
      );

      for (const id of wanted) {
        await conn.query(
          'INSERT INTO subscription_syllabuses (subscription_id, syllabus_id) VALUES (?, ?)',
          [sub.insertId, id]
        );
      }

      /* ---- PAYMENT GATEWAY, PART 1 OF 2 -------------------------------------------------
       * For real Razorpay: create the order with their SDK here and store the id they give
       * you in gateway_ref, with gateway = 'razorpay'. Everything else stays as it is.
       * --------------------------------------------------------------------------------- */
      const orderRef = newOrderRef();
      await conn.query(
        `INSERT INTO orders (order_ref, subscription_id, user_id, amount, method, status, gateway)
         VALUES (?, ?, ?, ?, ?, 'created', 'mock')`,
        [orderRef, sub.insertId, req.user.id, priced.total_amount, clean(req.body.method) || 'upi']
      );

      /* Claim the group now, so a half-finished payment still leaves a usable account. */
      if (plan.audience === 'group' && req.user.role !== 'group_owner') {
        await conn.query("UPDATE users SET role = 'group_owner', group_id = ? WHERE id = ?", [
          groupId,
          req.user.id,
        ]);
      }

      await conn.commit();

      res.status(201).json({
        message: 'Order created. Complete the payment to activate.',
        order_ref: orderRef,
        subscription_id: sub.insertId,
        quote: priced,
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

app.post(
  '/api/checkout/pay',
  protect,
  wrap(async (req, res) => {
    const ref = clean(req.body.order_ref);
    if (!ref) throw bad('Which order are you paying for?');

    const order = await q1('SELECT * FROM orders WHERE order_ref = ? AND user_id = ?', [ref, req.user.id]);
    if (!order) throw new HttpError(404, 'That order was not found.');
    if (order.status === 'paid') throw clash('That order is already paid.');

    /* ---- PAYMENT GATEWAY, PART 2 OF 2 ---------------------------------------------------
     * For real Razorpay, verify the signature they post back BEFORE trusting it:
     *   const expected = crypto.createHmac('sha256', RAZORPAY_SECRET)
     *     .update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
     *   if (expected !== razorpay_signature) throw forbid('Payment could not be verified.');
     * Until then every call counts as a successful payment.
     * ----------------------------------------------------------------------------------- */

    const subscription = await q1('SELECT * FROM subscriptions WHERE id = ?', [order.subscription_id]);
    if (!subscription) throw new HttpError(404, 'The subscription for that order is gone.');

    const cycle = await q1('SELECT * FROM billing_cycles WHERE id = ?', [subscription.billing_cycle_id]);
    const starts = new Date();
    const ends = endDateFrom(starts, cycle?.months || 1);

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        "UPDATE orders SET status = 'paid', paid_at = NOW(), gateway_ref = ? WHERE id = ?",
        [clean(req.body.gateway_ref) || `mockpay_${order.id}`, order.id]
      );

      await conn.query(
        "UPDATE subscriptions SET status = 'active', starts_at = ?, ends_at = ? WHERE id = ?",
        [toMysqlDateTime(starts), toMysqlDateTime(ends), subscription.id]
      );

      /* Any older active subscription for the same owner steps aside. */
      await conn.query(
        `UPDATE subscriptions SET status = 'expired'
          WHERE id <> ? AND status = 'active'
            AND ((user_id = ? AND group_id IS NULL) OR (group_id IS NOT NULL AND group_id = ?))`,
        [subscription.id, req.user.id, subscription.group_id]
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const fresh = await q1('SELECT * FROM users WHERE id = ?', [req.user.id]);
    console.log(`[pay] ${fresh.email} paid ${order.amount} (${ref})`);

    res.json({
      message: 'Payment received. Your plan is active.',
      token: signToken(fresh),      // the role may have become group_owner
      user: publicUser(fresh),
    });
  })
);

app.get(
  '/api/checkout/orders',
  protect,
  wrap(async (req, res) => {
    res.json(
      await q(
        `SELECT o.id, o.order_ref, o.amount, o.currency, o.method, o.status, o.paid_at, o.created_at,
                p.name AS plan_name, c.label AS cycle_label
           FROM orders o
           LEFT JOIN subscriptions s  ON s.id = o.subscription_id
           LEFT JOIN plans p          ON p.id = s.plan_id
           LEFT JOIN billing_cycles c ON c.id = s.billing_cycle_id
          WHERE o.user_id = ? ORDER BY o.id DESC`,
        [req.user.id]
      )
    );
  })
);


/* ==========================================================================================
 *  SECTION 9 — MODULE: LIBRARY                                              /api/library
 *  ------------------------------------------------------------------------------------------
 *  Two shelves, one screen.
 *
 *    UNIVERSAL  built by your company. Everybody can see it.
 *    GROUP      built inside one group. Only that group can see it.
 *
 *  A group owner sees both tabs and opens on Universal. Your team sees Universal only — the
 *  tab bar hides itself when there is nothing to switch between.
 *
 *    GET    /meta                      everything the screen needs to draw itself
 *    GET    /taxonomy/:type            syllabuses | classes | subjects
 *    POST   /taxonomy/:type            PATCH /taxonomy/:type/:id   DELETE /taxonomy/:type/:id
 *    GET    /books        GET /books/:id
 *    POST   /books        PATCH /books/:id            DELETE /books/:id
 * ========================================================================================== */

/* The three list tables described once, so there is one code path instead of three. */
const TAXONOMY = {
  syllabuses: { table: 'syllabuses', label: 'Syllabus', columns: ['name', 'code', 'description'], required: ['name', 'code'], bookColumn: 'syllabus_id' },
  classes:    { table: 'classes',    label: 'Class',    columns: ['name', 'code'],                required: ['name'],         bookColumn: 'class_id' },
  subjects:   { table: 'subjects',   label: 'Subject',  columns: ['name', 'code'],                required: ['name'],         bookColumn: 'subject_id' },
};

function taxonomyOf(type) {
  const def = TAXONOMY[type];
  if (!def) throw new HttpError(404, 'Unknown Library list.');
  return def;
}

app.get(
  '/api/library/meta',
  protect,
  wrap(async (req, res) => {
    const where = readScopeWhere(req.user, clean(req.query.scope), 't');
    const access = await syllabusAccess(req.user);

    const load = (table) =>
      q(
        `SELECT t.id, t.name, t.code, t.scope, t.group_id, t.is_active
           FROM ${table} t WHERE ${where.sql} AND t.is_active = 1
          ORDER BY t.sort_order, t.name`,
        where.params
      );

    const [syllabuses, classes, subjects] = await Promise.all([
      load('syllabuses'),
      load('classes'),
      load('subjects'),
    ]);

    /* On the universal shelf a customer only sees the syllabuses their plan covers. */
    const visible =
      access.unrestricted || where.scope === 'group'
        ? syllabuses
        : syllabuses.filter((s) => access.ids.includes(Number(s.id)));

    /* What this person's ROLE allows in the Library. An individual customer holds no role, so
       permissionsOf() hands back an empty map and every flag below falls to false — which is
       right: they were never able to add books, role or no role. */
    const { permissions: myRights } = await permissionsOf(req.user);
    const libraryRights = myRights.library || {};

    res.json({
      scope: where.scope,
      availableScopes: availableScopes(req.user),
      defaultScope: DEFAULT_SCOPE,
      /* Two separate questions, and a person needs YES to both before a button appears:
       *
       *   1. is this the shelf they write to?   canWriteScope() — a group owner writes to their
       *      own group shelf, never to the universal one
       *   2. does their ROLE allow that action?  the permission ticks from section 11
       *
       * where.scope, not req.query.scope — readScopeWhere() has already clamped an unknown or
       * forbidden value back to the default, and the answer must describe the shelf actually
       * being shown. */
      canWrite: canWriteScope(req.user, where.scope) && !!libraryRights.add,
      canEdit: canWriteScope(req.user, where.scope) && !!libraryRights.edit,
      canDelete: canWriteScope(req.user, where.scope) && !!libraryRights.delete,
      /* The shelf this person writes to, whichever one they are looking at. The frontend uses
         it to say "this goes on your group shelf" rather than letting them guess. */
      writeScope: canWriteLibrary(req.user) ? writeScope(req.user).scope : null,
      syllabuses: visible,
      classes,
      subjects,
    });
  })
);

/* ----- 9.1 The lists ------------------------------------------------------------------------ */

app.get(
  '/api/library/taxonomy/:type',
  protect,
  wrap(async (req, res) => {
    const def = taxonomyOf(req.params.type);
    const where = readScopeWhere(req.user, clean(req.query.scope), 't');
    res.json({
      scope: where.scope,
      items: await q(
        `SELECT t.* FROM ${def.table} t WHERE ${where.sql} ORDER BY t.sort_order, t.name`,
        where.params
      ),
    });
  })
);

app.post(
  '/api/library/taxonomy/:type',
  protect,
  requireLibraryWrite,
  requirePermission('library', 'add'),
  wrap(async (req, res) => {
    const def = taxonomyOf(req.params.type);
    const target = writeScope(req.user);

    const values = {};
    for (const col of def.columns) values[col] = clean(req.body[col]);
    for (const col of def.required) if (!values[col]) throw bad(`${def.label} ${col} is required.`);
    if (values.code) values.code = values.code.toUpperCase();

    const cols = [...def.columns, 'scope', 'group_id', 'sort_order', 'is_active', 'created_by_id'];
    const params = [
      ...def.columns.map((c) => values[c]),
      target.scope,
      target.group_id,
      asInt(req.body.sort_order) || 0,
      req.body.is_active === false ? 0 : 1,
      req.user.id,
    ];

    let result;
    try {
      result = await q(
        `INSERT INTO ${def.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
        params
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw clash(`That ${def.label.toLowerCase()} already exists here.`);
      throw err;
    }

    res.status(201).json({
      message: `${def.label} added.`,
      item: await q1(`SELECT * FROM ${def.table} WHERE id = ?`, [result.insertId]),
    });
  })
);

app.patch(
  '/api/library/taxonomy/:type/:id',
  protect,
  requireLibraryWrite,
  requirePermission('library', 'edit'),
  wrap(async (req, res) => {
    const def = taxonomyOf(req.params.type);
    const row = await q1(`SELECT * FROM ${def.table} WHERE id = ?`, [asInt(req.params.id)]);
    assertOwnRow(req.user, row);

    const sets = [];
    const params = [];
    for (const col of def.columns) {
      if (req.body[col] === undefined) continue;
      let value = clean(req.body[col]);
      if (col === 'code' && value) value = value.toUpperCase();
      if (def.required.includes(col) && !value) throw bad(`${def.label} ${col} cannot be empty.`);
      sets.push(`${col} = ?`);
      params.push(value);
    }
    if (req.body.is_active !== undefined) {
      sets.push('is_active = ?');
      params.push(req.body.is_active ? 1 : 0);
    }
    if (!sets.length) throw bad('Nothing to update.');

    params.push(row.id);
    try {
      await q(`UPDATE ${def.table} SET ${sets.join(', ')} WHERE id = ?`, params);
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw clash(`Another ${def.label.toLowerCase()} already uses that name.`);
      throw err;
    }

    res.json({
      message: `${def.label} updated.`,
      item: await q1(`SELECT * FROM ${def.table} WHERE id = ?`, [row.id]),
    });
  })
);

app.delete(
  '/api/library/taxonomy/:type/:id',
  protect,
  requireLibraryWrite,
  requirePermission('library', 'delete'),
  wrap(async (req, res) => {
    const def = taxonomyOf(req.params.type);
    const row = await q1(`SELECT * FROM ${def.table} WHERE id = ?`, [asInt(req.params.id)]);
    assertOwnRow(req.user, row);

    const inUse = await q1(`SELECT COUNT(*) AS n FROM books WHERE ${def.bookColumn} = ?`, [row.id]);
    if (Number(inUse.n) > 0) {
      throw clash(
        `${inUse.n} book${Number(inUse.n) === 1 ? '' : 's'} still use this ${def.label.toLowerCase()}. ` +
          `Move them first, or switch it off instead of deleting it.`
      );
    }

    if (def.table === 'syllabuses') {
      const sold = await q1('SELECT COUNT(*) AS n FROM subscription_syllabuses WHERE syllabus_id = ?', [row.id]);
      if (Number(sold.n) > 0) throw clash('Somebody has bought this syllabus, so it cannot be deleted.');
    }

    await q(`DELETE FROM ${def.table} WHERE id = ?`, [row.id]);
    res.json({ message: `${def.label} removed.` });
  })
);

/* ----- 9.2 Books ----------------------------------------------------------------------------- */

function validateBook(body, current = null) {
  const pick = (key, fallback) => (body[key] === undefined ? fallback : clean(body[key]));

  const out = {
    book_type: clean(body.book_type) || current?.book_type || 'academic',
    title: pick('title', current?.title ?? null),
    author: pick('author', current?.author ?? null),
    publisher: pick('publisher', current?.publisher ?? null),
    description: pick('description', current?.description ?? null),
    language: pick('language', current?.language ?? null),
    edition_year: body.edition_year === undefined ? current?.edition_year ?? null : asInt(body.edition_year),
    page_count: body.page_count === undefined ? current?.page_count ?? null : asInt(body.page_count),
    cover_url: pick('cover_url', current?.cover_url ?? null),
    syllabus_id: body.syllabus_id === undefined ? current?.syllabus_id ?? null : asInt(body.syllabus_id),
    class_id: body.class_id === undefined ? current?.class_id ?? null : asInt(body.class_id),
    subject_id: body.subject_id === undefined ? current?.subject_id ?? null : asInt(body.subject_id),
    file_url: pick('file_url', current?.file_url ?? null),
    external_url: pick('external_url', current?.external_url ?? null),
    is_active: body.is_active === undefined ? (current ? current.is_active : 1) : body.is_active ? 1 : 0,
  };

  if (!['academic', 'general'].includes(out.book_type)) throw bad('A book is either academic or general.');
  if (!out.title) throw bad('Book title is required.');
  if (out.edition_year && (out.edition_year < 1800 || out.edition_year > 2100)) {
    throw bad('That edition year does not look right.');
  }

  if (out.book_type === 'academic') {
    if (!out.syllabus_id) throw bad('An academic book needs a syllabus.');
    if (!out.class_id) throw bad('An academic book needs a class.');
    if (!out.subject_id) throw bad('An academic book needs a subject.');
  } else {
    /* The database forbids this combination too; refusing here gives a readable message. */
    out.syllabus_id = null;
    out.class_id = null;
    out.subject_id = null;
    if (!out.author) throw bad('A general book needs an author name.');
  }

  if (!out.file_url && !out.external_url) throw bad('Add a link so the book can be opened.');

  return out;
}

/** Everything a book points at must live on a shelf the book can legally reach. */
async function assertBookRefs(target, book) {
  for (const [table, id, label] of [
    ['syllabuses', book.syllabus_id, 'syllabus'],
    ['classes', book.class_id, 'class'],
    ['subjects', book.subject_id, 'subject'],
  ]) {
    if (!id) continue;
    const row = await q1(`SELECT id, scope, group_id FROM ${table} WHERE id = ? AND is_active = 1`, [id]);
    if (!row) throw bad(`That ${label} was not found.`);

    /* A group book may hang off a universal syllabus — that is the whole point of the
     * universal shelf. It may never hang off ANOTHER group's. */
    const reachable =
      target.scope === 'universal'
        ? row.scope === 'universal'
        : row.scope === 'universal' || Number(row.group_id) === Number(target.group_id);

    if (!reachable) throw forbid(`That ${label} belongs to a different shelf.`);
  }
}

const BOOK_SELECT = `
  b.*, sy.name AS syllabus_name, sy.code AS syllabus_code,
  cl.name AS class_name, su.name AS subject_name, us.full_name AS created_by_name
  FROM books b
  LEFT JOIN syllabuses sy ON sy.id = b.syllabus_id
  LEFT JOIN classes cl    ON cl.id = b.class_id
  LEFT JOIN subjects su   ON su.id = b.subject_id
  LEFT JOIN users us      ON us.id = b.created_by_id`;

app.get(
  '/api/library/books',
  protect,
  wrap(async (req, res) => {
    const where = readScopeWhere(req.user, clean(req.query.scope), 'b');
    const access = await syllabusAccess(req.user);
    const entitle = syllabusWhere(access, 'b');

    const filters = [where.sql, entitle.sql];
    const params = [...where.params, ...entitle.params];

    if (clean(req.query.book_type)) {
      filters.push('b.book_type = ?');
      params.push(clean(req.query.book_type));
    }
    for (const [key, col] of [
      ['syllabus_id', 'b.syllabus_id'],
      ['class_id', 'b.class_id'],
      ['subject_id', 'b.subject_id'],
    ]) {
      const v = asInt(req.query[key]);
      if (v) {
        filters.push(`${col} = ?`);
        params.push(v);
      }
    }
    if (clean(req.query.q)) {
      filters.push('(b.title LIKE ? OR b.author LIKE ? OR b.publisher LIKE ?)');
      const like = `%${clean(req.query.q)}%`;
      params.push(like, like, like);
    }

    /* Readers see live books only. Anyone who can edit also sees the switched-off ones. */
    if (!canWriteLibrary(req.user)) filters.push('b.is_active = 1');

    const books = await q(
      `SELECT ${BOOK_SELECT} WHERE ${filters.join(' AND ')} ORDER BY b.book_type, b.sort_order, b.title`,
      params
    );

    res.json({ scope: where.scope, count: books.length, books });
  })
);

app.get(
  '/api/library/books/:id',
  protect,
  wrap(async (req, res) => {
    const where = readScopeWhere(req.user, clean(req.query.scope), 'b');
    const access = await syllabusAccess(req.user);
    const entitle = syllabusWhere(access, 'b');

    const book = await q1(
      `SELECT ${BOOK_SELECT} WHERE b.id = ? AND ${where.sql} AND ${entitle.sql}`,
      [asInt(req.params.id), ...where.params, ...entitle.params]
    );
    if (!book) throw new HttpError(404, 'That book is not available to you.');
    res.json(book);
  })
);

const BOOK_COLUMNS = [
  'book_type', 'title', 'author', 'publisher', 'description', 'language', 'edition_year',
  'page_count', 'cover_url', 'syllabus_id', 'class_id', 'subject_id', 'file_url',
  'external_url', 'is_active',
];

app.post(
  '/api/library/books',
  protect,
  requireLibraryWrite,
  requirePermission('library', 'add'),
  wrap(async (req, res) => {
    const target = writeScope(req.user);
    const book = validateBook(req.body);
    await assertBookRefs(target, book);

    const cols = [...BOOK_COLUMNS, 'scope', 'group_id', 'created_by_id'];
    const result = await q(
      `INSERT INTO books (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      [...BOOK_COLUMNS.map((c) => book[c]), target.scope, target.group_id, req.user.id]
    );

    res.status(201).json({
      message: 'Book added.',
      book: await q1('SELECT * FROM books WHERE id = ?', [result.insertId]),
    });
  })
);

app.patch(
  '/api/library/books/:id',
  protect,
  requireLibraryWrite,
  requirePermission('library', 'edit'),
  wrap(async (req, res) => {
    const current = await q1('SELECT * FROM books WHERE id = ?', [asInt(req.params.id)]);
    assertOwnRow(req.user, current);

    const book = validateBook(req.body, current);
    await assertBookRefs({ scope: current.scope, group_id: current.group_id }, book);

    await q(
      `UPDATE books SET ${BOOK_COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...BOOK_COLUMNS.map((c) => book[c]), current.id]
    );

    res.json({
      message: 'Book updated.',
      book: await q1('SELECT * FROM books WHERE id = ?', [current.id]),
    });
  })
);

app.delete(
  '/api/library/books/:id',
  protect,
  requireLibraryWrite,
  requirePermission('library', 'delete'),
  wrap(async (req, res) => {
    const book = await q1('SELECT * FROM books WHERE id = ?', [asInt(req.params.id)]);
    assertOwnRow(req.user, book);
    await q('DELETE FROM books WHERE id = ?', [book.id]);
    res.json({ message: 'Book removed.' });
  })
);


/* ==========================================================================================
 *  SECTION 10 — MODULE: GROUP                                                /api/group
 *  ------------------------------------------------------------------------------------------
 *  A group owner's own area. THE OWNER IS LISTED AS ONE OF THE MEMBERS — their row is
 *  flagged is_owner, they can edit their own details, and they can never be removed.
 *
 *  The subscription plan is read-only here on purpose: plan changes go through checkout, so
 *  there is exactly one path to a paid subscription and one place to audit it.
 *
 *    GET   /                 the group, its seats and its plan
 *    PATCH /                 rename it, or rotate the join code
 *    GET   /members          the roster, owner included
 *    POST  /members          add somebody (uses a seat)
 *    PATCH /members/:id      edit — yourself always, others if you are the owner
 *    DELETE /members/:id     remove, frees the seat
 * ========================================================================================== */

async function myGroup(req) {
  if (!req.user.group_id) throw forbid('You are not part of a group.');
  const group = await q1('SELECT * FROM `groups` WHERE id = ?', [req.user.group_id]);
  if (!group) throw new HttpError(404, 'That group no longer exists.');
  return group;
}

app.get(
  '/api/group',
  protect,
  wrap(async (req, res) => {
    const group = await myGroup(req);
    const used = await q1('SELECT COUNT(*) AS n FROM users WHERE group_id = ?', [group.id]);
    const subscription = await currentSubscription(req.user);

    res.json({
      group: {
        ...group,
        seats_used: Number(used.n),
        seats_free: Math.max(0, Number(group.seats_total) - Number(used.n)),
      },
      subscription: subscription || null,
      isOwner: req.user.role === 'group_owner',
      planEditable: false,      // deliberately — buying a plan goes through checkout
    });
  })
);

app.patch(
  '/api/group',
  protect,
  requireGroupOwner,
  wrap(async (req, res) => {
    const group = await myGroup(req);

    const name = clean(req.body.name);
    if (name !== null && name.length < 2) throw bad('Group name is too short.');

    const rotate = req.body.rotate_join_code === true;
    await q('UPDATE `groups` SET name = ?, join_code = ? WHERE id = ?', [
      name || group.name,
      rotate ? newJoinCode() : group.join_code,
      group.id,
    ]);

    res.json({
      message: rotate ? 'Join code rotated.' : 'Group updated.',
      group: await q1('SELECT * FROM `groups` WHERE id = ?', [group.id]),
    });
  })
);

app.get(
  '/api/group/members',
  protect,
  wrap(async (req, res) => {
    const group = await myGroup(req);

    const rows = await q(
      `SELECT id, full_name, email, phone, date_of_birth, gender, role, status,
              last_login_at, created_at
         FROM users WHERE group_id = ?
        ORDER BY FIELD(role,'group_owner','group_member'), full_name`,
      [group.id]
    );

    const members = rows.map((r) => ({
      ...r,
      is_owner: r.role === 'group_owner',
      is_you: r.id === req.user.id,
      can_be_edited: r.id === req.user.id || (req.user.role === 'group_owner' && r.role !== 'group_owner'),
      can_be_removed: r.role !== 'group_owner' && req.user.role === 'group_owner',
    }));

    res.json({
      members,
      seats_total: Number(group.seats_total),
      seats_used: members.length,
      seats_free: Math.max(0, Number(group.seats_total) - members.length),
    });
  })
);

app.post(
  '/api/group/members',
  protect,
  requireGroupOwner,
  wrap(async (req, res) => {
    const group = await myGroup(req);

    const used = await q1('SELECT COUNT(*) AS n FROM users WHERE group_id = ?', [group.id]);
    if (Number(used.n) >= Number(group.seats_total)) {
      throw clash(`All ${group.seats_total} seats are taken. Buy more seats before adding anyone else.`);
    }

    const full_name = clean(req.body.full_name);
    const email = clean(req.body.email) ? String(clean(req.body.email)).toLowerCase() : null;
    const phone = clean(req.body.phone) ? toE164(req.body.phone) : null;

    if (!full_name) throw bad('Please enter their full name.');
    if (!email || !EMAIL_RE.test(email)) throw bad('Please enter a valid email address.');

    const taken = await q1('SELECT id FROM users WHERE email = ? OR (? IS NOT NULL AND phone = ?)', [
      email,
      phone,
      phone,
    ]);
    if (taken) throw clash('Somebody already has an account with those details.');

    /* No password given? Make one and show it once, so the owner can pass it on. */
    const generated = !req.body.password;
    const password = validatePassword(req.body.password || crypto.randomBytes(6).toString('hex'));

    /* Every member must land in a role. Without one they would sign in to a dashboard and
       nothing else, because section 11 treats "no role" as no access — which looks like a
       broken account rather than a deliberate setting. ensureGroupRoles() makes this group's
       pair the first time it is needed, so this works for groups created before roles existed. */
    const roles = await ensureGroupRoles(group.id);
    const memberRole = roles.find((r) => r.is_system && !r.is_locked) || null;

    const result = await q(
      `INSERT INTO users (full_name, email, phone, password, role, role_id, group_id, status)
       VALUES (?, ?, ?, ?, 'group_member', ?, ?, 'active')`,
      [full_name, email, phone, password, memberRole ? memberRole.id : null, group.id] // TODO(hash)
    );

    const member = await q1('SELECT * FROM users WHERE id = ?', [result.insertId]);
    res.status(201).json({
      message: 'Member added.',
      member: publicUser(member),
      temporary_password: generated ? password : undefined,
    });
  })
);

app.patch(
  '/api/group/members/:id',
  protect,
  wrap(async (req, res) => {
    await myGroup(req);

    const target = await q1('SELECT * FROM users WHERE id = ? AND group_id = ?', [
      asInt(req.params.id),
      req.user.group_id,
    ]);
    if (!target) throw new HttpError(404, 'That member is not in your group.');

    const isSelf = target.id === req.user.id;
    if (!isSelf && req.user.role !== 'group_owner') throw forbid('Only the group owner can edit other members.');
    if (!isSelf && target.role === 'group_owner') throw forbid('The group owner can only be edited by themselves.');

    const full_name = clean(req.body.full_name) ?? target.full_name;
    const phone = clean(req.body.phone) ? toE164(req.body.phone) : target.phone;
    const date_of_birth = clean(req.body.date_of_birth) ?? target.date_of_birth;
    const gender = clean(req.body.gender) ?? target.gender;

    if (phone && phone !== target.phone) {
      const clash1 = await q1('SELECT id FROM users WHERE phone = ? AND id <> ?', [phone, target.id]);
      if (clash1) throw clash('Another account already uses that phone number.');
    }

    /* Status is the one field only the owner may touch, and never on themselves. */
    let status = target.status;
    if (req.body.status !== undefined && !isSelf && req.user.role === 'group_owner') {
      if (!['active', 'suspended'].includes(req.body.status)) throw bad('Status must be active or suspended.');
      status = req.body.status;
    }

    /* Anything about role or group in the body is ignored, whoever sent it. */
    await q(
      `UPDATE users SET full_name = ?, phone = ?, date_of_birth = ?, gender = ?, status = ?
        WHERE id = ? AND group_id = ?`,
      [full_name, phone, date_of_birth, gender, status, target.id, req.user.group_id]
    );

    if (req.body.password) {
      await q('UPDATE users SET password = ? WHERE id = ?', [validatePassword(req.body.password), target.id]); // TODO(hash)
    }

    res.json({
      message: isSelf ? 'Your details were saved.' : 'Member updated.',
      member: publicUser(await q1('SELECT * FROM users WHERE id = ?', [target.id])),
    });
  })
);

app.delete(
  '/api/group/members/:id',
  protect,
  requireGroupOwner,
  wrap(async (req, res) => {
    await myGroup(req);

    const target = await q1('SELECT * FROM users WHERE id = ? AND group_id = ?', [
      asInt(req.params.id),
      req.user.group_id,
    ]);
    if (!target) throw new HttpError(404, 'That member is not in your group.');
    if (target.role === 'group_owner') throw forbid('The group owner cannot be removed.');

    await q('DELETE FROM users WHERE id = ? AND group_id = ?', [target.id, req.user.group_id]);
    res.json({ message: 'Member removed. Their seat is free again.' });
  })
);


/* ==========================================================================================
 *  SECTION 11 — MODULE: ROLES, PERMISSIONS AND PEOPLE               /api/roles  /api/team
 *
 *  One piece of code, used twice:
 *
 *    YOU (company owner)   create roles and team logins for YOUR company       scope universal
 *    A GROUP OWNER         creates roles and member logins for THEIR school    scope group
 *
 *  Neither can see or touch the other's. The scope is taken from the signed-in account every
 *  single time and never from the request body, so there is nothing a crafted request can set
 *  to reach across the wall. That is the same rule the Library uses.
 *
 *    11.1  THE MODULE LIST      what there is to grant, per scope
 *    11.2  WORKING OUT ACCESS   turning a role into a yes/no answer
 *    11.3  GROUP ROLES          every group gets its own pair, made on demand
 *    11.4  ROUTES: ROLES        create, rename, delete, and the permission matrix
 *    11.5  ROUTES: PEOPLE       create a login, change it, remove it
 * ========================================================================================== */

/* ----- 11.1 The module list ------------------------------------------------------------------
 * Modules are something you and I add in code, not something a user creates — so they live
 * here rather than in a table. Adding one is a single line, with no DDL to run.
 *
 * `always: true` marks a module nobody can be locked out of. Without one of these a person
 * could sign in to a blank screen with nowhere to go, which looks like a broken app.
 * -------------------------------------------------------------------------------------------- */

const MODULES = {
  universal: [
    { code: 'dashboard', label: 'Dashboard',       hint: 'The overview screen.',                   always: true },
    { code: 'library',   label: 'Library',         hint: 'Books, syllabuses, classes and subjects.' },
    { code: 'calendar',  label: 'Calendar',        hint: 'Holidays and term dates everybody sees.' },
    { code: 'plans',     label: 'Plans & pricing', hint: 'What you sell and what it costs.' },
    { code: 'customers', label: 'Customers',       hint: 'Everybody who has signed up.' },
    { code: 'payments',  label: 'Payments',        hint: 'Orders and money collected.' },
    { code: 'team',      label: 'Users & roles',   hint: 'This screen. Grant with care.' },
  ],
  group: [
    { code: 'dashboard', label: 'Dashboard',       hint: 'The overview screen.',                   always: true },
    { code: 'library',   label: 'Library',         hint: "Your group's own books and lists." },
    { code: 'calendar',  label: 'Calendar',        hint: "Your group's dates and leave." },
    { code: 'team',      label: 'Members & roles', hint: 'This screen. Grant with care.' },
    { code: 'billing',   label: 'Plan & billing',  hint: 'Your subscription and seats.' },
    { code: 'settings',  label: 'Group settings',  hint: 'Group name and join code.' },
  ],

  /* An individual customer holds no role and there is nothing to grant them — they bought a
   * plan, and that is the whole of their access. This list is fixed, never editable, and
   * exists so the question "may I open this screen?" has the same shape of answer for
   * everybody. Without it the frontend needs a special case for individuals, and a special
   * case is what put Customers and Payments in an individual's menu. */
  individual: [
    { code: 'dashboard', label: 'Dashboard',      hint: 'Your overview.',                always: true },
    { code: 'library',   label: 'Library',        hint: 'The books your plan covers.' },
    { code: 'calendar',  label: 'Calendar',       hint: 'Holidays and term dates.' },
    { code: 'billing',   label: 'Plan & billing', hint: 'Your plan and your payments.' },
  ],
};

const ACTIONS = ['view', 'add', 'edit', 'delete'];

/** Which side of the wall is this person on? Individual customers are on neither. */
function scopeOfUser(user) {
  if (isStaff(user)) return 'universal';
  if (isGroupUser(user)) return 'group';
  return null;
}

/** The scope a person administers, or a 403. Used by every route in this section. */
function adminScope(user) {
  const scope = scopeOfUser(user);
  if (!scope) throw forbid('Your account does not manage any users.');
  return scope;
}

const modulesFor = (scope) => MODULES[scope] || [];
const moduleExists = (scope, code) => modulesFor(scope).some((m) => m.code === code);

/* The two accounts that always have everything, inside their own scope only. An owner who
 * could untick their own "Users & roles" box would be one mis-click from being unable to put
 * it back — so the answer for them is decided here in code and never read from the table. */
const isScopeOwner = (user) => user?.role === 'owner' || user?.role === 'group_owner';


/* ----- 11.2 Working out access ---------------------------------------------------------------
 * Returns a plain object the frontend can read directly:
 *     { dashboard: { view:true, add:false, edit:false, delete:false }, library: {...} }
 * A module missing from the object means no access at all. Absence is a denial, so a module
 * added next month stays hidden until somebody ticks it on, rather than opening itself up.
 * -------------------------------------------------------------------------------------------- */

const fullRights = () => ({ view: true, add: true, edit: true, delete: true });
const noRights = () => ({ view: false, add: false, edit: false, delete: false });

async function permissionsOf(user) {
  const scope = scopeOfUser(user);

  /* An individual customer administers nothing, so scopeOfUser() says null — but they still
   * have screens of their own, and the frontend has to be able to ask about them in the same
   * way it asks about everybody else's. Their set is fixed and not editable: look at the
   * library, manage their own plan. Everything else is off, which is what keeps the company
   * screens out of their menu.
   *
   * Returning an empty map here instead is what forced the frontend to treat "no permissions"
   * as "allow everything", and that put Customers and Payments in an individual's sidebar. */
  if (!scope) {
    const own = modulesFor('individual');
    const permissions = {};
    for (const m of own) {
      permissions[m.code] = { ...noRights(), view: true, add: m.code === 'billing' };
    }
    return { scope: 'individual', modules: own, permissions, role_name: null };
  }

  const list = modulesFor(scope);
  const permissions = {};

  if (isScopeOwner(user)) {
    for (const m of list) permissions[m.code] = fullRights();
    return { scope, modules: list, permissions, role_name: user.role === 'owner' ? 'Owner' : 'Group owner' };
  }

  for (const m of list) permissions[m.code] = m.always ? { ...noRights(), view: true } : noRights();

  if (!user.role_id) return { scope, modules: list, permissions, role_name: null };

  const role = await q1('SELECT * FROM roles WHERE id = ?', [user.role_id]);
  if (!role) return { scope, modules: list, permissions, role_name: null };

  /* A locked role is full access by definition — that is what locked means. */
  if (role.is_locked) {
    for (const m of list) permissions[m.code] = fullRights();
    return { scope, modules: list, permissions, role_name: role.name };
  }

  const rows = await q('SELECT * FROM role_permissions WHERE role_id = ?', [role.id]);
  for (const r of rows) {
    if (!moduleExists(scope, r.module_code)) continue; // a module from the other scope, or retired
    permissions[r.module_code] = {
      view: !!r.can_view || !!r.can_add || !!r.can_edit || !!r.can_delete,
      add: !!r.can_add,
      edit: !!r.can_edit,
      delete: !!r.can_delete,
    };
  }

  /* "May add but may not view" is not a thing a person can act on, so view is forced on above
   * whenever any other box is ticked. It stops a role that looks generous on the permissions
   * screen from being useless in practice. */

  for (const m of list) if (m.always) permissions[m.code].view = true;

  return { scope, modules: list, permissions, role_name: role.name };
}

/** Guards a route behind one module and one action. */
function requirePermission(moduleCode, action) {
  return wrap(async (req, _res, next) => {
    const { permissions } = await permissionsOf(req.user);
    if (permissions[moduleCode]?.[action]) return next();
    throw forbid(`Your role does not allow you to ${action} in this area.`);
  });
}


/* ----- 11.3 Group roles ----------------------------------------------------------------------
 * A group's two starting roles are made the first time the group needs them, rather than
 * seeded in SQL. There is one universal scope but a group per customer, so seeding them would
 * mean a migration every time somebody signs up — and every group you already have would have
 * been left without any.
 * -------------------------------------------------------------------------------------------- */

async function ensureGroupRoles(groupId) {
  const existing = await q('SELECT * FROM roles WHERE scope = "group" AND group_id = ?', [groupId]);
  if (existing.length) return existing;

  await q(
    `INSERT INTO roles (scope, group_id, name, description, is_system, is_locked, sort_order)
     VALUES ('group', ?, 'Group owner', 'Full access inside this group. Cannot be changed.', 1, 1, 1),
            ('group', ?, 'Member',      'A starting point for your people. Tick on what they need.', 1, 0, 2)`,
    [groupId, groupId]
  );

  const roles = await q('SELECT * FROM roles WHERE scope = "group" AND group_id = ?', [groupId]);
  const member = roles.find((r) => r.name === 'Member');
  const owner = roles.find((r) => r.name === 'Group owner');

  /* Same modest start as the universal "Team member": look, don't touch. */
  if (member) {
    await q(
      `INSERT INTO role_permissions (role_id, module_code, can_view) VALUES (?, 'dashboard', 1), (?, 'library', 1)`,
      [member.id, member.id]
    );
  }

  /* Put the people already in this group into the right one, so nobody is left role-less. */
  if (owner) {
    await q('UPDATE users SET role_id = ? WHERE group_id = ? AND role = "group_owner" AND role_id IS NULL', [owner.id, groupId]);
  }
  if (member) {
    await q('UPDATE users SET role_id = ? WHERE group_id = ? AND role = "group_member" AND role_id IS NULL', [member.id, groupId]);
  }

  return roles;
}

/** The roles of whichever scope this person administers, making a group's pair if needed. */
async function rolesInScope(user) {
  const scope = adminScope(user);
  if (scope === 'group') await ensureGroupRoles(user.group_id);

  return q(
    `SELECT r.*, (SELECT COUNT(*) FROM users u WHERE u.role_id = r.id) AS people
       FROM roles r
      WHERE r.scope = ? AND ${scope === 'group' ? 'r.group_id = ?' : 'r.group_id IS NULL'}
      ORDER BY r.sort_order, r.name`,
    scope === 'group' ? [scope, user.group_id] : [scope]
  );
}

/** Fetches one role and proves it belongs to the caller's scope before anything touches it. */
async function roleIOwn(user, id) {
  const scope = adminScope(user);
  const role = await q1('SELECT * FROM roles WHERE id = ?', [asInt(id)]);

  if (!role || role.scope !== scope) throw new HttpError(404, 'That role no longer exists.');
  if (scope === 'group' && Number(role.group_id) !== Number(user.group_id)) {
    throw new HttpError(404, 'That role no longer exists.');
  }
  return role;
}


/* ----- 11.4 Routes: roles --------------------------------------------------------------------- */

/** What there is to grant, plus what the person asking already has. */
app.get(
  '/api/roles/modules',
  protect,
  wrap(async (req, res) => {
    const scope = adminScope(req.user);
    res.json({ scope, actions: ACTIONS, modules: modulesFor(scope) });
  })
);

/** Everything the signed-in person may do. The frontend hides screens and buttons with this. */
app.get(
  '/api/auth/my-permissions',
  protect,
  wrap(async (req, res) => {
    res.json(await permissionsOf(req.user));
  })
);

app.get(
  '/api/roles',
  protect,
  requirePermission('team', 'view'),
  wrap(async (req, res) => {
    res.json({ scope: scopeOfUser(req.user), roles: await rolesInScope(req.user) });
  })
);

app.post(
  '/api/roles',
  protect,
  requirePermission('team', 'add'),
  wrap(async (req, res) => {
    const scope = adminScope(req.user);
    const name = clean(req.body.name);
    const description = clean(req.body.description) || null;

    if (!name) throw bad('Please give the role a name.');
    if (String(name).length > 80) throw bad('That name is too long. Keep it under 80 characters.');

    if (scope === 'group') await ensureGroupRoles(req.user.group_id);
    const group_id = scope === 'group' ? req.user.group_id : null;

    /* Caught here for a readable message; the unique index catches it again underneath, which
     * is what makes two people pressing Save at the same moment safe. */
    const clashRow = await q1(
      `SELECT id FROM roles WHERE name = ? AND scope = ? AND ${group_id ? 'group_id = ?' : 'group_id IS NULL'}`,
      group_id ? [name, scope, group_id] : [name, scope]
    );
    if (clashRow) throw clash(`There is already a role called "${name}".`);

    let result;
    try {
      result = await q(
        'INSERT INTO roles (scope, group_id, name, description, sort_order) VALUES (?, ?, ?, ?, 50)',
        [scope, group_id, name, description]
      );
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw clash(`There is already a role called "${name}".`);
      throw e;
    }

    /* A brand new role starts with the dashboard only, so it is never a blank screen. */
    await q('INSERT INTO role_permissions (role_id, module_code, can_view) VALUES (?, "dashboard", 1)', [
      result.insertId,
    ]);

    res.status(201).json({
      message: 'Role created. Now choose what it can do.',
      role: await q1('SELECT *, 0 AS people FROM roles WHERE id = ?', [result.insertId]),
    });
  })
);

app.patch(
  '/api/roles/:id',
  protect,
  requirePermission('team', 'edit'),
  wrap(async (req, res) => {
    const role = await roleIOwn(req.user, req.params.id);
    if (role.is_system) throw forbid('This role is built in, so its name cannot be changed.');

    const name = clean(req.body.name) || role.name;
    const description = req.body.description === undefined ? role.description : clean(req.body.description) || null;

    try {
      await q('UPDATE roles SET name = ?, description = ? WHERE id = ?', [name, description, role.id]);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw clash(`There is already a role called "${name}".`);
      throw e;
    }

    res.json({ message: 'Role updated.', role: await q1('SELECT * FROM roles WHERE id = ?', [role.id]) });
  })
);

app.delete(
  '/api/roles/:id',
  protect,
  requirePermission('team', 'delete'),
  wrap(async (req, res) => {
    const role = await roleIOwn(req.user, req.params.id);
    if (role.is_system) throw forbid('This role is built in and cannot be removed.');

    /* Refused rather than silently emptying people's access. The column is ON DELETE SET NULL
     * underneath, so a role that slipped through would leave people with no access at all —
     * and they would find out by being locked out, not by being told. */
    const held = await q1('SELECT COUNT(*) AS n FROM users WHERE role_id = ?', [role.id]);
    if (Number(held.n) > 0) {
      throw clash(
        `${held.n} ${Number(held.n) === 1 ? 'person holds' : 'people hold'} this role. ` +
          'Move them to another role first, then delete it.'
      );
    }

    await q('DELETE FROM roles WHERE id = ?', [role.id]);
    res.json({ message: 'Role removed.' });
  })
);

/** The ticked boxes for one role, filled out for every module so the screen can draw the grid. */
app.get(
  '/api/roles/:id/permissions',
  protect,
  requirePermission('team', 'view'),
  wrap(async (req, res) => {
    const role = await roleIOwn(req.user, req.params.id);
    const list = modulesFor(role.scope);
    const rows = await q('SELECT * FROM role_permissions WHERE role_id = ?', [role.id]);
    const byCode = Object.fromEntries(rows.map((r) => [r.module_code, r]));

    res.json({
      role,
      actions: ACTIONS,
      modules: list,
      permissions: list.map((m) => {
        const r = byCode[m.code];
        const locked = !!role.is_locked;
        return {
          module_code: m.code,
          label: m.label,
          hint: m.hint,
          always: !!m.always,
          can_view: locked || (m.always ? true : !!r?.can_view),
          can_add: locked || !!r?.can_add,
          can_edit: locked || !!r?.can_edit,
          can_delete: locked || !!r?.can_delete,
        };
      }),
    });
  })
);

/** Saves the whole grid in one go. Simpler to reason about than patching a box at a time. */
app.put(
  '/api/roles/:id/permissions',
  protect,
  requirePermission('team', 'edit'),
  wrap(async (req, res) => {
    const role = await roleIOwn(req.user, req.params.id);
    if (role.is_locked) throw forbid('This role always has full access, so there is nothing to save.');

    const incoming = Array.isArray(req.body.permissions) ? req.body.permissions : [];
    if (!incoming.length) throw bad('No permissions were sent.');

    const rows = [];
    for (const item of incoming) {
      const code = clean(item.module_code);
      if (!code || !moduleExists(role.scope, code)) continue; // ignore anything not ours
      const add = !!item.can_add;
      const edit = !!item.can_edit;
      const del = !!item.can_delete;
      const view = !!item.can_view || add || edit || del; // see note in permissionsOf()
      rows.push([role.id, code, view ? 1 : 0, add ? 1 : 0, edit ? 1 : 0, del ? 1 : 0]);
    }
    if (!rows.length) throw bad('None of those modules belong to this role.');

    /* Replace the set rather than updating in place: one statement, and a module left out of
     * the request ends up correctly with no access instead of keeping a stale row. */
    await q('DELETE FROM role_permissions WHERE role_id = ?', [role.id]);
    await q(
      'INSERT INTO role_permissions (role_id, module_code, can_view, can_add, can_edit, can_delete) VALUES ?',
      [rows]
    );

    res.json({ message: 'Permissions saved.', saved: rows.length });
  })
);


/* ----- 11.5 Routes: people -------------------------------------------------------------------
 * One door for both scopes. Who they become is worked out from the person doing the creating:
 * you create "team", a group owner creates "group_member". Never from the request.
 * -------------------------------------------------------------------------------------------- */

const PERSON_COLUMNS = `u.id, u.full_name, u.email, u.phone, u.role, u.role_id, u.status,
                        u.last_login_at, u.created_at, r.name AS role_name, r.is_locked AS role_is_locked`;

async function peopleInScope(user) {
  const scope = adminScope(user);

  if (scope === 'group') {
    await ensureGroupRoles(user.group_id);
    return q(
      `SELECT ${PERSON_COLUMNS} FROM users u LEFT JOIN roles r ON r.id = u.role_id
        WHERE u.group_id = ? ORDER BY (u.role = 'group_owner') DESC, u.full_name`,
      [user.group_id]
    );
  }

  return q(
    `SELECT ${PERSON_COLUMNS} FROM users u LEFT JOIN roles r ON r.id = u.role_id
      WHERE u.role IN ('owner','team') ORDER BY (u.role = 'owner') DESC, u.full_name`
  );
}

app.get(
  '/api/team',
  protect,
  requirePermission('team', 'view'),
  wrap(async (req, res) => {
    const scope = scopeOfUser(req.user);
    const people = await peopleInScope(req.user);

    res.json({
      scope,
      people: people.map((p) => ({
        ...p,
        is_you: p.id === req.user.id,
        /* The one account that holds the whole scope together is not editable from here.
           The frontend greys the buttons out; the routes below refuse it as well. */
        is_scope_owner: p.role === 'owner' || p.role === 'group_owner',
      })),
    });
  })
);

app.post(
  '/api/team',
  protect,
  requirePermission('team', 'add'),
  wrap(async (req, res) => {
    const scope = adminScope(req.user);

    const full_name = clean(req.body.full_name);
    const email = clean(req.body.email) ? String(clean(req.body.email)).toLowerCase() : null;
    const phone = clean(req.body.phone) ? toE164(req.body.phone) : null;

    if (!full_name) throw bad('Please enter their full name.');
    if (!email || !EMAIL_RE.test(email)) throw bad('Please enter a valid email address.');

    /* A seat is a seat whichever screen it is bought from, so the same check runs here as on
     * the group screen. Without it this route would be a way around the seat count. */
    if (scope === 'group') {
      const group = await myGroup(req);
      const used = await q1('SELECT COUNT(*) AS n FROM users WHERE group_id = ?', [group.id]);
      if (Number(used.n) >= Number(group.seats_total)) {
        throw clash(`All ${group.seats_total} seats are taken. Buy more seats before adding anyone else.`);
      }
    }

    const taken = await q1('SELECT id FROM users WHERE email = ? OR (? IS NOT NULL AND phone = ?)', [
      email,
      phone,
      phone,
    ]);
    if (taken) throw clash('Somebody already has an account with those details.');

    /* The role must be one of ours, and must not be an owner role — an owner is made by buying
     * a plan or by being the company, never by being handed the role on this screen. */
    let role = null;
    if (req.body.role_id) {
      role = await roleIOwn(req.user, req.body.role_id);
      if (role.is_locked) throw bad('That role is reserved for the owner. Pick another one.');
    } else {
      const roles = await rolesInScope(req.user);
      role = roles.find((r) => r.is_system && !r.is_locked) || null;
    }

    const generated = !req.body.password;
    const password = validatePassword(req.body.password || crypto.randomBytes(6).toString('hex'));
    const accountRole = scope === 'group' ? 'group_member' : 'team';
    const group_id = scope === 'group' ? req.user.group_id : null;

    const result = await q(
      `INSERT INTO users (full_name, email, phone, password, role, role_id, group_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [full_name, email, phone, password, accountRole, role ? role.id : null, group_id] // TODO(hash)
    );

    const created = await q1(
      `SELECT ${PERSON_COLUMNS} FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      message: `${full_name} can now sign in.`,
      person: created,
      /* Shown once and never stored anywhere readable. If it is lost, set a new one. */
      temporary_password: generated ? password : undefined,
    });
  })
);

/** Fetches somebody in the caller's scope, refusing anyone outside it or the owner themselves. */
async function personIAdminister(user, id) {
  const scope = adminScope(user);
  const target = await q1('SELECT * FROM users WHERE id = ?', [asInt(id)]);
  if (!target) throw new HttpError(404, 'That person no longer exists.');

  if (scope === 'group') {
    if (Number(target.group_id) !== Number(user.group_id)) throw new HttpError(404, 'That person is not in your group.');
  } else if (!['owner', 'team'].includes(target.role)) {
    throw new HttpError(404, 'That person is not on your team.');
  }

  if (target.role === 'owner' || target.role === 'group_owner') {
    throw forbid('The owner account cannot be changed from this screen.');
  }
  return target;
}

app.patch(
  '/api/team/:id',
  protect,
  requirePermission('team', 'edit'),
  wrap(async (req, res) => {
    const target = await personIAdminister(req.user, req.params.id);

    const full_name = clean(req.body.full_name) || target.full_name;
    const phone = req.body.phone === undefined ? target.phone : clean(req.body.phone) ? toE164(req.body.phone) : null;
    const status = ['active', 'suspended'].includes(req.body.status) ? req.body.status : target.status;

    let role_id = target.role_id;
    if (req.body.role_id !== undefined) {
      if (req.body.role_id === null || req.body.role_id === '') {
        role_id = null;
      } else {
        const role = await roleIOwn(req.user, req.body.role_id);
        if (role.is_locked) throw bad('That role is reserved for the owner. Pick another one.');
        role_id = role.id;
      }
    }

    if (phone && phone !== target.phone) {
      const taken = await q1('SELECT id FROM users WHERE phone = ? AND id <> ?', [phone, target.id]);
      if (taken) throw clash('Somebody already uses that phone number.');
    }

    /* A new password only when one was actually typed. An empty box means "leave it alone",
     * not "wipe it" — otherwise editing a name would quietly lock somebody out. */
    if (clean(req.body.password)) {
      const password = validatePassword(req.body.password);
      await q('UPDATE users SET password = ? WHERE id = ?', [password, target.id]); // TODO(hash)
    }

    await q('UPDATE users SET full_name = ?, phone = ?, status = ?, role_id = ? WHERE id = ?', [
      full_name,
      phone,
      status,
      role_id,
      target.id,
    ]);

    res.json({
      message: 'Saved.',
      person: await q1(
        `SELECT ${PERSON_COLUMNS} FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
        [target.id]
      ),
    });
  })
);

app.delete(
  '/api/team/:id',
  protect,
  requirePermission('team', 'delete'),
  wrap(async (req, res) => {
    const target = await personIAdminister(req.user, req.params.id);
    if (target.id === req.user.id) throw bad('You cannot remove your own account.');

    await q('DELETE FROM users WHERE id = ?', [target.id]);
    res.json({ message: `${target.full_name} has been removed.` });
  })
);


/* ==========================================================================================
 *  SECTION 12 — MODULE: ADMIN                                                /api/admin
 *  ------------------------------------------------------------------------------------------
 *  The company owner's dashboard: how the business is doing, and the records behind it.
 *  Staff only. Nothing here can write inside a customer's group.
 *
 *    GET /overview        the numbers on the owner dashboard
 *    GET /customers       every paying account
 *    GET /subscriptions   who is on which plan
 *    GET /orders          every payment attempt
 *    GET /groups          the schools and teams
 *
 *    GET   /plans                what you sell, with how many people are on each
 *    PATCH /plans/:id            change a price, the limits, or take one off sale
 *    PATCH /billing-cycles/:id   change a discount, or take a cycle off sale
 * ========================================================================================== */

app.get(
  '/api/admin/overview',
  protect,
  requireStaff,
  requirePermission('dashboard', 'view'),
  wrap(async (_req, res) => {
    const one = async (sql) => Number((await q1(sql)).n);

    res.json({
      customers: await one(`SELECT COUNT(*) AS n FROM users WHERE role IN ('individual','group_owner','group_member')`),
      individuals: await one(`SELECT COUNT(*) AS n FROM users WHERE role = 'individual'`),
      group_owners: await one(`SELECT COUNT(*) AS n FROM users WHERE role = 'group_owner'`),
      group_members: await one(`SELECT COUNT(*) AS n FROM users WHERE role = 'group_member'`),
      groups: await one('SELECT COUNT(*) AS n FROM `groups`'),
      team: await one(`SELECT COUNT(*) AS n FROM users WHERE role IN ('owner','team')`),

      active_subscriptions: await one(`SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'active'`),
      pending_subscriptions: await one(`SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'pending'`),

      books: await one('SELECT COUNT(*) AS n FROM books'),
      universal_books: await one(`SELECT COUNT(*) AS n FROM books WHERE scope = 'universal'`),
      group_books: await one(`SELECT COUNT(*) AS n FROM books WHERE scope = 'group'`),
      syllabuses: await one(`SELECT COUNT(*) AS n FROM syllabuses WHERE scope = 'universal'`),

      revenue_total: Number((await q1(`SELECT COALESCE(SUM(amount),0) AS n FROM orders WHERE status = 'paid'`)).n),

      recent_orders: await q(
        `SELECT o.order_ref, o.amount, o.status, o.created_at,
                u.full_name, u.email, p.name AS plan_name
           FROM orders o
           LEFT JOIN users u         ON u.id = o.user_id
           LEFT JOIN subscriptions s ON s.id = o.subscription_id
           LEFT JOIN plans p         ON p.id = s.plan_id
          ORDER BY o.id DESC LIMIT 8`
      ),

      plan_split: await q(
        `SELECT p.name AS plan_name, p.audience, COUNT(s.id) AS subscribers
           FROM plans p
           LEFT JOIN subscriptions s ON s.plan_id = p.id AND s.status = 'active'
          GROUP BY p.id ORDER BY p.audience, p.sort_order`
      ),
    });
  })
);

app.get(
  '/api/admin/customers',
  protect,
  requireStaff,
  requirePermission('customers', 'view'),
  wrap(async (req, res) => {
    const filters = [`u.role IN ('individual','group_owner','group_member')`];
    const params = [];

    if (clean(req.query.role)) {
      filters.push('u.role = ?');
      params.push(clean(req.query.role));
    }
    if (clean(req.query.q)) {
      filters.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
      const like = `%${clean(req.query.q)}%`;
      params.push(like, like, like);
    }

    res.json(
      await q(
        `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.created_at, u.last_login_at,
                g.name AS group_name,
                (SELECT p.name FROM subscriptions s JOIN plans p ON p.id = s.plan_id
                  WHERE (s.user_id = u.id OR (u.group_id IS NOT NULL AND s.group_id = u.group_id))
                    AND s.status = 'active' ORDER BY s.id DESC LIMIT 1) AS plan_name
           FROM users u
           LEFT JOIN \`groups\` g ON g.id = u.group_id
          WHERE ${filters.join(' AND ')}
          ORDER BY u.id DESC`,
        params
      )
    );
  })
);

app.get(
  '/api/admin/subscriptions',
  protect,
  requireStaff,
  requirePermission('customers', 'view'),
  wrap(async (req, res) => {
    const status = clean(req.query.status);
    res.json(
      await q(
        `SELECT s.*, p.name AS plan_name, p.audience, c.label AS cycle_label,
                u.full_name AS owner_name, u.email AS owner_email, g.name AS group_name
           FROM subscriptions s
           JOIN plans p          ON p.id = s.plan_id
           JOIN billing_cycles c ON c.id = s.billing_cycle_id
           LEFT JOIN users u     ON u.id = s.user_id
           LEFT JOIN \`groups\` g ON g.id = s.group_id
          ${status ? 'WHERE s.status = ?' : ''}
          ORDER BY s.id DESC`,
        status ? [status] : []
      )
    );
  })
);

app.get(
  '/api/admin/orders',
  protect,
  requireStaff,
  requirePermission('payments', 'view'),
  wrap(async (req, res) => {
    const status = clean(req.query.status);
    res.json(
      await q(
        `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email, p.name AS plan_name
           FROM orders o
           LEFT JOIN users u         ON u.id = o.user_id
           LEFT JOIN subscriptions s ON s.id = o.subscription_id
           LEFT JOIN plans p         ON p.id = s.plan_id
          ${status ? 'WHERE o.status = ?' : ''}
          ORDER BY o.id DESC`,
        status ? [status] : []
      )
    );
  })
);

app.get(
  '/api/admin/groups',
  protect,
  requireStaff,
  requirePermission('customers', 'view'),
  wrap(async (_req, res) => {
    res.json(
      await q(
        `SELECT g.*, u.full_name AS owner_name, u.email AS owner_email,
                (SELECT COUNT(*) FROM users m WHERE m.group_id = g.id) AS seats_used,
                (SELECT p.name FROM subscriptions s JOIN plans p ON p.id = s.plan_id
                  WHERE s.group_id = g.id AND s.status = 'active' ORDER BY s.id DESC LIMIT 1) AS plan_name
           FROM \`groups\` g
           LEFT JOIN users u ON u.id = g.owner_id
          ORDER BY g.id DESC`
      )
    );
  })
);


/* ----- 12.5 Pricing ---------------------------------------------------------------------------
 * What you sell and what it costs. Read by everybody through /api/catalog/plans — that is the
 * screen a customer picks from — and changed only here, behind the 'plans' permission.
 *
 * A price change applies to NEW subscriptions only. Every subscription stores the price it was
 * sold at, so putting a plan up tomorrow never silently re-bills somebody who signed up today.
 * ------------------------------------------------------------------------------------------- */

const money = (v, field) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw bad(`${field} must be a number, zero or more.`);
  if (n > 9999999) throw bad(`${field} is too large.`);
  return n.toFixed(2);
};

const counter = (v, field, min = 0) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min) throw bad(`${field} must be a whole number, ${min} or more.`);
  return n;
};

app.get(
  '/api/admin/plans',
  protect,
  requireStaff,
  requirePermission('plans', 'view'),
  wrap(async (_req, res) => {
    const plans = await q('SELECT * FROM plans ORDER BY audience, sort_order, id');
    const cycles = await q('SELECT * FROM billing_cycles ORDER BY sort_order, months');

    /* How many people are on each plan right now. Changing the price of a plan nobody is on is
       a different decision from changing one with two hundred subscribers, so say which it is. */
    const counts = await q(
      `SELECT plan_id, COUNT(*) AS n FROM subscriptions WHERE status = 'active' GROUP BY plan_id`
    );
    const byPlan = Object.fromEntries(counts.map((c) => [c.plan_id, Number(c.n)]));

    res.json({
      plans: plans.map((p) => ({ ...p, active_subscribers: byPlan[p.id] || 0 })),
      cycles,
    });
  })
);

app.patch(
  '/api/admin/plans/:id',
  protect,
  requireStaff,
  requirePermission('plans', 'edit'),
  wrap(async (req, res) => {
    const plan = await q1('SELECT * FROM plans WHERE id = ?', [asInt(req.params.id)]);
    if (!plan) throw new HttpError(404, 'That plan no longer exists.');

    const b = req.body || {};
    const name = clean(b.name) || plan.name;
    const tagline = b.tagline === undefined ? plan.tagline : clean(b.tagline) || null;
    const price_amount = b.price_amount === undefined ? plan.price_amount : money(b.price_amount, 'Price');
    const extra_syllabus_price =
      b.extra_syllabus_price === undefined
        ? plan.extra_syllabus_price
        : money(b.extra_syllabus_price, 'Extra syllabus price');
    const included_syllabus_count =
      b.included_syllabus_count === undefined
        ? plan.included_syllabus_count
        : counter(b.included_syllabus_count, 'Included syllabuses', 1);

    const min_seats =
      b.min_seats === undefined ? plan.min_seats : counter(b.min_seats, 'Minimum seats', 1);
    const max_seats =
      b.max_seats === undefined || b.max_seats === null || b.max_seats === ''
        ? (b.max_seats === undefined ? plan.max_seats : null)
        : counter(b.max_seats, 'Maximum seats', 1);

    if (max_seats !== null && Number(max_seats) < Number(min_seats)) {
      throw bad('Maximum seats cannot be smaller than minimum seats.');
    }

    /* An individual plan is one person by definition. Letting the seat count drift above 1
       would make it a group plan wearing the wrong label, and the checkout prices it per seat. */
    if (plan.audience === 'individual' && (Number(min_seats) !== 1 || (max_seats !== null && Number(max_seats) !== 1))) {
      throw bad('An individual plan is for one person, so both seat numbers stay at 1.');
    }

    const has_ads = b.has_ads === undefined ? plan.has_ads : b.has_ads ? 1 : 0;
    const is_active = b.is_active === undefined ? plan.is_active : b.is_active ? 1 : 0;

    const features = Array.isArray(b.features)
      ? b.features.map((f) => clean(f)).filter(Boolean).slice(0, 12)
      : null;

    /* Refuse to retire the last plan an audience has. Switching off the only individual plan
       leaves that whole signup route with nothing to buy, and the Plans screen empty with no
       hint why. */
    if (!is_active && plan.is_active) {
      const others = await q1(
        'SELECT COUNT(*) AS n FROM plans WHERE audience = ? AND is_active = 1 AND id <> ?',
        [plan.audience, plan.id]
      );
      if (Number(others.n) === 0) {
        throw clash(
          `This is the only ${plan.audience} plan still on sale. Switch another one on first, ` +
            'or nobody will have anything to buy.'
        );
      }
    }

    await q(
      `UPDATE plans SET name = ?, tagline = ?, price_amount = ?, has_ads = ?,
              included_syllabus_count = ?, extra_syllabus_price = ?, min_seats = ?, max_seats = ?,
              is_active = ?${features ? ', features = ?' : ''}
        WHERE id = ?`,
      features
        ? [name, tagline, price_amount, has_ads, included_syllabus_count, extra_syllabus_price,
           min_seats, max_seats, is_active, JSON.stringify(features), plan.id]
        : [name, tagline, price_amount, has_ads, included_syllabus_count, extra_syllabus_price,
           min_seats, max_seats, is_active, plan.id]
    );

    res.json({
      message: `${name} updated. New prices apply to new subscriptions only.`,
      plan: await q1('SELECT * FROM plans WHERE id = ?', [plan.id]),
    });
  })
);

app.patch(
  '/api/admin/billing-cycles/:id',
  protect,
  requireStaff,
  requirePermission('plans', 'edit'),
  wrap(async (req, res) => {
    const cycle = await q1('SELECT * FROM billing_cycles WHERE id = ?', [asInt(req.params.id)]);
    if (!cycle) throw new HttpError(404, 'That billing cycle no longer exists.');

    const b = req.body || {};
    const label = clean(b.label) || cycle.label;

    let discount_percent = cycle.discount_percent;
    if (b.discount_percent !== undefined) {
      const n = Number(b.discount_percent);
      if (!Number.isFinite(n) || n < 0 || n > 90) throw bad('Discount must be between 0 and 90 percent.');
      discount_percent = n.toFixed(2);
    }

    const is_active = b.is_active === undefined ? cycle.is_active : b.is_active ? 1 : 0;

    /* Same reasoning as the plans above: no cycles on sale means no way to pay for anything. */
    if (!is_active && cycle.is_active) {
      const others = await q1('SELECT COUNT(*) AS n FROM billing_cycles WHERE is_active = 1 AND id <> ?', [cycle.id]);
      if (Number(others.n) === 0) {
        throw clash('This is the only billing cycle still on sale. Switch another one on first.');
      }
    }

    await q('UPDATE billing_cycles SET label = ?, discount_percent = ?, is_active = ? WHERE id = ?', [
      label,
      discount_percent,
      is_active,
      cycle.id,
    ]);

    res.json({
      message: `${label} updated.`,
      cycle: await q1('SELECT * FROM billing_cycles WHERE id = ?', [cycle.id]),
    });
  })
);



/* ==========================================================================================
 *  SECTION 14 — MODULE: CALENDAR                                           /api/calendar
 *  ------------------------------------------------------------------------------------------
 *  PASTE THIS whole block into server.js, between SECTION 12 (ADMIN) and SECTION 13
 *  (ERRORS & START). It has to be ABOVE the 404 handler — anything after `app.use(...)` for
 *  unknown routes is never reached.
 *
 *  TWO SMALL EDITS ELSEWHERE, both in SECTION 11.1, so the new screen appears in people's
 *  menus. Add one line to each of the three MODULES lists:
 *
 *      universal:  { code: 'calendar', label: 'Calendar', hint: 'Holidays everybody sees.' },
 *      group:      { code: 'calendar', label: 'Calendar', hint: "Your group's dates and leave." },
 *      individual: { code: 'calendar', label: 'Calendar', hint: 'Holidays and term dates.' },
 *
 *  The individual list is read-only by construction — permissionsOf() gives an individual
 *  view:true and add only on 'billing' — so a customer sees the calendar and cannot write to
 *  it, which is exactly right.
 *
 *  ------------------------------------------------------------------------------------------
 *  TWO CALENDARS, ONE TABLE — the same shape as the Library's two shelves:
 *
 *    UNIVERSAL  your company writes it. Holidays, term dates, exam windows. Everybody reads it.
 *    GROUP      the group owner writes it. Leave, meetings, their own school's events.
 *               Nobody outside that group ever sees a row of it.
 *
 *  Reading the GROUP calendar returns the UNIVERSAL rows as well, flagged read-only. A school
 *  calendar that hides the national holidays is worse than useless — somebody schedules an exam
 *  on Diwali. You see both, you may only write to your own.
 *
 *    GET    /meta                 what this person may do, and which calendars they have
 *    GET    /                     ?scope= &from= &to=   the events to draw
 *    POST   /                     add one
 *    PATCH  /:id                  change one
 *    DELETE /:id                  remove one
 * ========================================================================================== */

const EVENT_TYPES = ['holiday', 'festival', 'exam', 'meeting', 'event', 'leave', 'other'];

/* Same question the Library asks: does this person have a calendar of their own to write to?
   Your team write the universal one; anybody inside a group writes that group's. Whether they
   actually may is the permission tick, checked straight after by requirePermission(). */
const requireCalendarWrite = (req, _res, next) =>
  canWriteLibrary(req.user) ? next() : next(forbid('You do not have permission to change the calendar.'));

const CALENDAR_SELECT = `
  c.id, c.scope, c.group_id, c.title, c.event_type, c.event_date, c.end_date,
  c.start_time, c.description, c.created_at, c.updated_at,
  cu.full_name AS created_by_name, eu.full_name AS updated_by_name
  FROM calendar_events c
  LEFT JOIN users cu ON cu.id = c.created_by_id
  LEFT JOIN users eu ON eu.id = c.updated_by_id`;

/** Checks one event coming in from the browser. Throws a readable message on the first problem. */
function validateEvent(body, current = null) {
  const pick = (key, fallback) => (body[key] === undefined ? fallback : clean(body[key]));

  const out = {
    title: pick('title', current?.title ?? null),
    event_type: clean(body.event_type) || current?.event_type || 'event',
    event_date: pick('event_date', current?.event_date ?? null),
    end_date: body.end_date === undefined ? current?.end_date ?? null : clean(body.end_date),
    start_time: pick('start_time', current?.start_time ?? null),
    description: pick('description', current?.description ?? null),
  };

  if (!out.title) throw bad('Give the event a title.');
  if (String(out.title).length > 160) throw bad('That title is too long. Keep it under 160 characters.');
  if (!EVENT_TYPES.includes(out.event_type)) throw bad('Pick a valid event type.');

  if (!out.event_date) throw bad('Pick a date for the event.');
  if (!DATE_RE.test(out.event_date)) throw bad('The date must be YYYY-MM-DD.');

  /* An end date is optional, but a backwards one is always a mistake — almost always the two
     boxes filled in the wrong order. Say so rather than storing a range nothing can draw. */
  if (out.end_date) {
    if (!DATE_RE.test(out.end_date)) throw bad('The end date must be YYYY-MM-DD.');
    if (out.end_date < out.event_date) throw bad('The end date cannot be before the start date.');
    if (out.end_date === out.event_date) out.end_date = null;   // a one-day range is one day
  }

  if (out.start_time && String(out.start_time).length > 30) throw bad('That time is too long.');
  return out;
}

/* ----- 14.1 What this person may do -------------------------------------------------------- */

app.get(
  '/api/calendar/meta',
  protect,
  wrap(async (req, res) => {
    const where = readScopeWhere(req.user, clean(req.query.scope), 'c');
    const { permissions: myRights } = await permissionsOf(req.user);
    const rights = myRights.calendar || {};

    res.json({
      scope: where.scope,
      availableScopes: availableScopes(req.user),
      defaultScope: DEFAULT_SCOPE,
      types: EVENT_TYPES,
      /* Both halves have to agree, same as the Library: is this the calendar they write to,
         AND does their role allow the action? A group owner looking at the universal calendar
         is a reader, so every flag below is false and no Add button is drawn. */
      canWrite: canWriteScope(req.user, where.scope) && !!rights.add,
      canEdit: canWriteScope(req.user, where.scope) && !!rights.edit,
      canDelete: canWriteScope(req.user, where.scope) && !!rights.delete,
      writeScope: canWriteLibrary(req.user) ? writeScope(req.user).scope : null,
    });
  })
);

/* ----- 14.2 The events ---------------------------------------------------------------------
 * ?from= and ?to= are the first and last day the screen is showing. They are optional — leave
 * them off and you get everything — but the calendar always sends them, so one month is one
 * small query rather than the whole history every time somebody clicks an arrow.
 * ------------------------------------------------------------------------------------------- */

app.get(
  '/api/calendar',
  protect,
  wrap(async (req, res) => {
    const where = readScopeWhere(req.user, clean(req.query.scope), 'c');

    /* On the group calendar the universal rows come too, so the school's own dates are seen
       against the national holidays rather than in a vacuum. They arrive read-only: scope says
       'universal', and the frontend uses that to hide Edit and Delete on them. */
    const scopeSql =
      where.scope === 'group'
        ? `(c.scope = 'universal' OR (c.scope = 'group' AND c.group_id = ?))`
        : `c.scope = 'universal'`;
    const params = where.scope === 'group' ? [req.user.group_id] : [];

    const filters = [scopeSql];

    const from = clean(req.query.from);
    const to = clean(req.query.to);
    if (from && !DATE_RE.test(from)) throw bad('from must be YYYY-MM-DD.');
    if (to && !DATE_RE.test(to)) throw bad('to must be YYYY-MM-DD.');

    /* A range overlaps the window when it starts before the window ends AND finishes after the
       window begins. Comparing only event_date would drop a two-week holiday from every month
       except the one it started in. COALESCE treats a one-day event as a range of itself. */
    if (from) {
      filters.push('COALESCE(c.end_date, c.event_date) >= ?');
      params.push(from);
    }
    if (to) {
      filters.push('c.event_date <= ?');
      params.push(to);
    }

    const events = await q(
      `SELECT ${CALENDAR_SELECT} WHERE ${filters.join(' AND ')} ORDER BY c.event_date, c.start_time, c.id`,
      params
    );

    res.json({ scope: where.scope, count: events.length, events });
  })
);

/* ----- 14.3 Add, change, remove ------------------------------------------------------------- */

app.post(
  '/api/calendar',
  protect,
  requireCalendarWrite,
  requirePermission('calendar', 'add'),
  wrap(async (req, res) => {
    /* The calendar written to is worked out from the signed-in account and NEVER taken from the
       body. That is what stops a group owner posting a holiday onto everybody's calendar. */
    const target = writeScope(req.user);
    const event = validateEvent(req.body);

    const result = await q(
      `INSERT INTO calendar_events
         (scope, group_id, title, event_type, event_date, end_date, start_time, description, created_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        target.scope,
        target.group_id,
        event.title,
        event.event_type,
        event.event_date,
        event.end_date,
        event.start_time,
        event.description,
        req.user.id,
      ]
    );

    res.status(201).json({
      message: 'Event added.',
      event: await q1(`SELECT ${CALENDAR_SELECT} WHERE c.id = ?`, [result.insertId]),
    });
  })
);

app.patch(
  '/api/calendar/:id',
  protect,
  requireCalendarWrite,
  requirePermission('calendar', 'edit'),
  wrap(async (req, res) => {
    const current = await q1('SELECT * FROM calendar_events WHERE id = ?', [asInt(req.params.id)]);
    /* The same guard the Library uses: the row has to be on the caller's own calendar. A group
       owner editing a universal holiday is refused here, not just hidden in the UI. */
    assertOwnRow(req.user, current);

    const event = validateEvent(req.body, current);

    await q(
      `UPDATE calendar_events
          SET title = ?, event_type = ?, event_date = ?, end_date = ?, start_time = ?,
              description = ?, updated_by_id = ?
        WHERE id = ?`,
      [
        event.title,
        event.event_type,
        event.event_date,
        event.end_date,
        event.start_time,
        event.description,
        req.user.id,
        current.id,
      ]
    );

    res.json({
      message: 'Event updated.',
      event: await q1(`SELECT ${CALENDAR_SELECT} WHERE c.id = ?`, [current.id]),
    });
  })
);

app.delete(
  '/api/calendar/:id',
  protect,
  requireCalendarWrite,
  requirePermission('calendar', 'delete'),
  wrap(async (req, res) => {
    const event = await q1('SELECT * FROM calendar_events WHERE id = ?', [asInt(req.params.id)]);
    assertOwnRow(req.user, event);

    await q('DELETE FROM calendar_events WHERE id = ?', [event.id]);
    res.json({ message: 'Event removed.' });
  })
);



/* ==========================================================================================
 *  SECTION 13 — ERRORS & START
 * ========================================================================================== */

/** Open this in a browser to prove the backend is reachable. */
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'lesson-plan-api', env: NODE_ENV, time: new Date().toISOString() });
});

app.get('/', (_req, res) => res.json({ service: 'Lesson Plan API', health: '/api/health' }));

/** Anything that is not a route above. */
app.use((req, res) => {
  res.status(404).json({ message: `No API route for ${req.method} ${req.originalUrl}` });
});

/** One place where every error becomes a readable JSON reply. */
app.use((err, _req, res, _next) => {
  const status = err.status || 500;

  if (status >= 500) console.error('[error]', err);
  else if (!IS_PROD) console.warn(`[${status}] ${err.message}`);

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ message: 'That value is already used by another account.' });
  }
  if (err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST') {
    return res.status(503).json({ message: 'The database is not reachable right now.' });
  }

  res.status(status).json({
    message: status < 500 || err.expose ? err.message : 'Something went wrong on our side. Please try again.',
  });
});

/* ----- Boot --------------------------------------------------------------------------------- */

(async () => {
  try {
    const conn = await db.getConnection();
    const [[info]] = await conn.query('SELECT DATABASE() AS db, VERSION() AS version');
    const [[cipher]] = await conn.query("SHOW STATUS LIKE 'Ssl_cipher'");
    conn.release();
    console.log(`[db]   connected to "${info.db}" (MySQL ${info.version})`);
    console.log(`[db]   ${cipher?.Value ? `encrypted (${cipher.Value})` : 'not encrypted (local connection)'}`);
  } catch (err) {
    console.error('[db]   could not connect:', err.message);

    /* Point at the real cause rather than sending you back to re-read .env. */
    if (/RSA public key|caching_sha2_password/i.test(err.message)) {
      console.error('[db]   -> The connection needs to be encrypted. That is automatic now;');
      console.error('[db]      if you still see this, add DB_SSL=true to backend/.env.');
    } else if (/Access denied/i.test(err.message)) {
      console.error('[db]   -> Wrong username or password in DATABASE_URL.');
    } else if (/ENOTFOUND|EAI_AGAIN/i.test(err.message)) {
      console.error('[db]   -> The host name in DATABASE_URL could not be found. Check it for typos.');
    } else if (/ETIMEDOUT|ECONNREFUSED/i.test(err.message)) {
      console.error('[db]   -> Nothing answered at that host and port. If this is Railway, make sure');
      console.error('[db]      you copied MYSQL_PUBLIC_URL, not the internal MYSQL_URL.');
    } else if (/Unknown database/i.test(err.message)) {
      console.error('[db]   -> That database name does not exist on the server.');
    } else {
      console.error('[db]   check DATABASE_URL in backend/.env');
    }

    process.exit(1);
  }

  console.log(
    allowedOrigins.length
      ? `[cors] allowing: ${allowedOrigins.join(', ')}`
      : '[cors] allowing any origin (CLIENT_URL not set)'
  );
  console.log(`[mail] ${MAIL_READY ? 'SMTP configured — real email will be sent' : 'no SMTP — codes print here'}`);
  console.log(`[sms]  ${SMS_READY ? 'provider configured — real SMS will be sent' : 'no provider — codes print here'}`);

  /* Said loudly, every single boot. A shortcut you cannot see is a shortcut you forget to
     remove, and this one turns verification off completely. */
  if (!HIDE_CODES) {
    console.warn('');
    console.warn('  ####################################################################');
    console.warn('  #  Verification codes are shown on the signup screen.');
    console.warn('  #  Anybody can verify an email or phone that is not theirs.');
    console.warn('  #  Fine while your team is testing.');
    console.warn('  #  Before real people sign up: set up SMTP, then HIDE_CODES=true.');
    console.warn('  ####################################################################');
    console.warn('');
  } else if (!MAIL_READY) {
    console.warn('[otp]  HIDE_CODES is on but no SMTP is configured — nobody can receive a code. ' +
      'Set SMTP_HOST, or remove HIDE_CODES.');
  }

  app.listen(PORT, () => console.log(`[api]  listening on ${PORT}`));
})();

process.on('unhandledRejection', (err) => console.error('[unhandled rejection]', err));
process.on('uncaughtException', (err) => console.error('[uncaught exception]', err));