const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const express = require('express');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { makeStaffLink } = require('../lib/stafflink');
const { lockPassword, readPassword } = require('../lib/staffpassword');

const router = express.Router();
router.use(requireAuth, requireRole('ORGANIZER', 'ADMIN'));

async function ownedEvent(req, res, eventId) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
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

const blank = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const createSchema = z.object({
  eventId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  // Email and password are only needed for staff who want to type a login.
  email: z.preprocess(blank, z.string().trim().toLowerCase().email().optional()),
  password: z.preprocess(blank, z.string().min(8).max(100).optional()),
});

// Staff without an email get a placeholder one, which is never shown or emailed.
const PLACEHOLDER = '@staff.invalid';
const shownEmail = (email) => (email.endsWith(PLACEHOLDER) ? null : email);

// Add a door staff member (or reuse an existing scanner) and assign them to an event.
router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter a name. A password needs at least 8 characters.' });
  }
  const { eventId, name, email, password } = parsed.data;
  if (password && !email) return res.status(400).json({ error: 'Add an email for that password' });
  const event = await ownedEvent(req, res, eventId);
  if (!event) return;

  let user = email ? await prisma.user.findUnique({ where: { email } }) : null;
  if (user && user.role !== 'SCANNER') {
    return res.status(409).json({ error: 'That email already has an account on this site. Use another email, or leave it empty.' });
  }

  // The locked copy to keep with this assignment, if the organizer typed a password.
  let passwordBox;

  if (!user) {
    if (email && !password) return res.status(400).json({ error: 'Add a password for that email' });
    const passwordHash = await bcrypt.hash(password || crypto.randomBytes(32).toString('hex'), 12);
    user = await prisma.user.create({
      data: {
        name,
        email: email || `${crypto.randomUUID()}${PLACEHOLDER}`,
        passwordHash,
        role: 'SCANNER',
      },
    });
    if (password) passwordBox = lockPassword(password, passwordHash);
  } else if (password) {
    // Only change the password if this person works for nobody else.
    const elsewhere = await prisma.scannerAssignment.count({
      where: { scannerId: user.id, event: { organizerId: { not: event.organizerId } } },
    });
    if (elsewhere) {
      return res.status(409).json({ error: 'That staff member also works for another organizer. Leave the password empty.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    user = await prisma.user.update({ where: { id: user.id }, data: { passwordHash, tokenVersion: { increment: 1 } } });
    passwordBox = lockPassword(password, passwordHash);
    // Their other events with this organizer use the same new password.
    await prisma.scannerAssignment.updateMany({ where: { scannerId: user.id }, data: { passwordBox } });
  } else {
    // Same person, another event: carry over only what this organizer set before.
    const earlier = await prisma.scannerAssignment.findFirst({
      where: { scannerId: user.id, passwordBox: { not: null }, event: { organizerId: event.organizerId } },
    });
    passwordBox = earlier?.passwordBox;
  }

  await prisma.scannerAssignment.upsert({
    where: { eventId_scannerId: { eventId, scannerId: user.id } },
    update: passwordBox ? { passwordBox } : {},
    create: { eventId, scannerId: user.id, passwordBox },
  });
  res.status(201).json({ scanner: { id: user.id, name: user.name, email: shownEmail(user.email) }, eventId });
});

// List the staff on one of your events, each with their personal scan link.
router.get('/', async (req, res) => {
  const eventId = String(req.query.eventId || '');
  if (!eventId) return res.status(400).json({ error: 'eventId is required' });
  const event = await ownedEvent(req, res, eventId);
  if (!event) return;

  const rows = await prisma.scannerAssignment.findMany({
    where: { eventId },
    include: { scanner: { select: { id: true, name: true, email: true, passwordHash: true } } },
  });
  res.json({
    scanners: rows.map((r) => ({
      id: r.scanner.id,
      name: r.scanner.name,
      email: shownEmail(r.scanner.email),
      password: readPassword(r.passwordBox, r.scanner.passwordHash),
      linkToken: makeStaffLink(r.id, event.startsAt),
    })),
  });
});

// Remove a scanner from an event.
router.delete('/:eventId/:scannerId', async (req, res) => {
  const event = await ownedEvent(req, res, req.params.eventId);
  if (!event) return;
  await prisma.scannerAssignment.deleteMany({
    where: { eventId: event.id, scannerId: req.params.scannerId },
  });
  res.json({ removed: true });
});

module.exports = router;