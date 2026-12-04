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
      canWriteLibrary: canWriteLibrary(req.user),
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

/** Who may add and change books. Your team, and a group owner inside their own group. */
function canWriteLibrary(user) {
  return isStaff(user) || user?.role === 'group_owner';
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

    res.json({
      scope: where.scope,
      availableScopes: availableScopes(req.user),
      defaultScope: DEFAULT_SCOPE,
      /* where.scope, not req.query.scope — readScopeWhere() has already clamped an unknown or
         forbidden value back to the default, and the answer must describe the shelf actually
         being shown. */
      canWrite: canWriteScope(req.user, where.scope),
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

    const result = await q(
      `INSERT INTO users (full_name, email, phone, password, role, group_id, status)
       VALUES (?, ?, ?, ?, 'group_member', ?, 'active')`,
      [full_name, email, phone, password, group.id] // TODO(hash)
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
 *  SECTION 11 — MODULE: ADMIN                                                /api/admin
 *  ------------------------------------------------------------------------------------------
 *  The company owner's dashboard: how the business is doing, and the records behind it.
 *  Staff only. Nothing here can write inside a customer's group.
 *
 *    GET /overview        the numbers on the owner dashboard
 *    GET /customers       every paying account
 *    GET /subscriptions   who is on which plan
 *    GET /orders          every payment attempt
 *    GET /groups          the schools and teams
 * ========================================================================================== */

app.get(
  '/api/admin/overview',
  protect,
  requireStaff,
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


/* ==========================================================================================
 *  SECTION 12 — ERRORS & START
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