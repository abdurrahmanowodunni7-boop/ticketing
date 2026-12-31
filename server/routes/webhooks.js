const crypto = require('crypto');
const express = require('express');
const { fulfillOrder } = require('../lib/fulfill');
const { applyRefund } = require('../lib/refunds');

const router = express.Router();

// Paystack sends raw JSON; we need the raw bytes to check the signature.
router.post('/paystack', express.raw({ type: () => true, limit: '200kb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body)) return res.status(400).send('Empty request');

  const given = Buffer.from(String(req.headers['x-paystack-signature'] || ''));
  const expected = Buffer.from(
    crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(req.body).digest('hex')
  );
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return res.status(401).send('Invalid signature');
  }

  try {
    const event = JSON.parse(req.body.toString());
    if (event.event === 'charge.success') {
      await fulfillOrder(event.data.reference, event.data.amount, event.data);
    } else if (event.event === 'refund.processed') {
      await applyRefund(event.data);
    }
  } catch (err) {
    console.error('Webhook error:', err.message);
    return res.sendStatus(500); // Paystack will retry
  }
  res.sendStatus(200);
});

module.exports = router;
