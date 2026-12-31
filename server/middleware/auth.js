const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or invalid token' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  // The database has the last word, so a password change, "log out everywhere"
  // or a change of role takes effect at once.
  const user = await prisma.user.findUnique({
    where: { id: String(payload.sub) },
    select: { role: true, tokenVersion: true },
  });
  if (!user || (payload.v || 0) !== user.tokenVersion) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  // eventId is set when door staff came in through their link.
  req.user = { id: payload.sub, role: user.role, eventId: payload.evt };
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission' });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
