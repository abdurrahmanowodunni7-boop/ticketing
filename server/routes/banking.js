const express = require('express');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { issueCode, checkCode, sendCodeEmail } = require('../lib/codes');
const { sendMail } = require('../lib/mailer');
const { payoutLimiter } = require('../lib/limits');

const router = express.Router();
const PAYSTACK_URL = 'https://api.paystack.co';

function psHeaders() {
  return {
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    'Content-Type': 'application/json',
  };
}

let bankCache = { at: 0, banks: [] };

// Nigerian banks, for a dropdown. Fetches every page and keeps the list for 6 hours.
router.get('/banks', requireAuth, async (req, res) => {
  if (bankCache.banks.length > 0 && Date.now() - bankCache.at < 6 * 60 * 60 * 1000) {
    return res.json({ banks: bankCache.banks });
  }
  try {
    let all = [];
    let next = null;
    for (let page = 0; page < 10; page++) {
      const url =
        `${PAYSTACK_URL}/bank?country=nigeria&perPage=100` +
        (next ? `&next=${encodeURIComponent(next)}` : '');
      const r = await fetch(url, { headers: psHeaders() });
      const d = await r.json();
      if (!r.ok || !d.status) {
        console.error('Bank list error:', r.status, d);
        if (page === 0) return res.status(502).json({ error: 'Could not load the bank list from Paystack.' });
        break;
      }
      all = all.concat(d.data);
      next = d.meta && d.meta.next;
      if (!next) break;
    }
    const seen = new Set();
    const banks = all
      .filter((b) => b.code && !seen.has(b.code) && seen.add(b.code))
      .map((b) => ({ name: b.name, code: b.code }))
      .sort((a, b) => a.name.localeCompare(b.name));
    bankCache = { at: Date.now(), banks };
    res.json({ banks });
  } catch (err) {
    console.error('Bank list failed:', err.message);
    res.status(502).json({ error: 'Could not reach Paystack. Check your internet connection and try again.' });
  }
});

// A payout account made with the test key does not exist once the live key is in use.
// Only a clear "not found" from Paystack counts, so an outage never unlocks a change.
async function savedAccountWorks(code) {
  if (!code) return false;
  try {
    const r = await fetch(`${PAYSTACK_URL}/subaccount/${encodeURIComponent(code)}`, { headers: psHeaders() });
    if (r.ok) return true;
    const d = await r.json().catch(() => ({}));
    return !(r.status === 404 || /not found/i.test(d.message || ''));
  } catch {
    return true;
  }
}

// Is payout set up?
router.get('/me', requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const u = await prisma.user.findUnique({ where: { id: req.user.id } });
  res.json({
    ready: await savedAccountWorks(u.subaccountCode),
    bankName: u.bankName,
    accountName: u.accountName,
    accountLast4: u.accountLast4,
  });
});

// A stolen login is not enough to redirect money: the owner's email must confirm it.
router.post('/code', payoutLimiter, requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const r = await issueCode(user.id, 'CONFIRM_PAYOUT');
  if (r.tooSoon) {
    return res.status(429).json({ error: `Please wait ${r.waitSeconds} seconds before asking for a new code.` });
  }
  sendCodeEmail(user, 'CONFIRM_PAYOUT', r.code).catch((err) => console.error('Code email failed:', err.message));
  res.json({ sent: true });
});

const schema = z.object({
  code: z.string({ error: 'Enter the code from your email' }).trim().regex(/^\d{6}$/),
  bankCode: z.string().trim().min(2).max(10),
  accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be 10 digits'),
});

// Organizer sets up their payout account.
router.post('/subaccount', payoutLimiter, requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Check the account number and the 6-digit code from your email.' });
  }
  const { bankCode, accountNumber, code } = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (await savedAccountWorks(user.subaccountCode)) {
    return res.status(409).json({ error: 'Payout account already set up' });
  }
  if (!(await checkCode(user.id, 'CONFIRM_PAYOUT', code))) {
    return res.status(400).json({ error: 'That code is wrong or has expired.' });
  }

  try {
    // 1. Check the account exists and get the real account holder name.
    const rr = await fetch(
      `${PAYSTACK_URL}/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`,
      { headers: psHeaders() }
    );
    const rd = await rr.json();
    if (!rr.ok || !rd.status) {
      console.error('Resolve error:', rd);
      return res.status(400).json({ error: 'Could not verify that bank account. Check the bank and the number.' });
    }

    // 2. Create the Paystack subaccount. We set the fee per payment instead.
    const sr = await fetch(`${PAYSTACK_URL}/subaccount`, {
      method: 'POST',
      headers: psHeaders(),
      body: JSON.stringify({
        business_name: user.name,
        settlement_bank: bankCode,
        account_number: accountNumber,
        percentage_charge: 0,
      }),
    });
    const sd = await sr.json();
    if (!sr.ok || !sd.status) {
      console.error('Subaccount error:', sd);
      return res.status(502).json({ error: 'Could not create the payout account. Please try again.' });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        subaccountCode: sd.data.subaccount_code,
        bankName: sd.data.settlement_bank,
        accountName: rd.data.account_name,
        accountLast4: accountNumber.slice(-4),
      },
    });
    sendMail({
      to: user.email,
      subject: 'Your payout account was set',
      html: `<p>A payout account ending <b>${accountNumber.slice(-4)}</b> was just added to your Raymond Ticketing account.</p><p>If this was not you, change your password now and contact us.</p>`,
      text: `A payout account ending ${accountNumber.slice(-4)} was just added to your Raymond Ticketing account. If this was not you, change your password now and contact us.`,
    }).catch((err) => console.error('Payout alert failed:', err.message));
    res.status(201).json({
      ready: true,
      bankName: updated.bankName,
      accountName: updated.accountName,
      accountLast4: updated.accountLast4,
    });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Could not reach Paystack' });
  }
});

module.exports = router;