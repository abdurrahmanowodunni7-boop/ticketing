const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
let cache = { keys: [], until: 0 };

async function googleKeys(kid) {
  if (cache.until > Date.now() && cache.keys.some((k) => k.kid === kid)) return cache.keys;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Could not get Google's keys (${res.status})`);
  const data = await res.json();
  cache = { keys: data.keys, until: Date.now() + 60 * 60 * 1000 };
  return cache.keys;
}

// Checks that the token really came from Google and was made for this website.
// Returns the person's details, or null if the token is not acceptable.
async function readGoogleToken(token) {
  const decoded = jwt.decode(String(token || ''), { complete: true });
  if (!decoded) return null;
  const jwk = (await googleKeys(decoded.header.kid)).find((k) => k.kid === decoded.header.kid);
  if (!jwk) return null;
  try {
    const data = jwt.verify(token, crypto.createPublicKey({ key: jwk, format: 'jwk' }), {
      algorithms: ['RS256'],
      audience: process.env.GOOGLE_CLIENT_ID,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
    });
    if (!data.email || data.email_verified !== true) return null;
    const email = data.email.toLowerCase();
    // Google only vouches for who owns the address on Gmail and Google Workspace.
    const owns = email.endsWith('@gmail.com') || !!data.hd;
    return { email, name: String(data.name || email.split('@')[0]).slice(0, 100), owns };
  } catch {
    return null;
  }
}

module.exports = { readGoogleToken };
