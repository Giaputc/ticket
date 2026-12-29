import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/common/utils/password.js';

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await hashPassword('Admin@12345');
  const userPassword = await hashPassword('User@12345');

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: { name: 'Admin', role: 'ADMIN', passwordHash: adminPassword },
    create: {
      email: 'admin@example.com',
      name: 'Admin',
      role: 'ADMIN',
      passwordHash: adminPassword,
    },
  });

  const user = await prisma.user.upsert({
    where: { email: 'user@example.com' },
    update: { name: 'Demo User', role: 'USER', passwordHash: userPassword },
    create: {
      email: 'user@example.com',
      name: 'Demo User',
      role: 'USER',
      passwordHash: userPassword,
    },
  });

  await prisma.task.createMany({
    data: [
      { title: 'Setup project', description: 'Khoi tao layered architecture', status: 'DONE', ownerId: admin.id },
      { title: 'Review API', description: 'Kiem tra auth va RBAC', status: 'IN_PROGRESS', ownerId: admin.id },
      { title: 'Try REST API', description: 'Test cac endpoint mau', status: 'TODO', ownerId: user.id },
    ],
  });

  console.log('Seeded users: admin@example.com / Admin@12345, user@example.com / User@12345');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
