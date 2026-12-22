import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { initSocket, notificationRoomForUser } from '../src/config/socket.js';
import { Bid } from '../src/models/Bid.js';
import { Crop } from '../src/models/Crop.js';
import { Order } from '../src/models/Order.js';
import { Payment } from '../src/models/Payment.js';
import { Transport } from '../src/models/Transport.js';
import { User } from '../src/models/User.js';

let mongod;
let nextUserId = 0;
const adminInviteCode = crypto.randomBytes(12).toString('hex');

before(async () => {
  env.adminInviteCode = adminInviteCode;
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    User.init(),
    Crop.init(),
    Bid.init(),
    Order.init(),
    Payment.init(),
    Transport.init(),
  ]);
});

after(async () => {
  await mongoose.connection.close();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await Transport.deleteMany({});
  await Payment.deleteMany({});
  await Order.deleteMany({});
  await Bid.deleteMany({});
  await Crop.deleteMany({});
  await User.deleteMany({});
});

const registerUser = async (role) => {
  nextUserId += 1;
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      name: `${role} admin test ${nextUserId}`,
      email: `${role}-${nextUserId}@admin.cropbridge.in`,
      password: 'Password123',
      phone: '+91 98100 00001',
      address: 'Indore, Madhya Pradesh',
      role,
      ...(role === 'admin' ? { adminInviteCode } : {}),
    });
  assert.equal(response.status, 201);
  return {
    token: response.body.data.token,
    user: response.body.data.user,
  };
};

const createCrop = (farmerId, overrides = {}) =>
  Crop.create({
    farmerId,
    cropName: 'Admin Test Wheat',
    category: 'Grains & Cereals',
    description: 'Crop listing used for admin analytics and monitoring tests.',
    quantity: 300,
    unit: 'kg',
    quality: 'Grade A',
    expectedPrice: 40,
    location: 'Indore, Madhya Pradesh',
    biddingEndTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
    ...overrides,
  });

const createBid = (crop, buyerId, overrides = {}) =>
  Bid.create({
    cropId: crop._id,
    farmerId: crop.farmerId,
    buyerId,
    bidAmount: 42,
    quantity: crop.quantity,
    ...overrides,
  });

const createOrder = (crop, bid, farmerId, buyerId, overrides = {}) =>
  Order.create({
    cropId: crop._id,
    bidId: bid._id,
    farmerId,
    buyerId,
    quantity: crop.quantity,
    unit: crop.unit,
    agreedPrice: bid.bidAmount,
    totalAmount: crop.quantity * bid.bidAmount,
    status: 'confirmed',
    paymentStatus: 'pending',
    ...overrides,
  });

const authGet = (path, token) =>
  request(app).get(path).set('Authorization', `Bearer ${token}`);

const authPatch = (path, token, body) =>
  request(app).patch(path).set('Authorization', `Bearer ${token}`).send(body);

describe('Admin verification, analytics, and monitoring', () => {
  it('returns live platform statistics and recent activity from MongoDB records', async () => {
    const admin = await registerUser('admin');
    const pendingFarmer = await registerUser('farmer');
    const verifiedFarmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    await User.updateOne(
      { _id: verifiedFarmer.user._id },
      { $set: { verificationStatus: 'verified' } }
    );
    await User.collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      name: 'Legacy Farmer',
      email: 'legacy-farmer@admin.cropbridge.in',
      phone: '+91 98100 00002',
      address: 'Dewas, Madhya Pradesh',
      role: 'farmer',
      createdAt: new Date(),
    });

    const activeCrop = await createCrop(pendingFarmer.user._id);
    const soldCrop = await createCrop(verifiedFarmer.user._id, {
      cropName: 'Admin Test Sold Crop',
      status: 'sold',
    });
    const pendingBid = await createBid(activeCrop, buyer.user._id);
    const acceptedBid = await createBid(soldCrop, buyer.user._id, {
      status: 'accepted',
    });
    const order = await createOrder(
      soldCrop,
      acceptedBid,
      verifiedFarmer.user._id,
      buyer.user._id,
      { paymentStatus: 'paid' }
    );
    await Payment.create([
      {
        orderId: order._id,
        buyerId: buyer.user._id,
        amount: 1260000,
        paymentMethod: 'UPI',
        status: 'paid',
        transactionId: 'CBDEMO-ADMIN-PAID',
        paidAt: new Date(),
      },
      {
        orderId: order._id,
        buyerId: buyer.user._id,
        amount: 1260000,
        paymentMethod: 'CARD',
        status: 'failed',
        transactionId: 'CBDEMO-ADMIN-FAILED',
        failureReason: 'Simulated failure',
      },
    ]);
    await Transport.create({
      orderId: order._id,
      farmerId: verifiedFarmer.user._id,
      buyerId: buyer.user._id,
      transporterName: 'Narmada Logistics',
      transporterPhone: '+91 98765 43210',
      vehicleNumber: 'MP09 AB 1234',
      vehicleType: 'Truck',
      pickupLocation: 'Indore Farm Gate',
      deliveryLocation: 'Bhopal Wholesale Market',
      estimatedDeliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'assigned',
    });

    const response = await authGet('/api/admin/dashboard', admin.token);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data.stats, {
      totalUsers: 5,
      farmersCount: 3,
      buyersCount: 1,
      adminsCount: 1,
      pendingFarmersCount: 2,
      verifiedFarmersCount: 1,
      totalCropListings: 2,
      activeCrops: 1,
      soldCrops: 1,
      totalBids: 2,
      totalOrders: 1,
      successfulPaymentsCount: 1,
      failedPaymentsCount: 1,
      transportAssignments: 1,
    });
    assert.ok(response.body.data.recentActivity.length > 0);
    assert.equal(response.body.data.users[0].password, undefined);
    assert.equal(pendingBid.status, 'pending');
  });

  it('protects all admin endpoints from unauthenticated and non-admin users', async () => {
    const admin = await registerUser('admin');
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const adminEndpoints = [
      ['/api/admin/dashboard', 'get'],
      ['/api/admin/users', 'get'],
      [`/api/admin/users/${farmer.user._id}`, 'get'],
      ['/api/admin/farmers/verifications', 'get'],
      ['/api/admin/records/crops', 'get'],
    ];

    for (const [path, method] of adminEndpoints) {
      const requestForPath = method === 'get' ? request(app).get(path) : request(app).patch(path);
      assert.equal((await requestForPath).status, 401);
      assert.equal((await authGet(path, farmer.token)).status, 403);
      assert.equal((await authGet(path, buyer.token)).status, 403);
    }

    const allowed = await authGet('/api/admin/users', admin.token);
    assert.equal(allowed.status, 200);
  });

  it('approves a pending farmer and records review time and authenticated admin ID', async () => {
    const admin = await registerUser('admin');
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');

    assert.equal(farmer.user.verificationStatus, 'pending');
    const pending = await authGet('/api/admin/farmers/verifications', admin.token);
    assert.equal(pending.status, 200);
    assert.equal(pending.body.data.farmers.length, 1);
    assert.equal(pending.body.data.farmers[0].verificationStatus, 'pending');

    const approved = await authPatch(
      `/api/admin/farmers/${farmer.user._id}/verification`,
      admin.token,
      { status: 'verified' }
    );
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.farmer.verificationStatus, 'verified');
    assert.ok(approved.body.data.farmer.verificationReviewedAt);
    assert.equal(
      approved.body.data.farmer.verificationReviewedBy._id,
      admin.user._id
    );

    const savedFarmer = await User.findById(farmer.user._id);
    assert.equal(savedFarmer.verificationStatus, 'verified');
    assert.equal(String(savedFarmer.verificationReviewedBy), admin.user._id);
    assert.ok(savedFarmer.verificationReviewedAt);
    const repeatedReview = await authPatch(
      `/api/admin/farmers/${farmer.user._id}/verification`,
      admin.token,
      { status: 'verified' }
    );
    assert.equal(repeatedReview.status, 409);

    const buyerProfile = await authGet('/api/auth/me', buyer.token);
    assert.equal(buyerProfile.body.data.user.verificationStatus, undefined);
    assert.equal(buyerProfile.body.data.user.verificationRejectionReason, undefined);
  });

  it('rejects a farmer only with a reason and denies non-admin approval attempts', async () => {
    const admin = await registerUser('admin');
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');

    const unauthorized = await authPatch(
      `/api/admin/farmers/${farmer.user._id}/verification`,
      buyer.token,
      { status: 'verified' }
    );
    const missingReason = await authPatch(
      `/api/admin/farmers/${farmer.user._id}/verification`,
      admin.token,
      { status: 'rejected', reason: '  ' }
    );
    assert.equal(unauthorized.status, 403);
    assert.equal(missingReason.status, 400);
    assert.equal(
      (await User.findById(farmer.user._id)).verificationStatus,
      'pending'
    );

    const rejected = await authPatch(
      `/api/admin/farmers/${farmer.user._id}/verification`,
      admin.token,
      { status: 'rejected', reason: 'Profile details need clarification.' }
    );
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.farmer.verificationStatus, 'rejected');
    assert.equal(
      rejected.body.data.farmer.verificationRejectionReason,
      'Profile details need clarification.'
    );
    assert.ok(rejected.body.data.farmer.verificationReviewedAt);
  });

  it('searches and filters users by role and account status', async () => {
    const admin = await registerUser('admin');
    const activeFarmer = await registerUser('farmer');
    const inactiveFarmer = await registerUser('farmer');
    await registerUser('buyer');
    await authPatch(
      `/api/admin/users/${inactiveFarmer.user._id}/status`,
      admin.token,
      { accountStatus: 'inactive' }
    );

    const filtered = await authGet(
      `/api/admin/users?role=farmer&accountStatus=inactive&search=${encodeURIComponent(inactiveFarmer.user.name)}`,
      admin.token
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.data.pagination.total, 1);
    assert.equal(filtered.body.data.users[0]._id, inactiveFarmer.user._id);

    const emailSearch = await authGet(
      `/api/admin/users?search=${encodeURIComponent(activeFarmer.user.email)}`,
      admin.token
    );
    assert.equal(emailSearch.body.data.pagination.total, 1);
    assert.equal(emailSearch.body.data.users[0]._id, activeFarmer.user._id);

    const invalidRole = await authGet('/api/admin/users?role=superadmin', admin.token);
    assert.equal(invalidRole.status, 400);
  });

  it('prevents self-deactivation and blocks a deactivated user from login and APIs', async () => {
    const admin = await registerUser('admin');
    const buyer = await registerUser('buyer');
    const farmer = await registerUser('farmer');

    const selfDeactivation = await authPatch(
      `/api/admin/users/${admin.user._id}/status`,
      admin.token,
      { accountStatus: 'inactive' }
    );
    const selfRoleChange = await authPatch(
      `/api/admin/users/${admin.user._id}/role`,
      admin.token,
      { role: 'buyer' }
    );
    assert.equal(selfDeactivation.status, 400);
    assert.equal(selfRoleChange.status, 400);

    const httpServer = createServer(app);
    const socketServer = initSocket(httpServer);
    let buyerSocket;
    let farmerSocket;
    try {
      await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
      const socketUrl = `http://127.0.0.1:${httpServer.address().port}`;
      buyerSocket = createSocketClient(socketUrl, {
        auth: { token: buyer.token },
        transports: ['websocket'],
      });
      farmerSocket = createSocketClient(socketUrl, {
        auth: { token: farmer.token },
        transports: ['websocket'],
      });
      await Promise.all(
        [buyerSocket, farmerSocket].map(
          (socket) =>
            new Promise((resolve, reject) => {
              socket.once('connect', resolve);
              socket.once('connect_error', reject);
            })
        )
      );
      assert.equal(
        socketServer.sockets.adapter.rooms.has(
          notificationRoomForUser(buyer.user._id)
        ),
        true
      );

      const buyerDisconnected = new Promise((resolve) =>
        buyerSocket.once('disconnect', resolve)
      );
      const deactivated = await authPatch(
        `/api/admin/users/${buyer.user._id}/status`,
        admin.token,
        { accountStatus: 'inactive' }
      );
      assert.equal(deactivated.status, 200);
      assert.equal(deactivated.body.data.user.accountStatus, 'inactive');
      await buyerDisconnected;
      assert.equal(buyerSocket.connected, false);
      assert.equal(farmerSocket.connected, true);

      const existingTokenRequest = await authGet('/api/auth/me', buyer.token);
      const login = await request(app).post('/api/auth/login').send({
        email: buyer.user.email,
        password: 'Password123',
      });
      assert.equal(existingTokenRequest.status, 403);
      assert.equal(login.status, 403);
    } finally {
      buyerSocket?.disconnect();
      farmerSocket?.disconnect();
      await new Promise((resolve) => socketServer.close(resolve));
    }
  });

  it('lists platform records read-only and leaves historical records unchanged', async () => {
    const admin = await registerUser('admin');
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const crop = await createCrop(farmer.user._id, { status: 'sold' });
    const bid = await createBid(crop, buyer.user._id, { status: 'accepted' });
    const order = await createOrder(crop, bid, farmer.user._id, buyer.user._id, {
      paymentStatus: 'paid',
      status: 'processing',
    });
    const payment = await Payment.create({
      orderId: order._id,
      buyerId: buyer.user._id,
      amount: 1260000,
      paymentMethod: 'UPI',
      status: 'paid',
      transactionId: 'CBDEMO-READONLY',
      paidAt: new Date(),
    });
    const transport = await Transport.create({
      orderId: order._id,
      farmerId: farmer.user._id,
      buyerId: buyer.user._id,
      transporterName: 'Narmada Logistics',
      transporterPhone: '+91 98765 43210',
      vehicleNumber: 'MP09 AB 1234',
      vehicleType: 'Truck',
      pickupLocation: 'Indore Farm Gate',
      deliveryLocation: 'Bhopal Wholesale Market',
      estimatedDeliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'assigned',
    });

    const before = {
      crop: await Crop.findById(crop._id).lean(),
      bid: await Bid.findById(bid._id).lean(),
      order: await Order.findById(order._id).lean(),
      payment: await Payment.findById(payment._id).lean(),
      transport: await Transport.findById(transport._id).lean(),
    };

    for (const type of ['crops', 'bids', 'orders', 'payments', 'transports']) {
      const response = await authGet(`/api/admin/records/${type}`, admin.token);
      assert.equal(response.status, 200);
      assert.equal(response.body.data.records.length, 1);
    }
    const transportRecord = await authGet(
      '/api/admin/records/transports',
      admin.token
    );
    assert.equal(
      transportRecord.body.data.records[0].transporterPhone,
      undefined
    );

    const after = {
      crop: await Crop.findById(crop._id).lean(),
      bid: await Bid.findById(bid._id).lean(),
      order: await Order.findById(order._id).lean(),
      payment: await Payment.findById(payment._id).lean(),
      transport: await Transport.findById(transport._id).lean(),
    };
    for (const key of Object.keys(before)) {
      assert.deepEqual(after[key], before[key]);
    }
  });
});
