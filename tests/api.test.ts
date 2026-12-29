import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/common/utils/password.js';

interface AuthPayload {
  user: {
    id: string;
    email: string;
    roles: string[];
    orgMemberships: Array<{ organizationId: string; role: string }>;
    customerId: string | null;
  };
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

let adminRoleId: string;

async function registerUser(email: string, name = 'Test User') {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ email, name, password: 'Password@123' });
  expect(res.status).toBe(201);
  return res.body.data as AuthPayload;
}

async function login(email: string, password = 'Password@123'): Promise<AuthPayload> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data as AuthPayload;
}

async function createSystemAdmin() {
  const passwordHash = await hashPassword('Admin@12345');
  const user = await prisma.user.create({
    data: {
      email: 'admin@test.local',
      name: 'System Admin',
      passwordHash,
      customerProfile: { create: {} },
      userRoles: { create: [{ roleId: adminRoleId }] },
    },
  });
  return { user, auth: await login('admin@test.local', 'Admin@12345') };
}

async function createOrganization(owner: AuthPayload, name = 'Org Test') {
  const res = await request(app)
    .post('/api/v1/organizations')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({ name, plan: 'PRO', taxCode: '0312345678' });
  expect(res.status).toBe(201);
  return res.body.data as { id: string; name: string; members: Array<{ userId: string; role: string }> };
}

const eventInput = (organizationId: string) => ({
  organizationId,
  title: 'Tech Conference 2027',
  description: 'Hội nghị công nghệ',
  location: 'TP. Hồ Chí Minh',
  startAt: '2027-06-01T09:00:00Z',
  endAt: '2027-06-01T17:00:00Z',
});

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await prisma.outboxEvent.deleteMany();
  await prisma.checkinLog.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.discount.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.ticketType.deleteMany();
  await prisma.event.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.orgMember.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();

  const adminRole = await prisma.role.upsert({ where: { code: 'ADMIN' }, update: {}, create: { code: 'ADMIN' } });
  adminRoleId = adminRole.id;
});

describe('Health & errors', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: 'ok', uptime: expect.any(Number) } });
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/v1/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 with field details for Zod validation errors', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ email: 'not-an-email', name: 'A' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'email' })]));
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('Auth & Identity', () => {
  it('registers identity + customer profile, no system role, never leaks passwordHash', async () => {
    const registered = await registerUser('alice@test.local', 'Alice');
    expect(registered.user.email).toBe('alice@test.local');
    expect(registered.user.roles).toEqual([]);
    expect(registered.user.customerId).toBeTruthy();
    expect(registered.user.orgMemberships).toEqual([]);
    expect(registered.user).not.toHaveProperty('passwordHash');

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@test.local', password: 'Password@123' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.id).toBe(registered.user.id);

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@test.local', password: 'wrong' });
    expect(badLogin.status).toBe(401);
  });

  it('rejects duplicate email with 409', async () => {
    await registerUser('alice@test.local');
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'alice@test.local', name: 'Alice 2', password: 'Password@123' });
    expect(res.status).toBe(409);
  });

  it('requires a valid Bearer token for /auth/me', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer invalid')).status).toBe(401);
    const alice = await registerUser('alice@test.local');
    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('alice@test.local');
  });

  it('blocks suspended users even with a valid token', async () => {
    const alice = await registerUser('alice@test.local');
    await prisma.user.update({ where: { id: alice.user.id }, data: { status: 'SUSPENDED' } });
    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(me.status).toBe(401);
  });

  it('rotates refresh tokens and invalidates the old one', async () => {
    const alice = await registerUser('alice@test.local');
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: alice.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.refreshToken).not.toBe(alice.refreshToken);

    expect(
      (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: alice.refreshToken })).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${refreshed.body.data.accessToken}`)
      ).status,
    ).toBe(200);
  });

  it('revokes refresh token on logout', async () => {
    const alice = await registerUser('alice@test.local');
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ refreshToken: alice.refreshToken });
    expect(logout.status).toBe(200);
    expect(
      (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: alice.refreshToken })).status,
    ).toBe(401);
  });
});

describe('Users & system ADMIN', () => {
  it('forbids normal user from admin routes, allows self update', async () => {
    const alice = await registerUser('alice@test.local');
    const bob = await registerUser('bob@test.local');

    expect((await request(app).get('/api/v1/users').set('Authorization', `Bearer ${alice.accessToken}`)).status).toBe(403);
    expect(
      (await request(app).get(`/api/v1/users/${bob.user.id}`).set('Authorization', `Bearer ${alice.accessToken}`)).status,
    ).toBe(403);

    const selfUpdate = await request(app)
      .patch(`/api/v1/users/${alice.user.id}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ name: 'Alice Updated' });
    expect(selfUpdate.status).toBe(200);
    expect(selfUpdate.body.data.name).toBe('Alice Updated');
    expect(selfUpdate.body.data).not.toHaveProperty('passwordHash');
  });

  it('allows ADMIN to list/delete/suspend/grant system role but not themselves', async () => {
    const { user: admin, auth: adminAuth } = await createSystemAdmin();
    const bob = await registerUser('bob@test.local');

    const list = await request(app).get('/api/v1/users').set('Authorization', `Bearer ${adminAuth.accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.total).toBe(2);

    expect(
      (await request(app).delete(`/api/v1/users/${admin.id}`).set('Authorization', `Bearer ${adminAuth.accessToken}`))
        .status,
    ).toBe(400);

    const suspended = await request(app)
      .patch(`/api/v1/admin/users/${bob.user.id}/status`)
      .set('Authorization', `Bearer ${adminAuth.accessToken}`)
      .send({ status: 'SUSPENDED' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.status).toBe('SUSPENDED');
    expect(
      (await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${bob.accessToken}`)).status,
    ).toBe(401);
    expect((await request(app).post('/api/v1/auth/refresh').send({ refreshToken: bob.refreshToken })).status).toBe(401);

    const granted = await request(app)
      .put(`/api/v1/admin/users/${bob.user.id}/roles`)
      .set('Authorization', `Bearer ${adminAuth.accessToken}`)
      .send({ roles: ['ADMIN'] });
    expect(granted.status).toBe(200);
    expect(granted.body.data.roles).toEqual(['ADMIN']);

    expect(
      (await request(app).delete(`/api/v1/users/${bob.user.id}`).set('Authorization', `Bearer ${adminAuth.accessToken}`))
        .status,
    ).toBe(200);
  });
});

describe('Organizations & OrgMember', () => {
  it('creator becomes OWNER and can manage members; last OWNER cannot be demoted/removed', async () => {
    const owner = await registerUser('owner@test.local');
    const staff = await registerUser('staff@test.local');

    const org = await createOrganization(owner, 'Alpha Org');
    expect(org.members).toEqual([expect.objectContaining({ userId: owner.user.id, role: 'OWNER' })]);

    const mine = await request(app)
      .get('/api/v1/organizations/mine')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(1);

    const outsiderUpdate = await request(app)
      .patch(`/api/v1/organizations/${org.id}`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .send({ name: 'Hacked' });
    expect(outsiderUpdate.status).toBe(403);

    const added = await request(app)
      .post(`/api/v1/organizations/${org.id}/members`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ userId: staff.user.id, role: 'MEMBER' });
    expect(added.status).toBe(200);
    expect(added.body.data.members).toHaveLength(2);

    const promoted = await request(app)
      .patch(`/api/v1/organizations/${org.id}/members/${staff.user.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ role: 'ADMIN' });
    expect(promoted.status).toBe(200);

    const lastOwner = await request(app)
      .patch(`/api/v1/organizations/${org.id}/members/${owner.user.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ role: 'MEMBER' });
    expect(lastOwner.status).toBe(400);

    const removed = await request(app)
      .delete(`/api/v1/organizations/${org.id}/members/${staff.user.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(removed.status).toBe(200);
    expect(removed.body.data.members).toHaveLength(1);
  });

  it('ADMIN member can manage org but only OWNER can delete it', async () => {
    const owner = await registerUser('owner@test.local');
    const adminMember = await registerUser('orgadmin@test.local');
    const org = await createOrganization(owner, 'Beta Org');

    await request(app)
      .post(`/api/v1/organizations/${org.id}/members`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ userId: adminMember.user.id, role: 'ADMIN' });

    const updated = await request(app)
      .patch(`/api/v1/organizations/${org.id}`)
      .set('Authorization', `Bearer ${adminMember.accessToken}`)
      .send({ plan: 'ENTERPRISE' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.plan).toBe('ENTERPRISE');

    const deleted = await request(app)
      .delete(`/api/v1/organizations/${org.id}`)
      .set('Authorization', `Bearer ${adminMember.accessToken}`);
    expect(deleted.status).toBe(403);
  });
});

describe('Customers', () => {
  it('reads and updates own customer profile', async () => {
    const alice = await registerUser('alice@test.local');
    const me = await request(app)
      .get('/api/v1/customers/me')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.userId).toBe(alice.user.id);

    const updated = await request(app)
      .patch('/api/v1/customers/me')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ phone: '0912345678' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.phone).toBe('0912345678');
  });
});

describe('Events & Ticket Types (thuộc Organization)', () => {
  it('org member creates PENDING event, system ADMIN approves, public raw-SQL search', async () => {
    const owner = await registerUser('owner@test.local');
    const outsider = await registerUser('outsider@test.local');
    const { auth: admin } = await createSystemAdmin();
    const org = await createOrganization(owner, 'Event Org');

    const outsiderCreate = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .send(eventInput(org.id));
    expect(outsiderCreate.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send(eventInput(org.id));
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('PENDING');
    expect(created.body.data.organizationId).toBe(org.id);
    const eventId = created.body.data.id as string;

    expect((await request(app).get('/api/v1/events')).body.data.total).toBe(0);
    expect(
      (await request(app).get(`/api/v1/events/${eventId}`).set('Authorization', `Bearer ${owner.accessToken}`)).status,
    ).toBe(200);
    expect((await request(app).get('/api/v1/events/mine').set('Authorization', `Bearer ${owner.accessToken}`)).body.data)
      .toHaveLength(1);

    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/events/${eventId}/review`)
          .set('Authorization', `Bearer ${outsider.accessToken}`)
          .send({ status: 'APPROVED' })
      ).status,
    ).toBe(403);

    const approved = await request(app)
      .patch(`/api/v1/admin/events/${eventId}/review`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'APPROVED' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');

    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/events/${eventId}/review`)
          .set('Authorization', `Bearer ${admin.accessToken}`)
          .send({ status: 'REJECTED' })
      ).status,
    ).toBe(409);

    const search = await request(app).get('/api/v1/events?q=conference');
    expect(search.body.data.total).toBe(1);
    expect((await request(app).get('/api/v1/events?q=khong-ton-tai')).body.data.total).toBe(0);
    expect((await request(app).get(`/api/v1/events/${eventId}`)).status).toBe(200);
  });

  it('creates ticket type + inventory atomically and enforces org membership & DB invariant', async () => {
    const owner = await registerUser('owner@test.local');
    const outsider = await registerUser('outsider@test.local');
    const { auth: admin } = await createSystemAdmin();
    const org = await createOrganization(owner, 'Ticket Org');

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send(eventInput(org.id));
    const eventId = created.body.data.id as string;

    expect(
      (
        await request(app)
          .post(`/api/v1/events/${eventId}/ticket-types`)
          .set('Authorization', `Bearer ${owner.accessToken}`)
          .send({ name: 'VIP', price: 499000, totalQuantity: 50, limitPerUser: 4 })
      ).status,
    ).toBe(409);

    await request(app)
      .patch(`/api/v1/admin/events/${eventId}/review`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'APPROVED' });

    expect(
      (
        await request(app)
          .post(`/api/v1/events/${eventId}/ticket-types`)
          .set('Authorization', `Bearer ${outsider.accessToken}`)
          .send({ name: 'VIP', price: 499000, totalQuantity: 50, limitPerUser: 4 })
      ).status,
    ).toBe(403);

    const tt = await request(app)
      .post(`/api/v1/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'VIP', price: 499000, totalQuantity: 50, limitPerUser: 4 });
    expect(tt.status).toBe(201);
    expect(tt.body.data.inventory).toEqual({ total: 50, available: 50, reserved: 0, sold: 0 });

    const detail = await request(app).get(`/api/v1/events/${eventId}`);
    expect(detail.body.data.ticketTypes[0].inventory.available).toBe(50);

    await expect(
      prisma.inventory.update({ where: { ticketTypeId: tt.body.data.id }, data: { available: 10 } }),
    ).rejects.toThrow();
  });
});
