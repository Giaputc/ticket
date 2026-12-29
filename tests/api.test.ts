import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/common/utils/password.js';

interface AuthPayload {
  user: { id: string; email: string; roles: string[] };
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

const roleIds = {} as Record<'ADMIN' | 'ORGANIZER' | 'CUSTOMER', string>;

async function registerUser(email: string, name = 'Test User') {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ email, name, password: 'Password@123' });
  expect(res.status).toBe(201);
  return res.body.data as AuthPayload;
}

async function createUserWithRole(email: string, code: 'ADMIN' | 'ORGANIZER' | 'CUSTOMER', password = 'Password@123') {
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      name: code,
      passwordHash,
      userRoles: { create: [{ roleId: roleIds[code] }] },
    },
  });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(login.status).toBe(200);
  return { user, auth: login.body.data as AuthPayload };
}

const eventInput = {
  title: 'Tech Conference 2026',
  description: 'Hội nghị công nghệ',
  location: 'TP. Hồ Chí Minh',
  startAt: '2027-06-01T09:00:00Z',
  endAt: '2027-06-01T17:00:00Z',
};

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
  await prisma.refreshToken.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();

  for (const code of ['ADMIN', 'ORGANIZER', 'CUSTOMER'] as const) {
    const role = await prisma.role.upsert({ where: { code }, update: {}, create: { code } });
    roleIds[code] = role.id;
  }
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
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'email' })]),
    );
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

describe('Auth', () => {
  it('registers with CUSTOMER role, logs in and never leaks passwordHash', async () => {
    const registered = await registerUser('alice@test.local', 'Alice');
    expect(registered.user.email).toBe('alice@test.local');
    expect(registered.user.roles).toEqual(['CUSTOMER']);
    expect(registered.user).not.toHaveProperty('passwordHash');
    expect(registered.accessToken).toBeTruthy();
    expect(registered.refreshToken).toBeTruthy();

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
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('requires a valid Bearer token for /auth/me', async () => {
    const noAuth = await request(app).get('/api/v1/auth/me');
    expect(noAuth.status).toBe(401);

    const badAuth = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer invalid');
    expect(badAuth.status).toBe(401);

    const alice = await registerUser('alice@test.local');
    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('alice@test.local');
    expect(me.body.data).not.toHaveProperty('passwordHash');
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

    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: alice.refreshToken });
    expect(reuse.status).toBe(401);

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${refreshed.body.data.accessToken}`);
    expect(me.status).toBe(200);
  });

  it('revokes refresh token on logout', async () => {
    const alice = await registerUser('alice@test.local');
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ refreshToken: alice.refreshToken });
    expect(logout.status).toBe(200);

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: alice.refreshToken });
    expect(refreshed.status).toBe(401);
  });
});

describe('Users & RBAC', () => {
  it('forbids CUSTOMER from admin routes and other profiles, allows self update', async () => {
    const alice = await registerUser('alice@test.local');
    const bob = await registerUser('bob@test.local');

    const list = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(list.status).toBe(403);

    const otherProfile = await request(app)
      .get(`/api/v1/users/${bob.user.id}`)
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(otherProfile.status).toBe(403);

    const selfUpdate = await request(app)
      .patch(`/api/v1/users/${alice.user.id}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ name: 'Alice Updated' });
    expect(selfUpdate.status).toBe(200);
    expect(selfUpdate.body.data.name).toBe('Alice Updated');
    expect(selfUpdate.body.data).not.toHaveProperty('passwordHash');
  });

  it('allows ADMIN to list and delete users but not themselves', async () => {
    const { user: admin, auth: adminAuth } = await createUserWithRole('admin@test.local', 'ADMIN');
    const bob = await registerUser('bob@test.local');

    const list = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminAuth.accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.total).toBe(2);

    const selfDelete = await request(app)
      .delete(`/api/v1/users/${admin.id}`)
      .set('Authorization', `Bearer ${adminAuth.accessToken}`);
    expect(selfDelete.status).toBe(400);

    const remove = await request(app)
      .delete(`/api/v1/users/${bob.user.id}`)
      .set('Authorization', `Bearer ${adminAuth.accessToken}`);
    expect(remove.status).toBe(200);
  });

  it('ADMIN suspends user and revokes refresh tokens via /admin/users/:id/status', async () => {
    const { auth: admin } = await createUserWithRole('admin@test.local', 'ADMIN');
    const bob = await registerUser('bob@test.local');

    const forbidden = await request(app)
      .patch(`/api/v1/admin/users/${bob.user.id}/status`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({ status: 'SUSPENDED' });
    expect(forbidden.status).toBe(403);

    const suspended = await request(app)
      .patch(`/api/v1/admin/users/${bob.user.id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'SUSPENDED' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.status).toBe('SUSPENDED');

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${bob.accessToken}`);
    expect(me.status).toBe(401);

    const refresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: bob.refreshToken });
    expect(refresh.status).toBe(401);
  });

  it('ADMIN grants/revokes ORGANIZER role via /admin/users/:id/roles', async () => {
    const { auth: admin } = await createUserWithRole('admin@test.local', 'ADMIN');
    const bob = await registerUser('bob@test.local');

    const forbidden = await request(app)
      .put(`/api/v1/admin/users/${bob.user.id}/roles`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({ roles: ['ORGANIZER'] });
    expect(forbidden.status).toBe(403);

    const selfChange = await request(app)
      .put(`/api/v1/admin/users/${admin.user.id}/roles`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ roles: ['ORGANIZER'] });
    expect(selfChange.status).toBe(400);

    const granted = await request(app)
      .put(`/api/v1/admin/users/${bob.user.id}/roles`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ roles: ['CUSTOMER', 'ORGANIZER'] });
    expect(granted.status).toBe(200);
    expect(granted.body.data.roles).toEqual(expect.arrayContaining(['CUSTOMER', 'ORGANIZER']));

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send(eventInput);
    expect(created.status).toBe(201);

    const revoked = await request(app)
      .put(`/api/v1/admin/users/${bob.user.id}/roles`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ roles: ['CUSTOMER'] });
    expect(revoked.status).toBe(200);

    const afterRevoke = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send(eventInput);
    expect(afterRevoke.status).toBe(403);
  });
});

describe('Events & Ticket Types (nghiệp vụ đầu tiên)', () => {
  it('organizer creates PENDING event, admin approves, public search uses raw SQL', async () => {
    const { auth: organizer } = await createUserWithRole('organizer@test.local', 'ORGANIZER');
    const { auth: customer } = await createUserWithRole('customer@test.local', 'CUSTOMER');
    const { auth: admin } = await createUserWithRole('admin@test.local', 'ADMIN');

    const customerCreate = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send(eventInput);
    expect(customerCreate.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${organizer.accessToken}`)
      .send(eventInput);
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('PENDING');
    expect(created.body.data.organizerId).toBe(organizer.user.id);
    const eventId = created.body.data.id as string;

    // Chưa duyệt: công chúng không thấy, organizer/admin thấy.
    const publicBefore = await request(app).get('/api/v1/events');
    expect(publicBefore.body.data.total).toBe(0);
    const ownerBefore = await request(app)
      .get(`/api/v1/events/${eventId}`)
      .set('Authorization', `Bearer ${organizer.accessToken}`);
    expect(ownerBefore.status).toBe(200);

    const mine = await request(app)
      .get('/api/v1/events/mine')
      .set('Authorization', `Bearer ${organizer.accessToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(1);

    const customerReview = await request(app)
      .patch(`/api/v1/admin/events/${eventId}/review`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ status: 'APPROVED' });
    expect(customerReview.status).toBe(403);

    const approved = await request(app)
      .patch(`/api/v1/admin/events/${eventId}/review`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'APPROVED' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');

    const secondReview = await request(app)
      .patch(`/api/v1/admin/events/${eventId}/review`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'REJECTED' });
    expect(secondReview.status).toBe(409);

    // ILIKE SQL thuần theo title/location
    const search = await request(app).get('/api/v1/events?q=conference');
    expect(search.status).toBe(200);
    expect(search.body.data.total).toBe(1);
    const miss = await request(app).get('/api/v1/events?q=khong-ton-tai');
    expect(miss.body.data.total).toBe(0);

    const publicDetail = await request(app).get(`/api/v1/events/${eventId}`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.data.status).toBe('APPROVED');
  });

  it('creates ticket type + inventory atomically and enforces ownership & DB invariant', async () => {
    const { auth: organizer } = await createUserWithRole('organizer@test.local', 'ORGANIZER');
    const { auth: otherOrganizer } = await createUserWithRole('other@test.local', 'ORGANIZER');
    const { auth: admin } = await createUserWithRole('admin@test.local', 'ADMIN');

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${organizer.accessToken}`)
      .send(eventInput);
    const eventId = created.body.data.id as string;

    // Chưa APPROVED thì chưa được tạo loại vé
    const early = await request(app)
      .post(`/api/v1/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${organizer.accessToken}`)
      .send({ name: 'VIP', price: 499000, totalQuantity: 50, limitPerUser: 4 });
    expect(early.status).toBe(409);

    await request(app)
      .patch(`/api/v1/admin/events/${eventId}/review`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'APPROVED' });

    const otherOwner = await request(app)
      .post(`/api/v1/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${otherOrganizer.accessToken}`)
      .send({ name: 'VIP', price: 499000, totalQuantity: 50, limitPerUser: 4 });
    expect(otherOwner.status).toBe(403);

    const badLimit = await request(app)
      .post(`/api/v1/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${organizer.accessToken}`)
      .send({ name: 'VIP', price: 499000, totalQuantity: 2, limitPerUser: 5 });
    expect(badLimit.status).toBe(400);

    const tt = await request(app)
      .post(`/api/v1/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${organizer.accessToken}`)
      .send({ name: 'VIP', price: 499000, totalQuantity: 50, limitPerUser: 4 });
    expect(tt.status).toBe(201);
    expect(tt.body.data.inventory).toEqual({ total: 50, available: 50, reserved: 0, sold: 0 });

    const detail = await request(app).get(`/api/v1/events/${eventId}`);
    expect(detail.body.data.ticketTypes).toHaveLength(1);
    expect(detail.body.data.ticketTypes[0].inventory.available).toBe(50);

    // CHECK constraint của DB chặn phá vỡ bất biến tồn kho
    await expect(
      prisma.inventory.update({
        where: { ticketTypeId: tt.body.data.id },
        data: { available: 10 },
      }),
    ).rejects.toThrow();
  });
});
