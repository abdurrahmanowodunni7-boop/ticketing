const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const { requireAuth } = require('../middleware/auth');
const { isAdmin } = require('../lib/admins');
const { loginLimiter, forgotLimiter, resetLimiter } = require('../lib/limits');
const { issueCode, checkCode, sendCodeEmail } = require('../lib/codes');
const { readStaffLink } = require('../lib/stafflink');
const { readGoogleToken } = require('../lib/google');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100),
  phone: z.string().trim().max(20).optional(),
  role: z.enum(['CUSTOMER', 'ORGANIZER']).default('CUSTOMER'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/) });
const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email() });
const resetSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  code: z.string().trim().regex(/^\d{6}$/),
  password: z.string().min(8).max(100),
});

function signToken(user) {
  return jwt.sign({ role: user.role, v: user.tokenVersion }, process.env.JWT_SECRET, {
    subject: user.id,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    emailVerified: !!user.emailVerifiedAt,
    isAdmin: isAdmin(user), // only decides whether the Admin link is shown
  };
}

// Makes and emails a code. Runs in the background so a slow mail server never slows the page.
async function sendCode(user, purpose) {
  const r = await issueCode(user.id, purpose);
  if (r.tooSoon) return r;
  try {
    await sendCodeEmail(user, purpose, r.code);
  } catch (err) {
    console.error('Code email failed:', err.message);
  }
  return { sent: true };
}

// Sign up or log in with Google.
router.post('/google', async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Google sign in is not set up yet' });
  const role = req.body && req.body.role === 'ORGANIZER' ? 'ORGANIZER' : req.body && req.body.role === 'CUSTOMER' ? 'CUSTOMER' : null;

  let google;
  try {
    google = await readGoogleToken(req.body && req.body.credential);
  } catch (err) {
    console.error('Google sign in failed:', err.message);
    return res.status(502).json({ error: 'Could not reach Google. Try again.' });
  }
  if (!google) return res.status(401).json({ error: 'Google sign in did not work. Try again.' });

  // Nobody knows this password. "Forgot password" can set a real one later.
  const unusablePassword = () => bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);

  let user = await prisma.user.findUnique({ where: { email: google.email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: google.name,
        email: google.email,
        passwordHash: await unusablePassword(),
        role: role || 'CUSTOMER',
        emailVerifiedAt: new Date(),
      },
    });
  } else {
    if (!google.owns || user.role === 'SCANNER' || user.role === 'ADMIN') {
      return res.status(403).json({ error: 'Log in to this account with its email and password.' });
    }
    if (role === 'ORGANIZER' && user.role === 'CUSTOMER') {
      // One account can both buy and organize.
      user = await prisma.user.update({ where: { id: user.id }, data: { role: 'ORGANIZER' } });
    }
    if (!user.emailVerifiedAt) {
      // Whoever made this account never proved the email was theirs, so their password goes.
      user = await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date(), passwordHash: await unusablePassword(), tokenVersion: { increment: 1 } },
      });
    }
  }
  res.json({ user: publicUser(user), token: signToken(user) });
});

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
  }
  const { name, email, password, phone, role } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({
      error: role === 'ORGANIZER'
        ? 'You already have an account with this email. Log in, then tap Create Event.'
        : 'Email already registered',
    });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { name, email, passwordHash, phone, role },
  });

  sendCode(user, 'VERIFY_EMAIL').catch((err) => console.error('Code failed:', err.message));

  res.status(201).json({ user: publicUser(user), token: signToken(user) });
});

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input' });
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) {
    return res.status(401).json({ error: 'Incorrect email or password' });
  }

  res.json({ user: publicUser(user), token: signToken(user) });
});

// Door staff open their personal link and are logged in, for that one event only.
router.post('/staff-link', async (req, res) => {
  const id = readStaffLink(req.body && req.body.token);
  const assignment = id
    ? await prisma.scannerAssignment.findUnique({ where: { id }, include: { scanner: true } })
    : null;
  if (!assignment || assignment.scanner.role !== 'SCANNER') {
    return res.status(401).json({ error: 'This link no longer works. Ask your organizer for a new one.' });
  }
  const token = jwt.sign({ role: 'SCANNER', evt: assignment.eventId, v: assignment.scanner.tokenVersion }, process.env.JWT_SECRET, {
    subject: assignment.scannerId,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  res.json({ user: publicUser(assignment.scanner), token });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: publicUser(user) });
});

// A buyer starts organizing with the same account. Payout and seller approval still apply.
router.post('/become-organizer', requireAuth, async (req, res) => {
  await prisma.user.updateMany({ where: { id: req.user.id, role: 'CUSTOMER' }, data: { role: 'ORGANIZER' } });
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (user.role !== 'ORGANIZER' && user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'This account cannot organize events' });
  }
  res.json({ user: publicUser(user) });
});

// End every session of this account, on all devices.
router.post('/logout-all', requireAuth, async (req, res) => {
  await prisma.user.update({ where: { id: req.user.id }, data: { tokenVersion: { increment: 1 } } });
  res.json({ ok: true });
});

// ---------- Verify email ----------

router.post('/resend-code', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.emailVerifiedAt) return res.json({ verified: true });

  const r = await issueCode(user.id, 'VERIFY_EMAIL');
  if (r.tooSoon) {
    return res.status(429).json({ error: `Please wait ${r.waitSeconds} seconds before asking for a new code.` });
  }
  sendCodeEmail(user, 'VERIFY_EMAIL', r.code).catch((err) => console.error('Code email failed:', err.message));
  res.json({ sent: true });
});

router.post('/verify-email', requireAuth, async (req, res) => {
  const parsed = codeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter the 6-digit code.' });

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.emailVerifiedAt) return res.json({ user: publicUser(user) });

  const ok = await checkCode(user.id, 'VERIFY_EMAIL', parsed.data.code);
  if (!ok) return res.status(400).json({ error: 'That code is wrong or has expired.' });

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });
  res.json({ user: publicUser(updated) });
});

// ---------- Forgot password ----------

router.post('/forgot-password', forgotLimiter, async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email.' });

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (user) sendCode(user, 'RESET_PASSWORD').catch((err) => console.error('Code failed:', err.message));

  // The same answer whether or not the account exists, so nobody can check who is registered.
  res.json({ ok: true, message: 'If that email has an account, a code is on its way.' });
});

router.post('/reset-password', resetLimiter, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter the 6-digit code and a password of at least 8 characters.' });
  }
  const { email, code, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  const ok = user && (await checkCode(user.id, 'RESET_PASSWORD', code));
  if (!ok) return res.status(400).json({ error: 'That code is wrong or has expired.' });

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(password, 12),
      tokenVersion: { increment: 1 }, // logs out every phone and browser
      // They received a code at this address, so it is proven theirs.
      emailVerifiedAt: user.emailVerifiedAt || new Date(),
    },
  });
  res.json({ ok: true });
});

module.exports = router;