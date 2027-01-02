const express = require('express');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const { requireAuth } = require('../middleware/auth');
const { isAdmin } = require('../lib/admins');
const { live } = require('../lib/sellers');
const { sendMail } = require('../lib/mailer');

const router = express.Router();
router.use(requireAuth, async (req, res, next) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!isAdmin(user)) return res.status(403).json({ error: 'You do not have permission' });
  next();
});

// Everyone with an organizer account, those waiting first.
router.get('/sellers', async (req, res) => {
  const users = await prisma.user.findMany({
    where: { role: 'ORGANIZER' },
    orderBy: { createdAt: 'desc' },
    include: { eventsOrganized: { select: { title: true } } },
  });
  const sellers = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerified: !!u.emailVerifiedAt,
    joinedAt: u.createdAt,
    approved: !!u.sellerApprovedAt,
    bank: u.subaccountCode ? `${u.accountName}, ${u.bankName}, ending ${u.accountLast4}` : null,
    events: u.eventsOrganized.map((e) => e.title),
  }));
  sellers.sort((a, b) => a.approved - b.approved);
  res.json({ live: live(), sellers });
});

router.post('/sellers/:id/approve', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user || user.role !== 'ORGANIZER') return res.status(404).json({ error: 'Seller not found' });
  if (!user.emailVerifiedAt) return res.status(400).json({ error: 'They have not verified their email yet.' });

  await prisma.user.update({ where: { id: user.id }, data: { sellerApprovedAt: new Date() } });
  sendMail({
    to: user.email,
    subject: 'You can now sell tickets on Raymond Ticketing',
    html: '<p>Your seller account has been approved. You can now publish events and sell tickets.</p>',
    text: 'Your seller account has been approved. You can now publish events and sell tickets.',
  }).catch((err) => console.error('Approval email failed:', err.message));
  res.json({ ok: true });
});

// Removing approval stops new sales. Tickets already bought keep working.
router.post('/sellers/:id/remove', async (req, res) => {
  const { count } = await prisma.user.updateMany({
    where: { id: req.params.id, role: 'ORGANIZER' },
    data: { sellerApprovedAt: null },
  });
  if (!count) return res.status(404).json({ error: 'Seller not found' });
  res.json({ ok: true });
});

// See the current fee settings.
router.get('/fees', async (req, res) => {
  const settings = await prisma.feeSettings.findUnique({ where: { id: 1 } });
  const tiers = await prisma.feeTier.findMany({ orderBy: { upToKobo: 'asc' } });
  res.json({ percent: settings ? settings.percent : 5, tiers });
});

// Change the percentage fee.
router.put('/fees/percent', async (req, res) => {
  const parsed = z.object({ percent: z.number().min(0).max(30) }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Percent must be a number from 0 to 30' });
  }
  const settings = await prisma.feeSettings.upsert({
    where: { id: 1 },
    update: { percent: parsed.data.percent },
    create: { id: 1, percent: parsed.data.percent },
  });
  res.json({ percent: settings.percent });
});

// Replace all price-range tiers in one go.
const tiersSchema = z.object({
  tiers: z
    .array(
      z.object({
        upToKobo: z.number().int().min(1),
        feeKobo: z.number().int().min(0),
      })
    )
    .min(1)
    .max(30),
});

router.put('/fees/tiers', async (req, res) => {
  const parsed = tiersSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid tiers', details: parsed.error.issues });
  }
  const ups = parsed.data.tiers.map((t) => t.upToKobo);
  if (new Set(ups).size !== ups.length) {
    return res.status(400).json({ error: 'Each tier needs a different upToKobo' });
  }

  await prisma.$transaction([
    prisma.feeTier.deleteMany(),
    prisma.feeTier.createMany({ data: parsed.data.tiers }),
  ]);
  const tiers = await prisma.feeTier.findMany({ orderBy: { upToKobo: 'asc' } });
  res.json({ tiers });
});

// Choose the fee method for one event.
router.patch('/events/:id/fee-method', async (req, res) => {
  const parsed = z.object({ feeMethod: z.enum(['PERCENTAGE', 'FIXED_TIERS']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid fee method' });

  const event = await prisma.event.findUnique({ where: { id: req.params.id } });
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const updated = await prisma.event.update({
    where: { id: event.id },
    data: { feeMethod: parsed.data.feeMethod },
  });
  res.json({ id: updated.id, title: updated.title, feeMethod: updated.feeMethod });
});

module.exports = router;
