const express = require('express');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { sellerAllowed } = require('../lib/sellers');

const router = express.Router();

const eventSchema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().max(5000).optional(),
  venue: z.string().trim().min(2).max(200),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional(),
  reentryEnabled: z.boolean().default(false),
  maxReentries: z.number().int().min(0).max(20).default(2),
});

const ticketTypeSchema = z.object({
  name: z.string().trim().min(2).max(100),
  priceKobo: z.number().int().min(0),
  quantity: z.number().int().min(1).max(100000),
  saleStarts: z.coerce.date().optional(),
  saleEnds: z.coerce.date().optional(),
});

// Loads an event and checks the logged-in organizer owns it.
async function loadOwnedEvent(req, res) {
  const event = await prisma.event.findUnique({ where: { id: req.params.id } });
  if (!event) {
    res.status(404).json({ error: 'Event not found' });
    return null;
  }
  if (event.organizerId !== req.user.id && req.user.role !== 'ADMIN') {
    res.status(403).json({ error: 'This is not your event' });
    return null;
  }
  return event;
}

// ---------- Public ----------

router.get('/', async (req, res) => {
  const events = await prisma.event.findMany({
    where: { status: 'PUBLISHED', startsAt: { gte: new Date() } },
    orderBy: { startsAt: 'asc' },
    select: {
      id: true, title: true, venue: true, startsAt: true, endsAt: true,
      description: true, reentryEnabled: true,
      image: { select: { updatedAt: true } },
    },
  });
  res.json({
    events: events.map(({ image, ...e }) => ({ ...e, imageVersion: image ? image.updatedAt.getTime() : null })),
  });
});

router.get('/:id', async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    include: { ticketTypes: { orderBy: { priceKobo: 'asc' } }, image: { select: { updatedAt: true } } },
  });
  if (!event || event.status !== 'PUBLISHED') {
    return res.status(404).json({ error: 'Event not found' });
  }

  const sold = await prisma.ticket.groupBy({
    by: ['ticketTypeId'],
    where: { eventId: event.id, status: 'VALID' },
    _count: { _all: true },
  });
  const soldMap = Object.fromEntries(sold.map((s) => [s.ticketTypeId, s._count._all]));

  const ticketTypes = event.ticketTypes.map((t) => ({
    id: t.id,
    name: t.name,
    priceKobo: t.priceKobo,
    quantity: t.quantity,
    remaining: Math.max(0, t.quantity - (soldMap[t.id] || 0)),
    saleStarts: t.saleStarts,
    saleEnds: t.saleEnds,
  }));

  const { organizerId, image, ...publicEvent } = event;
  const imageVersion = image ? image.updatedAt.getTime() : null;
  res.json({ event: { ...publicEvent, imageVersion, ticketTypes } });
});

// The event's banner. The website is on another address, so browsers must be told it may show this.
router.get('/:id/image', async (req, res) => {
  const image = await prisma.eventImage.findUnique({ where: { eventId: req.params.id } });
  if (!image) return res.status(404).json({ error: 'No picture' });
  res.set({
    'Content-Type': 'image/jpeg',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    // The address changes when the picture does, so it is safe to keep for long.
    'Cache-Control': 'public, max-age=31536000',
  });
  res.send(Buffer.from(image.data));
});

// ---------- Organizer ----------

router.get('/mine/list', requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const events = await prisma.event.findMany({
    where: { organizerId: req.user.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ events });
});

router.post('/', requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
  }
  const event = await prisma.event.create({
    data: { ...parsed.data, organizerId: req.user.id },
  });
  res.status(201).json({ event });
});

router.patch('/:id', requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const existing = await loadOwnedEvent(req, res);
  if (!existing) return;

  const parsed = eventSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
  }
  const event = await prisma.event.update({
    where: { id: existing.id },
    data: parsed.data,
  });
  res.json({ event });
});

// The website shrinks the picture and sends it as a JPEG.
router.put(
  '/:id/image',
  requireAuth,
  requireRole('ORGANIZER', 'ADMIN'),
  express.raw({ type: 'image/jpeg', limit: '1mb' }),
  async (req, res) => {
    const existing = await loadOwnedEvent(req, res);
    if (!existing) return;

    const data = req.body;
    if (!Buffer.isBuffer(data) || data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) {
      return res.status(400).json({ error: 'That file is not a picture we can use' });
    }
    const image = await prisma.eventImage.upsert({
      where: { eventId: existing.id },
      update: { data },
      create: { eventId: existing.id, data },
      select: { updatedAt: true },
    });
    res.json({ imageVersion: image.updatedAt.getTime() });
  }
);

router.post('/:id/publish', requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const existing = await loadOwnedEvent(req, res);
  if (!existing) return;

    const organizer = await prisma.user.findUnique({ where: { id: existing.organizerId } });
  if (!organizer.emailVerifiedAt) {
    return res.status(403).json({ error: 'Verify your email before publishing.' });
  }
  if (!sellerAllowed(organizer)) {
    return res.status(403).json({ error: 'Your seller account is not approved yet. Contact us on WhatsApp to get approved.' });
  }
  if (!organizer.subaccountCode) {
    return res.status(400).json({ error: 'Set up your payout account before publishing.' });
  }
  const count = await prisma.ticketType.count({ where: { eventId: existing.id } });
  if (count === 0) {
    return res.status(400).json({ error: 'Add at least one ticket type before publishing' });
  }
  const event = await prisma.event.update({
    where: { id: existing.id },
    data: { status: 'PUBLISHED' },
  });
  res.json({ event });
});

router.post('/:id/unpublish', requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const existing = await loadOwnedEvent(req, res);
  if (!existing) return;

  const event = await prisma.event.update({
    where: { id: existing.id },
    data: { status: 'DRAFT' },
  });
  res.json({ event });
});

router.post('/:id/ticket-types', requireAuth, requireRole('ORGANIZER', 'ADMIN'), async (req, res) => {
  const existing = await loadOwnedEvent(req, res);
  if (!existing) return;

  const parsed = ticketTypeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
  }
  const ticketType = await prisma.ticketType.create({
    data: { ...parsed.data, eventId: existing.id },
  });
  res.status(201).json({ ticketType });
});

module.exports = router;