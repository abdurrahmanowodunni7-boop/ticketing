require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const prisma = require('./lib/prisma');
const { authLimiter, orderLimiter, quoteLimiter, verifyLimiter, scanLimiter } = require('./lib/limits');
const { startCleanup } = require('./lib/cleanup');
const authRoutes = require('./routes/auth');
const eventRoutes = require('./routes/events');
const orderRoutes = require('./routes/orders');
const paymentRoutes = require('./routes/payments');
const webhookRoutes = require('./routes/webhooks');
const ticketRoutes = require('./routes/tickets');
const scanRoutes = require('./routes/scan');
const bankingRoutes = require('./routes/banking');
const adminRoutes = require('./routes/admin');
const staffRoutes = require('./routes/staff');
const organizerRoutes = require('./routes/organizer');

const app = express();

// Online, the host puts a proxy in front of the server. This lets rate limits see each visitor's own address.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

app.use(helmet());
// Only your own website may call this server from a browser.
const allowedOrigins = (process.env.APP_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''));
app.use(cors({ origin: allowedOrigins }));

// Webhooks first: they need the raw request body, and must never be rate limited.
app.use('/webhooks', webhookRoutes);

app.use(express.json());

app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'unreachable' });
  }
});

app.use('/auth', authLimiter, authRoutes);
app.use('/events', eventRoutes);
app.use('/orders/quote', quoteLimiter);
app.post('/orders', orderLimiter);
app.use('/orders', orderRoutes);
app.use('/payments/verify', verifyLimiter);
app.use('/payments', paymentRoutes);
app.use('/tickets', ticketRoutes);
app.use('/scan', scanLimiter, scanRoutes);
app.use('/banking', bankingRoutes);
app.use('/admin', adminRoutes);
app.use('/staff', staffRoutes);
app.use('/organizer', organizerRoutes);

// Last stop for errors: a short message to the visitor, details only in our own log.
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('Request failed:', req.method, req.path, err.message);
  if (res.headersSent) return next(err);
  res.status(status).json({
    error: status === 413 ? 'That file is too large' : status < 500 ? 'Invalid request' : 'Something went wrong',
  });
});

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  startCleanup();
});
server.on('error', (err) => {
  console.error('Server failed to start:', err.message);
  process.exit(1);
});