import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { seedDefaultUsers } from '../src/utils/seedUsers.js';

let mongod;
const testInviteCode = crypto.randomBytes(8).toString('hex');
const testSeedPasswords = {
  adminPassword: crypto.randomBytes(10).toString('hex'),
  farmerPassword: crypto.randomBytes(10).toString('hex'),
  buyerPassword: crypto.randomBytes(10).toString('hex'),
};

before(async () => {
  env.adminInviteCode = testInviteCode;
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

after(async () => {
  await mongoose.connection.close();
  if (mongod) {
    await mongod.stop();
  }
});

beforeEach(async () => {
  await User.deleteMany({});
});

describe('CropBridge Authentication & Role-Based Access Control', () => {
  const farmerPayload = {
    name: 'Kisan Verma',
    email: 'kisan@vermafarms.in',
    password: 'Password123',
    phone: '+91 98111 22334',
    address: 'Karnal, Haryana',
    role: 'farmer',
  };

  const buyerPayload = {
    name: 'Anjali Mehta',
    email: 'anjali@grainmills.in',
    password: 'Password123',
    phone: '+91 98222 33445',
    address: 'Pune, Maharashtra',
    role: 'buyer',
  };

  it('registers a farmer, hashes password with bcrypt, and returns JWT without password', async () => {
    const res = await request(app).post('/api/auth/register').send(farmerPayload);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, farmerPayload.email);
    assert.equal(res.body.data.user.role, 'farmer');
    assert.equal(res.body.data.user.phone, farmerPayload.phone);
    assert.equal(res.body.data.user.address, farmerPayload.address);
    assert.ok(res.body.data.user.createdAt);
    assert.equal(res.body.data.user.password, undefined);

    const saved = await User.findOne({ email: farmerPayload.email }).select('+password');
    assert.ok(saved);
    assert.notEqual(saved.password, farmerPayload.password);
    assert.match(saved.password, /^\$2[aby]\$/);
    assert.equal(await saved.comparePassword(farmerPayload.password), true);
  });

  it('rejects duplicate email registration and incomplete form payloads', async () => {
    await request(app).post('/api/auth/register').send(farmerPayload);

    const duplicate = await request(app).post('/api/auth/register').send(farmerPayload);
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.success, false);

    const missingFields = await request(app).post('/api/auth/register').send({
      email: 'incomplete@test.com',
      password: '123',
    });
    assert.equal(missingFields.status, 400);
    assert.equal(missingFields.body.success, false);
  });

  it('rejects non-string authentication fields without exposing server errors', async () => {
    const invalidRegister = await request(app).post('/api/auth/register').send({
      name: {},
      email: {},
      password: {},
      phone: {},
      address: {},
      role: {},
    });
    assert.equal(invalidRegister.status, 400);

    const invalidLogin = await request(app).post('/api/auth/login').send({
      email: {},
      password: {},
    });
    assert.equal(invalidLogin.status, 400);
  });

  it('prevents uninvited admin self-registration and allows invited admin registration', async () => {
    const uninvited = await request(app).post('/api/auth/register').send({
      ...buyerPayload,
      email: 'fakeadmin@test.in',
      role: 'admin',
    });
    assert.equal(uninvited.status, 403);

    const wrongInviteCode = await request(app).post('/api/auth/register').send({
      ...buyerPayload,
      email: 'wrongadmin@test.in',
      role: 'admin',
      adminInviteCode: 'incorrect-invite-code',
    });
    assert.equal(wrongInviteCode.status, 403);

    const invited = await request(app).post('/api/auth/register').send({
      ...buyerPayload,
      email: 'realadmin@test.in',
      role: 'admin',
      adminInviteCode: env.adminInviteCode,
    });
    assert.equal(invited.status, 201);
    assert.equal(invited.body.data.user.role, 'admin');
  });

  it('authenticates valid credentials on login, rejects invalid ones, and supports logout', async () => {
    await request(app).post('/api/auth/register').send(buyerPayload);

    const badPass = await request(app).post('/api/auth/login').send({
      email: buyerPayload.email,
      password: 'WrongPassword',
    });
    assert.equal(badPass.status, 401);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: buyerPayload.email,
      password: buyerPayload.password,
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.role, 'buyer');
    assert.ok(loginRes.body.data.token);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.success, true);

    const revoked = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    assert.equal(revoked.status, 401);
  });

  it('uses the HttpOnly auth cookie for session hydration', async () => {
    await request(app).post('/api/auth/register').send(buyerPayload);
    const agent = request.agent(app);

    const loginRes = await agent.post('/api/auth/login').send({
      email: buyerPayload.email,
      password: buyerPayload.password,
    });
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.headers['set-cookie'][0], /cropbridge_auth=/);
    assert.match(loginRes.headers['set-cookie'][0], /HttpOnly/);

    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, buyerPayload.email);
  });

  it('enforces JWT authentication on /api/auth/me and RBAC across Farmer, Buyer, and Admin routes', async () => {
    const unauth = await request(app).get('/api/auth/me');
    assert.equal(unauth.status, 401);

    const invalidJwt = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(invalidJwt.status, 401);

    await seedDefaultUsers(testSeedPasswords);

    const farmerLogin = await request(app).post('/api/auth/login').send({
      email: 'rajendra@patelagro.in',
      password: testSeedPasswords.farmerPassword,
    });
    const farmerToken = farmerLogin.body.data.token;

    const buyerLogin = await request(app).post('/api/auth/login').send({
      email: 'meera@freshbasket.co.in',
      password: testSeedPasswords.buyerPassword,
    });
    const buyerToken = buyerLogin.body.data.token;

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@cropbridge.ag',
      password: testSeedPasswords.adminPassword,
    });
    const adminToken = adminLogin.body.data.token;

    // Authenticated /me check
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${farmerToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.role, 'farmer');

    // Farmer permissions
    assert.equal(
      (await request(app).get('/api/farmer/dashboard').set('Authorization', `Bearer ${farmerToken}`)).status,
      200
    );
    assert.equal(
      (await request(app).get('/api/buyer/dashboard').set('Authorization', `Bearer ${farmerToken}`)).status,
      403
    );
    assert.equal(
      (await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${farmerToken}`)).status,
      403
    );

    // Buyer permissions
    assert.equal(
      (await request(app).get('/api/buyer/dashboard').set('Authorization', `Bearer ${buyerToken}`)).status,
      200
    );
    assert.equal(
      (await request(app).get('/api/farmer/dashboard').set('Authorization', `Bearer ${buyerToken}`)).status,
      403
    );
    assert.equal(
      (await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${buyerToken}`)).status,
      403
    );

    // Admin permissions & user role update
    const adminDash = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminDash.status, 200);
    assert.equal(adminDash.body.data.stats.totalUsers, 4);

    const targetBuyerId = buyerLogin.body.data.user._id;
    const rolePatch = await request(app)
      .patch(`/api/admin/users/${targetBuyerId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'farmer' });
    assert.equal(rolePatch.status, 200);
    assert.equal(rolePatch.body.data.user.role, 'farmer');
  });
});
