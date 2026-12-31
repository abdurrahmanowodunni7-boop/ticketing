const crypto = require('crypto');
const prisma = require('./prisma');
const { sendMail } = require('./mailer');

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;

function hashCode(userId, purpose, code) {
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update(`${userId}:${purpose}:${code}`)
    .digest('hex');
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Makes a fresh 6-digit code. If one was made under a minute ago, it makes none.
async function issueCode(userId, purpose) {
  const last = await prisma.emailCode.findFirst({
    where: { userId, purpose },
    orderBy: { createdAt: 'desc' },
  });
  if (last) {
    const age = (Date.now() - last.createdAt.getTime()) / 1000;
    if (age < RESEND_SECONDS) return { tooSoon: true, waitSeconds: Math.ceil(RESEND_SECONDS - age) };
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await prisma.emailCode.deleteMany({ where: { userId, purpose } });
  await prisma.emailCode.create({
    data: {
      userId,
      purpose,
      codeHash: hashCode(userId, purpose, code),
      expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000),
    },
  });
  return { code };
}

// True only for the right, unexpired, unused code. A code works once.
async function checkCode(userId, purpose, code) {
  const row = await prisma.emailCode.findFirst({
    where: { userId, purpose, usedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!row || row.expiresAt < new Date() || row.attempts >= MAX_ATTEMPTS) return false;

  const given = Buffer.from(hashCode(userId, purpose, String(code)), 'hex');
  const real = Buffer.from(row.codeHash, 'hex');
  const ok = given.length === real.length && crypto.timingSafeEqual(given, real);

  if (!ok) {
    await prisma.emailCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    return false;
  }
  const used = await prisma.emailCode.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return used.count === 1;
}

async function sendCodeEmail(user, purpose, code) {
  // While testing, the code is also printed in the backend terminal. This is off in production.
  if (process.env.NODE_ENV !== 'production') {
    console.log(`DEV ONLY: ${purpose} code for ${user.email} is ${code}`);
  }
  const [title, subject, intro] = {
    VERIFY_EMAIL: ['Verify your email', 'Your verification code', 'Use this code to verify your email address.'],
    RESET_PASSWORD: ['Reset your password', 'Your password reset code', 'Use this code to reset your password. If you did not ask for this, ignore this email and your password stays the same.'],
    CONFIRM_PAYOUT: ['Confirm your payout account', 'Your payout account code', 'Use this code to set the bank account your ticket money is paid into. If you did not ask for this, change your password now.'],
  }[purpose];

  await sendMail({
    to: user.email,
    toName: user.name,
    subject,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#111">
        <h2 style="color:#7c3aed">${title}</h2>
        <p>Hi ${esc(user.name)}, ${intro}</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:bold">${code}</p>
        <p style="font-size:13px;color:#555">This code expires in ${CODE_MINUTES} minutes. Never share it with anyone.</p>
      </div>`,
    text: `${intro} Your code is ${code}. It expires in ${CODE_MINUTES} minutes.`,
  });
}

module.exports = { issueCode, checkCode, sendCodeEmail };