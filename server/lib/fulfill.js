const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const prisma = require('./prisma');
const { sendTicketEmail } = require('./mailer');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function encryptToken(token) {
  const key = Buffer.from(process.env.TOKEN_ENCRYPTION_KEY, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, enc].map((b) => b.toString('base64url')).join('.');
}

// Are there still enough seats for every item in this order?
async function seatsStillFree(tx, order, now) {
  for (const item of order.items) {
    const type = await tx.ticketType.findUnique({ where: { id: item.ticketTypeId } });
    const sold = await tx.ticket.count({ where: { ticketTypeId: type.id, status: 'VALID' } });
    const held = await tx.orderItem.aggregate({
      _sum: { quantity: true },
      where: {
        ticketTypeId: type.id,
        orderId: { not: order.id },
        order: { status: 'PENDING', expiresAt: { gt: now } },
      },
    });
    const wanted = order.items
      .filter((i) => i.ticketTypeId === type.id)
      .reduce((sum, i) => sum + i.quantity, 0);
    if (wanted > type.quantity - sold - (held._sum.quantity || 0)) return false;
  }
  return true;
}

// Marks an order paid and creates its tickets. Safe to call more than once.
async function fulfillOrder(reference, paidKobo, payload) {
  const result = await prisma.$transaction(async (tx) => {
    const find = () =>
      tx.order.findUnique({
        where: { paystackReference: reference },
        include: { items: true },
      });
    let order = await find();
    if (!order) return { ok: false, reason: 'NOT_FOUND' };

    // Same lock as when creating orders, so nobody can take these seats while we check.
    const ids = order.items.map((i) => i.ticketTypeId);
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM "TicketType" WHERE id IN (${Prisma.join(ids)}) FOR UPDATE`
    );
    order = await find(); // it may have changed while we waited

    if (order.status === 'FAILED') return { ok: false, reason: 'SOLD_OUT' };
    if (order.status === 'PAID' || order.status === 'REFUNDED') return { ok: true, orderId: order.id, already: true };

    if (payload?.currency !== 'NGN') {
      console.error('Wrong currency for', reference, payload?.currency);
      return { ok: false, reason: 'CURRENCY_MISMATCH' };
    }

    if (paidKobo !== order.totalKobo) {
      console.error('Amount mismatch for', reference, paidKobo, order.totalKobo);
      return { ok: false, reason: 'AMOUNT_MISMATCH' };
    }

    // Paid after the hold ended: only issue tickets if the seats are still free.
    const now = new Date();
    if (order.expiresAt <= now && !(await seatsStillFree(tx, order, now))) {
      await tx.order.update({ where: { id: order.id }, data: { status: 'FAILED' } });
      await tx.paymentEvent.upsert({
        where: { providerRef: reference },
        update: {},
        create: { providerRef: reference, eventType: 'refund_needed', payload: payload || {} },
      });
      console.error('REFUND NEEDED (sold out):', reference, paidKobo / 100);
      return { ok: false, reason: 'SOLD_OUT' };
    }

    // Only one caller can win this update, so tickets are never created twice.
    const won = await tx.order.updateMany({
      where: { id: order.id, status: { in: ['PENDING', 'EXPIRED'] } },
      data: { status: 'PAID', paidAt: new Date() },
    });
    if (won.count === 0) return { ok: true, orderId: order.id, already: true };

    await tx.paymentEvent.upsert({
      where: { providerRef: reference },
      update: {},
      create: { providerRef: reference, eventType: 'charge.success', payload: payload || {} },
    });

    for (const item of order.items) {
      for (let i = 0; i < item.quantity; i++) {
        const token = crypto.randomBytes(32).toString('base64url');
        await tx.ticket.create({
          data: {
            orderId: order.id,
            eventId: order.eventId,
            ticketTypeId: item.ticketTypeId,
            attendeeName: order.buyerName,
            qrTokenHash: hashToken(token),
            qrTokenEnc: encryptToken(token),
          },
        });
      }
    }
    return { ok: true, orderId: order.id };
  });

  // After the payment is safely saved, email the buyer. Never blocks or undoes the order.
  if (result.ok && !result.already) {
    sendTicketEmail(result.orderId).catch((err) => console.error('Email failed:', err.message));
  }
  return result;
}

module.exports = { fulfillOrder };