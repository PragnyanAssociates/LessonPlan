'use strict';

/* ==========================================================================================
 *  LESSON PLAN — BACKEND
 *  ------------------------------------------------------------------------------------------
 *  One file. Jump to a part by searching for its heading:
 *
 *    SECTION 1 — SETUP ................. packages, .env, express, CORS
 *    SECTION 2 — DATABASE .............. the MySQL pool and two tiny query helpers
 *    SECTION 3 — HELPERS ............... errors, input cleaning, passwords, tokens
 *    SECTION 4 — VERIFICATION CODES .... sending and checking the 6 digit codes
 *    SECTION 5 — MODULE: AUTH .......... /api/auth — sign up, sign in, who am I
 *    SECTION 6 — ERRORS & START ........ the error handler and the boot message
 *
 *  Right now this covers sign-up and sign-in only. Each new screen adds one more SECTION,
 *  so the file grows downwards and nothing you already understand moves.
 *
 *  PASSWORDS are stored as plain text for now, as you asked. Every spot that has to change
 *  is marked  // TODO(hash)  — there are four.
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
const GENDERS = ['male', 'female', 'other', 'prefer_not_to_say'];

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

const mayRevealCode = (channel) => {
  if (IS_PROD) return false;
  return channel === 'email' ? !MAIL_READY : !SMS_READY;
};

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
    res.json({ user: publicUser(req.user) });
  })
);


/* ==========================================================================================
 *  SECTION 6 — ERRORS & START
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
    message: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message,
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

  app.listen(PORT, () => console.log(`[api]  listening on ${PORT}`));
})();

process.on('unhandledRejection', (err) => console.error('[unhandled rejection]', err));
process.on('uncaughtException', (err) => console.error('[uncaught exception]', err));