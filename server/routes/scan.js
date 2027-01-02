const crypto = require('crypto');
const express = require('express');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { typedPrefix } = require('../lib/shortcode');

const router = express.Router();

// A repeat scan inside this time does not use up a re-entry.
const REPEAT_SECONDS = 10;

const scanSchema = z.object({
  eventId: z.string().min(1),
  token: z.string().trim().min(10).max(200),
});

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Can this user scan at this event?
async function canScan(user, event) {
  if (user.eventId && user.eventId !== event.id) return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'ORGANIZER') return event.organizerId === user.id;
  if (user.role === 'SCANNER') {
    const a = await prisma.scannerAssignment.findUnique({
      where: { eventId_scannerId: { eventId: event.id, scannerId: user.id } },
    });
    return !!a;
  }
  return false;
}

// Events this person is allowed to scan.
router.get('/events', requireAuth, requireRole('SCANNER', 'ORGANIZER', 'ADMIN'), async (req, res) => {
  const select = { id: true, title: true, startsAt: true };
  let events;
  if (req.user.role === 'ADMIN') {
    events = await prisma.event.findMany({ select, orderBy: { startsAt: 'desc' } });
  } else if (req.user.role === 'ORGANIZER') {
    events = await prisma.event.findMany({
      where: { organizerId: req.user.id },
      select,
      orderBy: { startsAt: 'desc' },
    });
  } else {
    events = await prisma.event.findMany({
      where: {
        ...(req.user.eventId ? { id: req.user.eventId } : {}),
        scannerAssignments: { some: { scannerId: req.user.id } },
      },
      select,
      orderBy: { startsAt: 'desc' },
    });
  }
  res.json({ events });
});

router.post('/', requireAuth, requireRole('SCANNER', 'ORGANIZER', 'ADMIN'), async (req, res) => {
  const parsed = scanSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const { eventId, token } = parsed.data;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (!(await canScan(req.user, event))) {
    return res.status(403).json({ error: 'You are not allowed to scan at this event' });
  }

  async function log(ticketId, result) {
    await prisma.scanLog.create({
      data: { ticketId, eventId, scannerId: req.user.id, result },
    });
  }

  // Either the full code from the QR, or the short one typed by hand.
  const include = { ticketType: { select: { name: true } } };
  const prefix = typedPrefix(token);
  let ticket;
  if (prefix) {
    const found = await prisma.ticket.findMany({ where: { qrTokenHash: { startsWith: prefix } }, include, take: 2 });
    ticket = found.length === 1 ? found[0] : null;
  } else {
    ticket = await prisma.ticket.findUnique({ where: { qrTokenHash: hashToken(token) }, include });
  }

  if (!ticket) {
    await log(null, 'INVALID');
    return res.json({ ok: false, result: 'INVALID', message: 'Ticket not recognised' });
  }

  const info = { attendeeName: ticket.attendeeName, type: ticket.ticketType.name };

  if (ticket.eventId !== eventId) {
    await log(ticket.id, 'WRONG_EVENT');
    return res.json({ ok: false, result: 'WRONG_EVENT', message: 'Ticket is for a different event', ...info });
  }

  if (ticket.status !== 'VALID') {
    await log(ticket.id, 'CANCELLED');
    return res.json({ ok: false, result: 'CANCELLED', message: 'Ticket is cancelled or refunded', ...info });
  }

  // Lock the ticket so two scanners take turns, then decide.
  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Ticket" WHERE id = ${ticket.id} FOR UPDATE`;
    const current = await tx.ticket.findUnique({ where: { id: ticket.id } });
    const now = new Date();

    const done = async (ok, result, message, saved = result) => {
      await tx.scanLog.create({
        data: { ticketId: ticket.id, eventId, scannerId: req.user.id, result: saved },
      });
      return { ok, result, message, firstAdmittedAt: current.firstAdmittedAt };
    };

    if (current.status !== 'VALID') return done(false, 'CANCELLED', 'Ticket is cancelled or refunded');

    if (!current.firstAdmittedAt) {
      await tx.ticket.update({ where: { id: ticket.id }, data: { firstAdmittedAt: now } });
      return done(true, 'ADMITTED', 'Entry allowed');
    }

    if (!event.reentryEnabled) {
      return done(false, 'ALREADY_USED', 'Ticket already used', 'ALREADY_INSIDE');
    }

    const recent = await tx.scanLog.findFirst({
      where: {
        ticketId: ticket.id,
        result: { in: ['ADMITTED', 'REENTRY_ALLOWED'] },
        scannedAt: { gt: new Date(now.getTime() - REPEAT_SECONDS * 1000) },
      },
    });
    if (recent) {
      return done(false, 'JUST_SCANNED', 'Scanned a moment ago. Do not admit a second person.', 'ALREADY_INSIDE');
    }

    if (current.reentryCount >= event.maxReentries) {
      return done(false, 'REENTRY_LIMIT_REACHED', 'No re-entries left');
    }

    const used = current.reentryCount + 1;
    await tx.ticket.update({ where: { id: ticket.id }, data: { reentryCount: used } });
    return done(true, 'REENTRY_ALLOWED', `Re-entry ${used} of ${event.maxReentries}. Check the wristband.`);
  });

  res.json({ ...outcome, ...info });
});

module.exports = router;