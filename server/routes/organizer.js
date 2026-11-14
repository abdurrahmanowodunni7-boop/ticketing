const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('ORGANIZER', 'ADMIN'));

// The organizer's own events, with ticket types and how many are sold.
router.get('/events', async (req, res) => {
  const events = await prisma.event.findMany({
    where: req.user.role === 'ADMIN' ? {} : { organizerId: req.user.id },
    orderBy: { createdAt: 'desc' },
    include: { ticketTypes: { orderBy: { priceKobo: 'asc' } } },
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

module.exports = router;