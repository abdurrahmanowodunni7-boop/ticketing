const nodemailer = require('nodemailer');
const prisma = require('./prisma');

let transport;
function getTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

// Turns 'Name <a@b.com>' or 'a@b.com' into the shape Brevo expects.
function sender() {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || '';
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1] || 'Raymond Ticketing', email: m[2].trim() } : { name: 'Raymond Ticketing', email: from.trim() };
}

// Sends one email: through Brevo's API if a key is set, otherwise through SMTP.
async function sendMail({ to, toName, subject, html, text }) {
  if (process.env.BREVO_API_KEY) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: sender(),
        to: [{ email: to, ...(toName ? { name: toName } : {}) }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Brevo refused the email (${res.status}): ${await res.text()}`);
    return;
  }

  const t = getTransport();
  if (!t) {
    console.log('Email skipped: BREVO_API_KEY is missing');
    return;
  }
  await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, html, text });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function sendTicketEmail(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      event: { select: { title: true, venue: true, startsAt: true, reentryEnabled: true } },
      _count: { select: { tickets: true } },
    },
  });
  if (!order) return;

  const link = `${process.env.APP_URL || 'http://localhost:5173'}/tickets/${order.id}`;
  const when = order.event.startsAt.toLocaleString('en-NG', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  });
  const count = order._count.tickets;
  const total = '₦' + (order.totalKobo / 100).toLocaleString('en-NG');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111">
      <h2 style="color:#7c3aed">Your tickets are ready</h2>
      <p>Hi ${esc(order.buyerName)}, your payment of ${total} was received.</p>
      <p><strong>${esc(order.event.title)}</strong><br>
         ${esc(order.event.venue)}<br>${esc(when)}<br>
         ${count} ticket${count === 1 ? '' : 's'}</p>
      <p><a href="${link}" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">View my tickets</a></p>
      <p style="font-size:13px;color:#555">Log in with this email address to see your QR codes. ${order.event.reentryEnabled ? 'Re-entry is allowed, so keep your wristband on.' : 'Each ticket can be scanned once.'} Don't share your QR codes.</p>
    </div>`;

  await sendMail({
    to: order.buyerEmail,
    toName: order.buyerName,
    subject: `Your tickets for ${order.event.title}`,
    html,
    text: `Your tickets for ${order.event.title} are ready: ${link}`,
  });
}

module.exports = { sendMail, sendTicketEmail };