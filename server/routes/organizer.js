const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('ORGANIZER', 'ADMIN'));

async function ownedEvent(req, res) {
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

// The organizer's own events, with ticket types and how many are sold.
router.get('/events', async (req, res) => {
  const events = await prisma.event.findMany({
    where: req.user.role === 'ADMIN' ? {} : { organizerId: req.user.id },
    orderBy: { createdAt: 'desc' },
    include: { ticketTypes: { orderBy: { priceKobo: 'asc' } }, image: { select: { updatedAt: true } } },
  });

  const rows = await prisma.ticket.groupBy({
    by: ['ticketTypeId'],
    where: { eventId: { in: events.map((e) => e.id) }, status: 'VALID' },
    _count: { _all: true },
  });
  const sold = Object.fromEntries(rows.map((r) => [r.ticketTypeId, r._count._all]));

  res.json({
    events: events.map((e) => ({
      id: e.id,
      title: e.title,
      venue: e.venue,
      startsAt: e.startsAt,
      status: e.status,
      imageVersion: e.image ? e.image.updatedAt.getTime() : null,
      ticketTypes: e.ticketTypes.map((t) => ({
        id: t.id,
        name: t.name,
        priceKobo: t.priceKobo,
        quantity: t.quantity,
        sold: sold[t.id] || 0,
      })),
    })),
  });
});

// Sales summary for one event.
router.get('/events/:id/summary', async (req, res) => {
  const event = await ownedEvent(req, res);
  if (!event) return;

  const paid = await prisma.order.aggregate({
    where: { eventId: event.id, status: 'PAID' },
    _sum: { subtotalKobo: true },
    _count: { _all: true },
  });
  const base = { eventId: event.id, order: { status: 'PAID' } };
  const [total, valid, cancelled, scanned] = await Promise.all([
    prisma.ticket.count({ where: base }),
    prisma.ticket.count({ where: { ...base, status: 'VALID' } }),
    prisma.ticket.count({ where: { ...base, status: { not: 'VALID' } } }),
    prisma.ticket.count({ where: { ...base, firstAdmittedAt: { not: null } } }),
  ]);

  res.json({
    event: { id: event.id, title: event.title, venue: event.venue, startsAt: event.startsAt },
    orders: paid._count._all,
    revenueKobo: paid._sum.subtotalKobo || 0,
    tickets: { total, valid, cancelled, scanned },
  });
});

async function loadAttendees(eventId, search, take) {
  const q = (search || '').trim();
  return prisma.ticket.findMany({
    where: {
      eventId,
      order: { status: 'PAID' },
      ...(q
        ? {
            OR: [
              { attendeeName: { contains: q, mode: 'insensitive' } },
              { order: { buyerEmail: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take,
    include: {
      ticketType: { select: { name: true } },
      order: { select: { buyerEmail: true, paidAt: true } },
    },
  });
}

// Attendee list (newest first, up to 500, optional search).
router.get('/events/:id/attendees', async (req, res) => {
  const event = await ownedEvent(req, res);
  if (!event) return;
  const rows = await loadAttendees(event.id, String(req.query.search || ''), 500);
  res.json({
    attendees: rows.map((t) => ({
      id: t.id,
      name: t.attendeeName,
      email: t.order.buyerEmail,
      type: t.ticketType.name,
      status: t.status,
      enteredAt: t.firstAdmittedAt,
      boughtAt: t.order.paidAt,
    })),
  });
});

// Spreadsheet-safe cell: quotes it, and stops formulas from running in Excel.
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

router.get('/events/:id/attendees.csv', async (req, res) => {
  const event = await ownedEvent(req, res);
  if (!event) return;
  const rows = await loadAttendees(event.id, '', 10000);

  const lines = [['Name', 'Email', 'Ticket', 'Status', 'Entered', 'Bought', 'Ticket ID']];
  for (const t of rows) {
    lines.push([
      t.attendeeName,
      t.order.buyerEmail,
      t.ticketType.name,
      t.status,
      t.firstAdmittedAt ? t.firstAdmittedAt.toISOString() : '',
      t.order.paidAt ? t.order.paidAt.toISOString() : '',
      t.id,
    ]);
  }
  const csv = '\uFEFF' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="attendees.csv"');
  res.send(csv);
});

// Cancel a ticket that has not been used. It then fails at the door.
router.post('/tickets/:ticketId/cancel', async (req, res) => {
  const ticket = await prisma.ticket.findUnique({
    where: { id: req.params.ticketId },
    include: { event: { select: { organizerId: true } } },
  });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (ticket.event.organizerId !== req.user.id && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'This is not your event' });
  }

  const done = await prisma.ticket.updateMany({
    where: { id: ticket.id, status: 'VALID', firstAdmittedAt: null },
    data: { status: 'CANCELLED' },
  });
  if (done.count === 0) {
    return res.status(409).json({ error: 'This ticket was already used or is already cancelled.' });
  }
  res.json({ cancelled: true });
});

module.exports = router;