import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/common/utils/password.js';

const prisma = new PrismaClient();

async function upsertUser(
  email: string,
  name: string,
  passwordHash: string,
  options: { systemAdmin?: boolean } = {},
) {
  const user = await prisma.user.upsert({
    where: { email },
    update: { name, status: 'ACTIVE' },
    create: {
      email,
      name,
      passwordHash,
      customerProfile: { create: {} },
      ...(options.systemAdmin
        ? { userRoles: { create: [{ role: { connect: { code: 'ADMIN' } } }] } }
        : {}),
    },
  });
  return user;
}

async function main() {
  // System role (toàn hệ thống); vai trò theo tổ chức nằm ở org_members.
  const adminRole = await prisma.role.upsert({ where: { code: 'ADMIN' }, update: {}, create: { code: 'ADMIN' } });

  const adminPassword = await hashPassword('Admin@12345');
  const userPassword = await hashPassword('User@12345');

  const admin = await upsertUser('admin@example.com', 'System Admin', adminPassword, { systemAdmin: true });
  const owner = await upsertUser('organizer@example.com', 'Org Owner', userPassword);
  const member = await upsertUser('member@example.com', 'Org Member', userPassword);
  await upsertUser('user@example.com', 'Demo Customer', userPassword);

  const existingOrg = await prisma.organization.findFirst({ where: { name: 'Tech Events Co.' } });
  const organization =
    existingOrg ??
    (await prisma.organization.create({ data: { name: 'Tech Events Co.', plan: 'PRO', taxCode: '0312345678' } }));

  await prisma.orgMember.upsert({
    where: { organizationId_userId: { organizationId: organization.id, userId: owner.id } },
    update: { role: 'OWNER' },
    create: { organizationId: organization.id, userId: owner.id, role: 'OWNER' },
  });
  await prisma.orgMember.upsert({
    where: { organizationId_userId: { organizationId: organization.id, userId: member.id } },
    update: { role: 'MEMBER' },
    create: { organizationId: organization.id, userId: member.id, role: 'MEMBER' },
  });

  // Gắn khách mẫu vào tổ chức (tuỳ chọn, theo thiết kế customer.entity.ts)
  const demoCustomer = await prisma.customer.findUniqueOrThrow({ where: { userId: (await prisma.user.findUniqueOrThrow({ where: { email: 'user@example.com' } })).id } });
  await prisma.customer.update({ where: { id: demoCustomer.id }, data: { organizationId: organization.id } });

  const existingEvent = await prisma.event.findFirst({ where: { organizationId: organization.id } });
  if (!existingEvent) {
    const event = await prisma.event.create({
      data: {
        organizationId: organization.id,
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

  console.log('Seeded system role:', adminRole.code);
  console.log(
    'Seeded users: admin@example.com / Admin@12345 (ADMIN), organizer@example.com & member@example.com & user@example.com / User@12345',
  );
  console.log('Seeded organization: Tech Events Co. (OWNER: organizer, MEMBER: member)');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
