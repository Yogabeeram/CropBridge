import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { Crop } from '../src/models/Crop.js';
import { Order } from '../src/models/Order.js';
import { User } from '../src/models/User.js';

let mongod;
const testAdminInviteCode = 'order-test-admin-invite';

before(async () => {
  env.adminInviteCode = testAdminInviteCode;
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([User.init(), Crop.init(), Order.init()]);
});

after(async () => {
  await mongoose.connection.close();
  if (mongod) {
    await mongod.stop();
  }
});

beforeEach(async () => {
  await Order.deleteMany({});
  await Crop.deleteMany({});
  await User.deleteMany({});
});

const registerUser = async (email, role) => {
  const res = await request(app).post('/api/auth/register').send({
    name: `${role} user`,
    email,
    password: 'Password123',
    phone: '+91 98100 00001',
    address: 'Indore, Madhya Pradesh',
    role,
    ...(role === 'admin' ? { adminInviteCode: testAdminInviteCode } : {}),
  });
  assert.equal(res.status, 201);
  if (role === 'farmer') {
    await User.updateOne(
      { _id: res.body.data.user._id },
      { $set: { verificationStatus: 'verified' } }
    );
  }
  return { token: res.body.data.token, user: res.body.data.user };
};

const createOrder = async (farmerId, buyerId, overrides = {}) => {
  const crop = await Crop.create({
    farmerId,
    cropName: 'Order Test Wheat',
    category: 'Grains & Cereals',
    description: 'High-grade wheat stored for full-lot order management tests.',
    quantity: 3000,
    unit: 'kg',
    quality: 'Grade A',
    expectedPrice: 35,
    location: 'Indore, Madhya Pradesh',
    biddingEndTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const createdAt = overrides.createdAt || new Date();
  return Order.create({
    cropId: crop._id,
    bidId: new mongoose.Types.ObjectId(),
    farmerId,
    buyerId,
    quantity: 3000,
    unit: 'kg',
    agreedPrice: 38,
    totalAmount: 114000,
    status: 'confirmed',
    statusHistory: [
      {
        status: 'confirmed',
        changedAt: createdAt,
        changedBy: farmerId,
      },
    ],
    ...overrides,
    createdAt,
  });
};

describe('Order management API', () => {
  it('lists only orders owned by the authenticated buyer or farmer', async () => {
    const farmerA = await registerUser('farmer-a@cropbridge.in', 'farmer');
    const farmerB = await registerUser('farmer-b@cropbridge.in', 'farmer');
    const buyerA = await registerUser('buyer-a@cropbridge.in', 'buyer');
    const buyerB = await registerUser('buyer-b@cropbridge.in', 'buyer');
    const admin = await registerUser('admin@cropbridge.in', 'admin');

    await createOrder(farmerA.user._id, buyerA.user._id);
    await createOrder(farmerA.user._id, buyerB.user._id);
    await createOrder(farmerB.user._id, buyerA.user._id);

    const buyerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${buyerA.token}`);
    assert.equal(buyerOrders.status, 200);
    assert.equal(buyerOrders.body.count, 2);
    assert.ok(
      buyerOrders.body.data.orders.every(
        (order) => order.buyerId === buyerA.user._id
      )
    );

    const farmerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${farmerA.token}`);
    assert.equal(farmerOrders.status, 200);
    assert.equal(farmerOrders.body.count, 2);
    assert.ok(
      farmerOrders.body.data.orders.every(
        (order) => order.farmerId === farmerA.user._id
      )
    );

    const adminOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${admin.token}`);
    assert.equal(adminOrders.status, 403);
  });

  it('allows only the associated buyer and farmer to view order details', async () => {
    const farmer = await registerUser('detail-farmer@cropbridge.in', 'farmer');
    const buyer = await registerUser('detail-buyer@cropbridge.in', 'buyer');
    const otherFarmer = await registerUser('other-farmer@cropbridge.in', 'farmer');
    const otherBuyer = await registerUser('other-buyer@cropbridge.in', 'buyer');
    const admin = await registerUser('detail-admin@cropbridge.in', 'admin');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const buyerDetail = await request(app)
      .get(`/api/orders/${order._id}`)
      .set('Authorization', `Bearer ${buyer.token}`);
    assert.equal(buyerDetail.status, 200);
    assert.equal(buyerDetail.body.data.order.cropId.cropName, 'Order Test Wheat');
    assert.equal(buyerDetail.body.data.order.totalAmount, 114000);

    const farmerDetail = await request(app)
      .get(`/api/orders/${order._id}`)
      .set('Authorization', `Bearer ${farmer.token}`);
    assert.equal(farmerDetail.status, 200);

    const unauthorizedBuyer = await request(app)
      .get(`/api/orders/${order._id}`)
      .set('Authorization', `Bearer ${otherBuyer.token}`);
    assert.equal(unauthorizedBuyer.status, 404);

    const unauthorizedFarmer = await request(app)
      .get(`/api/orders/${order._id}`)
      .set('Authorization', `Bearer ${otherFarmer.token}`);
    assert.equal(unauthorizedFarmer.status, 404);

    const adminDetail = await request(app)
      .get(`/api/orders/${order._id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    assert.equal(adminDetail.status, 403);

    const invalidId = await request(app)
      .get('/api/orders/not-an-object-id')
      .set('Authorization', `Bearer ${buyer.token}`);
    assert.equal(invalidId.status, 400);
  });

  it('allows farmers to advance orders through each valid status while preserving history and timestamps', async () => {
    const farmer = await registerUser('status-farmer@cropbridge.in', 'farmer');
    const buyer = await registerUser('status-buyer@cropbridge.in', 'buyer');
    const originalCreatedAt = new Date(Date.now() - 60 * 1000);
    const order = await createOrder(farmer.user._id, buyer.user._id, {
      createdAt: originalCreatedAt,
      paymentStatus: 'paid',
    });

    for (const [status, historyLength] of [
      ['processing', 2],
      ['ready_for_pickup', 3],
      ['in_transit', 4],
      ['delivered', 5],
    ]) {
      const res = await request(app)
        .patch(`/api/orders/${order._id}/status`)
        .set('Authorization', `Bearer ${farmer.token}`)
        .send({ status });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.order.status, status);
      assert.equal(res.body.data.order.statusHistory.length, historyLength);
    }

    const savedOrder = await Order.findById(order._id);
    assert.equal(savedOrder.createdAt.getTime(), originalCreatedAt.getTime());
    assert.ok(savedOrder.updatedAt >= originalCreatedAt);
    assert.deepEqual(
      savedOrder.statusHistory.map((entry) => entry.status),
      ['confirmed', 'processing', 'ready_for_pickup', 'in_transit', 'delivered']
    );
    assert.ok(
      savedOrder.statusHistory
        .slice(1)
        .every((entry) => entry.changedBy.toString() === farmer.user._id)
    );
  });

  it('starts a transition history for existing orders that have no recorded status events', async () => {
    const farmer = await registerUser('legacy-farmer@cropbridge.in', 'farmer');
    const buyer = await registerUser('legacy-buyer@cropbridge.in', 'buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id, {
      statusHistory: [],
      paymentStatus: 'paid',
    });

    const originalCreatedAt = order.createdAt;
    const res = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'processing' });

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.data.order.statusHistory.map((entry) => entry.status),
      ['confirmed', 'processing']
    );
    assert.equal(
      new Date(res.body.data.order.statusHistory[0].changedAt).getTime(),
      originalCreatedAt.getTime()
    );
    assert.equal(
      new Date(res.body.data.order.createdAt).getTime(),
      originalCreatedAt.getTime()
    );
  });

  it('rejects buyer updates, foreign farmer updates, invalid jumps, and transitions out of terminal statuses', async () => {
    const farmer = await registerUser('guard-farmer@cropbridge.in', 'farmer');
    const otherFarmer = await registerUser('guard-other-farmer@cropbridge.in', 'farmer');
    const buyer = await registerUser('guard-buyer@cropbridge.in', 'buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id, {
      paymentStatus: 'paid',
    });

    const buyerUpdate = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ status: 'processing' });
    assert.equal(buyerUpdate.status, 403);

    const unauthenticated = await request(app)
      .get('/api/orders/my');
    assert.equal(unauthenticated.status, 401);

    const missingStatus = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send();
    assert.equal(missingStatus.status, 400);

    const foreignFarmerUpdate = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${otherFarmer.token}`)
      .send({ status: 'processing' });
    assert.equal(foreignFarmerUpdate.status, 404);

    const invalidStatus = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'cancelled' });
    assert.equal(invalidStatus.status, 400);

    const skippedStatus = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'ready_for_pickup' });
    assert.equal(skippedStatus.status, 400);

    const acceptedStatus = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'processing' });
    assert.equal(acceptedStatus.status, 200);

    const backwardsStatus = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'confirmed' });
    assert.equal(backwardsStatus.status, 400);

    const terminalOrder = await createOrder(farmer.user._id, buyer.user._id, {
      status: 'cancelled',
      statusHistory: [],
    });
    const terminalUpdate = await request(app)
      .patch(`/api/orders/${terminalOrder._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'processing' });
    assert.equal(terminalUpdate.status, 400);
  });
});
