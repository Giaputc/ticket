import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/common/utils/password.js';

const prisma = new PrismaClient();

async function main() {
  for (const code of ['ADMIN', 'ORGANIZER', 'CUSTOMER'] as const) {
    await prisma.role.upsert({ where: { code }, update: {}, create: { code } });
  }

  const adminPassword = await hashPassword('Admin@12345');
  const userPassword = await hashPassword('User@12345');

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: { name: 'Admin', status: 'ACTIVE' },
    create: { email: 'admin@example.com', name: 'Admin', passwordHash: adminPassword },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: (await prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } })).id } },
    update: {},
    create: { userId: admin.id, roleId: (await prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } })).id },
  });

  const organizer = await prisma.user.upsert({
    where: { email: 'organizer@example.com' },
    update: { name: 'Organizer', status: 'ACTIVE' },
    create: { email: 'organizer@example.com', name: 'Organizer', passwordHash: userPassword },
  });
  const organizerRole = await prisma.role.findUniqueOrThrow({ where: { code: 'ORGANIZER' } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: organizer.id, roleId: organizerRole.id } },
    update: {},
    create: { userId: organizer.id, roleId: organizerRole.id },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'user@example.com' },
    update: { name: 'Demo Customer', status: 'ACTIVE' },
    create: { email: 'user@example.com', name: 'Demo Customer', passwordHash: userPassword },
  });
  const customerRole = await prisma.role.findUniqueOrThrow({ where: { code: 'CUSTOMER' } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: customer.id, roleId: customerRole.id } },
    update: {},
    create: { userId: customer.id, roleId: customerRole.id },
  });

  const existingEvent = await prisma.event.findFirst({ where: { organizerId: organizer.id } });
  if (!existingEvent) {
    const event = await prisma.event.create({
      data: {
        organizerId: organizer.id,
        title: 'Tech Conference 2026',
        description: 'Hội nghị công nghệ dành cho lập trình viên',
        location: 'TP. Hồ Chí Minh',
        startAt: new Date('2026-12-01T09:00:00Z'),
        endAt: new Date('2026-12-01T17:00:00Z'),
        status: 'APPROVED',
        ticketTypes: {
          create: [
            {
              name: 'Early Bird',
              price: 299000,
              totalQuantity: 100,
              limitPerUser: 4,
              inventory: { create: { total: 100, available: 100, reserved: 0, sold: 0 } },
            },
            {
              name: 'Standard',
              price: 499000,
              totalQuantity: 200,
              limitPerUser: 6,
              inventory: { create: { total: 200, available: 200, reserved: 0, sold: 0 } },
            },
          ],
        },
      },
    });
    console.log('Seeded event:', event.title);
  }

  console.log(
    'Seeded users: admin@example.com / Admin@12345, organizer@example.com / User@12345, user@example.com / User@12345',
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
