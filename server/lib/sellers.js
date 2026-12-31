// Who may sell tickets for real money.
// With a test key anyone can try the site. With a LIVE key, only sellers you have approved:
// put their emails in the APPROVED_SELLERS setting on Railway, separated by commas.
const live = () => String(process.env.PAYSTACK_SECRET_KEY || '').startsWith('sk_live_');

function sellerAllowed(user) {
  if (!live() || user.role === 'ADMIN') return true;
  const approved = String(process.env.APPROVED_SELLERS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return approved.includes(user.email.toLowerCase());
}

module.exports = { sellerAllowed };
