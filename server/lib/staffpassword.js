// A locked copy of a door staff password, so the organizer who set it can read it again.
// Only for door staff accounts, which can do nothing except scan. Never use this for other accounts.
const crypto = require('crypto');

const key = () => Buffer.from(process.env.TOKEN_ENCRYPTION_KEY, 'hex');

// The password hash is stored with it, so an old password stops showing once it is changed.
function lockPassword(password, passwordHash) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify([password, passwordHash]), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}

function readPassword(box, currentHash) {
  if (!box) return null;
  try {
    const [iv, tag, enc] = box.split('.').map((s) => Buffer.from(s, 'base64url'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    const [password, hash] = JSON.parse(Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8'));
    return hash === currentHash ? password : null;
  } catch {
    return null;
  }
}

module.exports = { lockPassword, readPassword };
