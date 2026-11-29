require('dotenv').config();
const prisma = require('./lib/prisma');

const emails = process.argv.slice(2).map((e) => e.toLowerCase());
if (emails.length === 0) {
  console.log('Usage: node verify-user.js email1 email2 ...');
  process.exit(1);
}

prisma.user
  .updateMany({
    where: { email: { in: emails }, emailVerifiedAt: null },
    data: { emailVerifiedAt: new Date() },
  })
  .then((r) => console.log('Marked', r.count, 'account(s) as verified'))
  .finally(() => prisma.$disconnect());