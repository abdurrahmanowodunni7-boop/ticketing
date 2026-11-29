require('dotenv').config();
const prisma = require('./lib/prisma');

prisma.user
  .updateMany({ where: { emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } })
  .then((r) => console.log('Marked', r.count, 'existing account(s) as verified'))
  .finally(() => prisma.$disconnect());