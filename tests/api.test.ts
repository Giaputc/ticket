import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/common/utils/password.js';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

async function registerUser(email: string, name = 'Test User') {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ email, name, password: 'Password@123' });
  expect(res.status).toBe(201);
  return res.body.data as AuthPayload;
}

async function createAdmin() {
  const passwordHash = await hashPassword('Admin@12345');
  const user = await prisma.user.create({
    data: { email: 'admin@test.local', name: 'Admin', role: 'ADMIN', passwordHash },
  });
  return user;
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await prisma.refreshToken.deleteMany();
  await prisma.task.deleteMany();
  await prisma.user.deleteMany();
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
  it('registers, logs in and never leaks passwordHash', async () => {
    const registered = await registerUser('alice@test.local', 'Alice');
    expect(registered.user.email).toBe('alice@test.local');
    expect(registered.user.role).toBe('USER');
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
  it('forbids USER from listing users and escalated role updates', async () => {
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

    const escalate = await request(app)
      .patch(`/api/v1/users/${alice.user.id}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ role: 'ADMIN' });
    expect(escalate.status).toBe(403);

    const selfUpdate = await request(app)
      .patch(`/api/v1/users/${alice.user.id}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ name: 'Alice Updated' });
    expect(selfUpdate.status).toBe(200);
    expect(selfUpdate.body.data.name).toBe('Alice Updated');
    expect(selfUpdate.body.data).not.toHaveProperty('passwordHash');
  });

  it('allows ADMIN to list, promote and delete users', async () => {
    const admin = await createAdmin();
    const bob = await registerUser('bob@test.local');
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: admin.email, password: 'Admin@12345' });
    const token = adminLogin.body.data.accessToken as string;

    const list = await request(app).get('/api/v1/users').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.total).toBe(2);

    const promote = await request(app)
      .patch(`/api/v1/users/${bob.user.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'ADMIN' });
    expect(promote.status).toBe(200);
    expect(promote.body.data.role).toBe('ADMIN');

    const selfDelete = await request(app)
      .delete(`/api/v1/users/${admin.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(selfDelete.status).toBe(400);

    const remove = await request(app)
      .delete(`/api/v1/users/${bob.user.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(remove.status).toBe(200);
  });
});

describe('Tasks (Prisma + raw SQL)', () => {
  it('performs CRUD, ownership checks and admin override', async () => {
    const alice = await registerUser('alice@test.local');
    const bob = await registerUser('bob@test.local');
    const admin = await createAdmin();
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: admin.email, password: 'Admin@12345' });
    const adminToken = adminLogin.body.data.accessToken as string;

    const created = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ title: 'Write tests', description: 'Integration suite', status: 'IN_PROGRESS' });
    expect(created.status).toBe(201);
    const taskId = created.body.data.id as string;
    expect(created.body.data.ownerId).toBe(alice.user.id);

    const bobAccess = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${bob.accessToken}`);
    expect(bobAccess.status).toBe(403);

    const adminAccess = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAccess.status).toBe(200);

    const updated = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ status: 'DONE' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.status).toBe('DONE');

    // SQL thuần: tìm kiếm ILIKE
    const search = await request(app)
      .get('/api/v1/tasks?q=integration')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(search.status).toBe(200);
    expect(search.body.data.total).toBe(1);

    // SQL thuần: GROUP BY status
    const stats = await request(app)
      .get('/api/v1/tasks/stats')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data).toEqual([{ status: 'DONE', count: 1 }]);

    const deleted = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(deleted.status).toBe(200);

    const missing = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${alice.accessToken}`);
    expect(missing.status).toBe(404);
  });
});
