// The short code printed under a QR, for typing at the door when a camera fails.
// It is the start of the token's hash, so every ticket (old ones too) already has one.
const crypto = require('crypto');

const shortCode = (token) => {
  const hex = crypto.createHash('sha256').update(token).digest('hex').slice(0, 10).toUpperCase();
  return `${hex.slice(0, 5)}-${hex.slice(5)}`;
};

// Returns the hash prefix if the text is a typed short code, otherwise null.
const typedPrefix = (text) => {
  const clean = text.replace(/[\s-]/g, '');
  return /^[0-9a-f]{10}$/i.test(clean) ? clean.toLowerCase() : null;
};

module.exports = { shortCode, typedPrefix };
