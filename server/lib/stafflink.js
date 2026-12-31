const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// Staff links use their own key, so a link can never be used as a login token by itself.
function key() {
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update('staff-link').digest('hex');
}

// Points at one staff assignment. Removing the staff member deletes it, which kills the link.
function makeStaffLink(assignmentId, eventStartsAt) {
  const week = 7 * 24 * 60 * 60;
  const untilAfterEvent = Math.ceil((eventStartsAt.getTime() - Date.now()) / 1000) + 2 * 24 * 60 * 60;
  return jwt.sign({}, key(), { subject: assignmentId, expiresIn: Math.max(week, untilAfterEvent) });
}

function readStaffLink(token) {
  try {
    return jwt.verify(String(token || ''), key()).sub;
  } catch {
    return null;
  }
}

module.exports = { makeStaffLink, readStaffLink };
