const prisma = require('./prisma');

// Paystack says money went back to the buyer. If it covers the ticket price, the tickets stop working.
// (Your terms refund the ticket price without the fees, so that counts as a full refund.)
async function applyRefund(data) {
  const reference = data.transaction_reference || data.transaction?.reference || data.transaction;
  if (typeof reference !== 'string' || (data.currency && data.currency !== 'NGN')) return;
  const amount = Number(data.amount);

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { paystackReference: reference } });
    if (!order) return;
    if (!(amount >= order.subtotalKobo)) {
      console.error('PART REFUND, cancel the right tickets yourself:', reference, amount / 100);
      return;
    }
    await tx.order.update({ where: { id: order.id }, data: { status: 'REFUNDED' } });
    await tx.ticket.updateMany({ where: { orderId: order.id }, data: { status: 'REFUNDED' } });
  });
}

module.exports = { applyRefund };
