// You are the admin if your verified email is in the ADMIN_EMAILS setting on Railway.
function isAdmin(user) {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (!user.emailVerifiedAt) return false;
  return String(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(user.email.toLowerCase());
}

module.exports = { isAdmin };
