import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { io as createSocketClient } from 'socket.io-client';
import app from '../src/app.js';
import { initSocket } from '../src/config/socket.js';
import { Bid } from '../src/models/Bid.js';
import { Crop } from '../src/models/Crop.js';
import { Notification } from '../src/models/Notification.js';
import { Order } from '../src/models/Order.js';
import { Payment } from '../src/models/Payment.js';
import { Transport } from '../src/models/Transport.js';
import { User } from '../src/models/User.js';
import { createAndEmitNotification } from '../src/services/notification.service.js';

let replSet;
let nextUserId = 0;
let nextNotificationId = 0;

before(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    User.init(),
    Crop.init(),
    Bid.init(),
    Order.init(),
    Payment.init(),
    Transport.init(),
    Notification.init(),
  ]);
});

after(async () => {
  await mongoose.connection.close();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  await Notification.deleteMany({});
  await Transport.deleteMany({});
  await Payment.deleteMany({});
  await Order.deleteMany({});
  await Bid.deleteMany({});
  await Crop.deleteMany({});
  await User.deleteMany({});
});

const registerUser = async (role) => {
  nextUserId += 1;
  const response = await request(app).post('/api/auth/register').send({
    name: `${role} notification tester`,
    email: `${role}-${nextUserId}@notifications.cropbridge.in`,
    password: 'Password123',
    phone: '+91 98100 00001',
    address: 'Indore, Madhya Pradesh',
    role,
  });
  assert.equal(response.status, 201);
  if (role === 'farmer') {
    await User.updateOne(
      { _id: response.body.data.user._id },
      { $set: { verificationStatus: 'verified' } }
    );
  }
  return {
    token: response.body.data.token,
    user: response.body.data.user,
  };
};

const createCrop = (farmerId, overrides = {}) =>
  Crop.create({
    farmerId,
    cropName: 'Notification Test Wheat',
    category: 'Grains & Cereals',
    description: 'A complete crop listing used to verify notifications.',
    quantity: 300,
    unit: 'kg',
    quality: 'Grade A',
    expectedPrice: 35,
    location: 'Indore, Madhya Pradesh',
    biddingEndTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
    ...overrides,
  });

const createBid = (crop, buyerId, overrides = {}) =>
  Bid.create({
    cropId: crop._id,
    buyerId,
    farmerId: crop.farmerId,
    bidAmount: 40,
    quantity: crop.quantity,
    status: 'pending',
    ...overrides,
  });

const createOrder = (farmerId, buyerId, overrides = {}) =>
  Order.create({
    cropId: new mongoose.Types.ObjectId(),
    bidId: new mongoose.Types.ObjectId(),
    farmerId,
    buyerId,
    quantity: 300,
    unit: 'kg',
    agreedPrice: 40,
    totalAmount: 12000,
    status: 'confirmed',
    paymentStatus: 'pending',
    ...overrides,
  });

const createTestNotification = (user, overrides = {}) => {
  nextNotificationId += 1;
  return createAndEmitNotification({
    recipientId: user.user._id,
    recipientRole: user.user.role,
    type: 'new_bid',
    title: 'Test notification',
    message: 'A notification used for ownership tests.',
    relatedEntityType: 'bid',
    relatedEntityId: new mongoose.Types.ObjectId(),
    idempotencyKey: `test:${nextNotificationId}`,
    ...overrides,
  });
};

const createPaymentAttempt = (token, orderId) =>
  request(app)
    .post(`/api/payments/orders/${orderId}/create`)
    .set('Authorization', `Bearer ${token}`)
    .send({ paymentMethod: 'UPI' });

const simulatePayment = (token, paymentId, outcome) =>
  request(app)
    .post(`/api/payments/${paymentId}/simulate`)
    .set('Authorization', `Bearer ${token}`)
    .send({ outcome });

const assignTransport = (token, orderId) =>
  request(app)
    .post(`/api/transports/orders/${orderId}`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      transporterName: 'Narmada Logistics',
      transporterPhone: '+91 98765 43210',
      vehicleNumber: 'MP09 AB 1234',
      vehicleType: 'Truck',
      pickupLocation: 'Indore Farm Gate',
      deliveryLocation: 'Bhopal Wholesale Market',
      estimatedDeliveryDate: new Date(
        Date.now() + 2 * 24 * 60 * 60 * 1000
      ).toISOString(),
    });

const updateTransportStatus = (token, transportId, status) =>
  request(app)
    .patch(`/api/transports/${transportId}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send({ status, location: 'Indore Transport Hub', note: 'Milestone update.' });

const notificationList = (token, params = {}) =>
  request(app)
    .get('/api/notifications')
    .query(params)
    .set('Authorization', `Bearer ${token}`);

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const connectClient = (url, token) => {
  const socket = createSocketClient(url, {
    auth: token ? { token } : {},
    transports: ['websocket'],
    reconnection: false,
    timeout: 5000,
  });
  return {
    socket,
    connected: new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Socket connection timed out.')),
        6000
      );
      socket.once('connect', () => {
        clearTimeout(timeout);
        resolve();
      });
      socket.once('connect_error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    }),
  };
};

describe('Notification persistence, APIs, and real-time delivery', () => {
  it('creates a farmer notification after a valid new bid, but not after a rejected bid request', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const crop = await createCrop(farmer.user._id);

    const invalidBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: crop._id, bidAmount: 40, quantity: crop.quantity - 1 });
    assert.equal(invalidBid.status, 400);
    assert.equal(await Notification.countDocuments(), 0);

    const placedBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: crop._id, bidAmount: 40, quantity: crop.quantity });
    assert.equal(placedBid.status, 201);

    const notifications = await Notification.find({
      recipientId: farmer.user._id,
    }).lean();
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].type, 'new_bid');
    assert.equal(notifications[0].relatedEntityType, 'bid');
    assert.equal(String(notifications[0].relatedEntityId), placedBid.body.data.bid._id);
  });

  it('notifies the accepted buyer and only buyers whose sibling bids were rejected', async () => {
    const farmer = await registerUser('farmer');
    const acceptedBuyer = await registerUser('buyer');
    const siblingBuyer = await registerUser('buyer');
    const unrelatedBuyer = await registerUser('buyer');
    const crop = await createCrop(farmer.user._id);
    const acceptedBid = await createBid(crop, acceptedBuyer.user._id);
    const siblingBid = await createBid(crop, siblingBuyer.user._id, {
      bidAmount: 39,
    });

    const accepted = await request(app)
      .patch(`/api/bids/${acceptedBid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });

    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.data.rejectedCount, 1);
    assert.deepEqual(
      (
        await Notification.find({ recipientId: acceptedBuyer.user._id })
          .select('type relatedEntityId')
          .lean()
      ).map((item) => ({
        type: item.type,
        relatedEntityId: String(item.relatedEntityId),
      })),
      [{ type: 'bid_accepted', relatedEntityId: String(acceptedBid._id) }]
    );
    const rejectedNotification = await Notification.findOne({
      recipientId: siblingBuyer.user._id,
    }).lean();
    assert.equal(rejectedNotification.type, 'bid_rejected');
    assert.equal(String(rejectedNotification.relatedEntityId), String(siblingBid._id));
    assert.equal(
      await Notification.countDocuments({ recipientId: unrelatedBuyer.user._id }),
      0
    );
  });

  it('notifies the farmer on successful payment and the buyer on failed payment', async () => {
    const farmer = await registerUser('farmer');
    const successfulBuyer = await registerUser('buyer');
    const failedBuyer = await registerUser('buyer');
    const successfulOrder = await createOrder(
      farmer.user._id,
      successfulBuyer.user._id
    );
    const failedOrder = await createOrder(
      farmer.user._id,
      failedBuyer.user._id
    );

    const successfulAttempt = await createPaymentAttempt(
      successfulBuyer.token,
      successfulOrder._id
    );
    const success = await simulatePayment(
      successfulBuyer.token,
      successfulAttempt.body.data.payment._id,
      'SUCCESS'
    );
    const failedAttempt = await createPaymentAttempt(
      failedBuyer.token,
      failedOrder._id
    );
    const failure = await simulatePayment(
      failedBuyer.token,
      failedAttempt.body.data.payment._id,
      'FAILURE'
    );

    assert.equal(success.status, 200);
    assert.equal(failure.status, 200);
    assert.equal(
      await Notification.countDocuments({
        recipientId: farmer.user._id,
        type: 'payment_success',
        relatedEntityId: successfulAttempt.body.data.payment._id,
      }),
      1
    );
    assert.equal(
      await Notification.countDocuments({
        recipientId: failedBuyer.user._id,
        type: 'payment_failed',
        relatedEntityId: failedAttempt.body.data.payment._id,
      }),
      1
    );
    assert.equal(
      await Notification.countDocuments({
        recipientId: successfulBuyer.user._id,
        type: 'payment_success',
      }),
      0
    );
  });

  it('notifies the buyer when transport is assigned and when its status advances', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id, {
      paymentStatus: 'paid',
    });

    const assignment = await assignTransport(farmer.token, order._id);
    assert.equal(assignment.status, 201);
    const transportId = assignment.body.data.transport._id;
    const pickedUp = await updateTransportStatus(
      farmer.token,
      transportId,
      'picked_up'
    );
    assert.equal(pickedUp.status, 200);

    const notifications = await Notification.find({
      recipientId: buyer.user._id,
    })
      .sort({ createdAt: 1 })
      .lean();
    assert.deepEqual(
      notifications.map((item) => item.type),
      ['transport_assigned', 'transport_status_updated']
    );
    assert.equal(
      notifications.every(
        (item) => String(item.relatedEntityId) === String(transportId)
      ),
      true
    );
  });

  it('returns only the authenticated user’s notifications with pagination and unread count', async () => {
    const owner = await registerUser('buyer');
    const other = await registerUser('buyer');
    await createTestNotification(owner);
    await createTestNotification(owner);
    await createTestNotification(other);

    const response = await notificationList(owner.token, { page: 1, limit: 1 });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.notifications.length, 1);
    assert.equal(response.body.data.pagination.total, 2);
    assert.equal(response.body.data.pagination.pages, 2);
    assert.equal(response.body.data.unreadCount, 2);
    assert.equal(response.body.data.notifications[0].recipientId, undefined);
    assert.equal(response.body.data.notifications[0].idempotencyKey, undefined);

    const invalidPage = await notificationList(owner.token, { page: 0 });
    assert.equal(invalidPage.status, 400);
    const unauthenticated = await request(app).get('/api/notifications');
    assert.equal(unauthenticated.status, 401);
  });

  it('prevents reading or deleting another user’s notification and marks all only for the owner', async () => {
    const owner = await registerUser('buyer');
    const other = await registerUser('buyer');
    const ownerNotification = await createTestNotification(owner);
    const otherNotification = await createTestNotification(other);

    const ownerRead = await request(app)
      .patch(`/api/notifications/${ownerNotification._id}/read`)
      .set('Authorization', `Bearer ${owner.token}`);
    const otherRead = await request(app)
      .patch(`/api/notifications/${otherNotification._id}/read`)
      .set('Authorization', `Bearer ${owner.token}`);
    const otherDelete = await request(app)
      .delete(`/api/notifications/${otherNotification._id}`)
      .set('Authorization', `Bearer ${owner.token}`);

    assert.equal(ownerRead.status, 200);
    assert.ok(ownerRead.body.data.notification.readAt);
    assert.equal(otherRead.status, 404);
    assert.equal(otherDelete.status, 404);

    await createTestNotification(owner);
    const markAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(markAll.status, 200);
    assert.equal(markAll.body.data.modifiedCount, 1);
    assert.equal(
      await Notification.countDocuments({
        recipientId: owner.user._id,
        isRead: false,
      }),
      0
    );
    assert.equal(
      await Notification.countDocuments({
        recipientId: other.user._id,
        isRead: false,
      }),
      1
    );
    const ownDelete = await request(app)
      .delete(`/api/notifications/${ownerNotification._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(ownDelete.status, 200);
  });

  it('deduplicates retries using the event idempotency key', async () => {
    const recipient = await registerUser('farmer');
    const payload = {
      recipientId: recipient.user._id,
      recipientRole: 'farmer',
      type: 'new_bid',
      title: 'New buyer bid',
      message: 'A buyer placed a bid on your crop.',
      relatedEntityType: 'bid',
      relatedEntityId: new mongoose.Types.ObjectId(),
      idempotencyKey: 'same-business-event',
    };

    await createAndEmitNotification(payload);
    await createAndEmitNotification(payload);

    assert.equal(
      await Notification.countDocuments({
        idempotencyKey: 'same-business-event',
      }),
      1
    );
  });

  it('authenticates sockets and emits notifications only to the recipient private room', async () => {
    const recipient = await registerUser('buyer');
    const otherUser = await registerUser('buyer');
    const httpServer = createServer();
    const ioServer = initSocket(httpServer);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const address = httpServer.address();
    const socketUrl = `http://127.0.0.1:${address.port}`;

    const unauthenticated = createSocketClient(socketUrl, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 5000,
    });
    const authenticationError = await new Promise((resolve) => {
      unauthenticated.once('connect_error', resolve);
      unauthenticated.once('connect', () => resolve(null));
    });
    assert.ok(authenticationError);
    unauthenticated.disconnect();

    const invalidTokenSocket = createSocketClient(socketUrl, {
      auth: { token: 'not-a-valid-jwt' },
      transports: ['websocket'],
      reconnection: false,
      timeout: 5000,
    });
    const invalidTokenError = await new Promise((resolve) => {
      invalidTokenSocket.once('connect_error', resolve);
      invalidTokenSocket.once('connect', () => resolve(null));
    });
    assert.ok(invalidTokenError);
    invalidTokenSocket.disconnect();

    const first = connectClient(socketUrl, recipient.token);
    const second = connectClient(socketUrl, otherUser.token);
    try {
      await Promise.all([first.connected, second.connected]);
      const firstEvents = [];
      const secondEvents = [];
      first.socket.on('notification:new', (notification) =>
        firstEvents.push(notification)
      );
      second.socket.on('notification:new', (notification) =>
        secondEvents.push(notification)
      );

      first.socket.emit('notifications:join', {
        userId: otherUser.user._id,
      });
      await delay(50);
      const eventPayload = {
        recipientId: otherUser.user._id,
        recipientRole: 'buyer',
        type: 'new_bid',
        title: 'Private socket notification',
        message: 'This event belongs to only the intended recipient.',
        relatedEntityType: 'bid',
        relatedEntityId: new mongoose.Types.ObjectId(),
        idempotencyKey: 'socket-private-room-event',
      };
      await createAndEmitNotification(eventPayload);
      await createAndEmitNotification(eventPayload);
      await delay(100);

      assert.equal(firstEvents.length, 0);
      assert.equal(secondEvents.length, 1);
      assert.equal(
        await Notification.countDocuments({
          idempotencyKey: 'socket-private-room-event',
        }),
        1
      );
      assert.equal(secondEvents[0].recipientId, undefined);
      assert.equal(secondEvents[0].type, 'new_bid');
    } finally {
      first.socket.disconnect();
      second.socket.disconnect();
      await new Promise((resolve) => ioServer.close(resolve));
    }
  });
});
