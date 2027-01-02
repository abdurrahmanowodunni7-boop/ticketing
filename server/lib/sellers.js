// Who may sell tickets for real money.
// With a test key anyone can try the site. With a LIVE key, only sellers approved on the Admin page.
const { isAdmin } = require('./admins');

const live = () => String(process.env.PAYSTACK_SECRET_KEY || '').startsWith('sk_live_');

const sellerAllowed = (user) => !live() || !!user.sellerApprovedAt || isAdmin(user);

module.exports = { sellerAllowed, live };
