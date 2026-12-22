import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { Order } from '../src/models/Order.js';
import { Payment } from '../src/models/Payment.js';
import { User } from '../src/models/User.js';

let replSet;
let nextUserId = 0;

before(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([User.init(), Order.init(), Payment.init()]);
});

after(async () => {
  await mongoose.connection.close();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  await Payment.deleteMany({});
  await Order.deleteMany({});
  await User.deleteMany({});
});

const registerUser = async (role) => {
  nextUserId += 1;
  const res = await request(app).post('/api/auth/register').send({
    name: `${role} payment tester`,
    email: `${role}-${nextUserId}@payments.cropbridge.in`,
    password: 'Password123',
    phone: '+91 98100 00001',
    address: 'Indore, Madhya Pradesh',
    role,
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

const createOrder = async (farmerId, buyerId, overrides = {}) =>
  Order.create({
    cropId: new mongoose.Types.ObjectId(),
    bidId: new mongoose.Types.ObjectId(),
    farmerId,
    buyerId,
    quantity: 20,
    unit: 'kg',
    agreedPrice: 125,
    totalAmount: 2500,
    status: 'confirmed',
    paymentStatus: 'pending',
    ...overrides,
  });

const createPaymentAttempt = async (token, orderId, paymentMethod = 'UPI', extra = {}) =>
  request(app)
    .post(`/api/payments/orders/${orderId}/create`)
    .set('Authorization', `Bearer ${token}`)
    .send({ paymentMethod, ...extra });

const simulate = async (token, paymentId, outcome, extra = {}) =>
  request(app)
    .post(`/api/payments/${paymentId}/simulate`)
    .set('Authorization', `Bearer ${token}`)
    .send({ outcome, ...extra });

describe('Mock payment API', () => {
  it('creates a buyer-owned attempt using the saved order amount in paise', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id, {
      totalAmount: 2345.67,
    });

    const res = await createPaymentAttempt(
      buyer.token,
      order._id,
      'UPI',
      { amount: 1, currency: 'USD', transactionId: 'FORGED' }
    );

    assert.equal(res.status, 201);
    assert.equal(res.body.data.payment.amount, 234567);
    assert.equal(res.body.data.payment.currency, 'INR');
    assert.equal(res.body.data.payment.status, 'pending');
    assert.equal(res.body.data.payment.paymentMethod, 'UPI');
    assert.equal(res.body.data.payment.transactionId, null);
    assert.equal(res.body.data.payment.buyerId, undefined);
    assert.equal(
      res.body.data.checkout.notice,
      'DEMO PAYMENT – NO REAL MONEY IS CHARGED'
    );
    const savedPayment = await Payment.findById(res.body.data.payment._id);
    assert.equal(savedPayment.amount, 234567);
    assert.equal(savedPayment.transactionId, null);
  });

  it('prevents duplicate pending payment attempts for the same order', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const first = await createPaymentAttempt(buyer.token, order._id, 'UPI');
    const duplicate = await createPaymentAttempt(buyer.token, order._id, 'CARD');

    assert.equal(first.status, 201);
    assert.equal(duplicate.status, 409);
    assert.equal(
      await Payment.countDocuments({ orderId: order._id, status: 'pending' }),
      1
    );
  });

  it('rejects another buyer and a farmer from initiating payment', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const otherBuyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const otherBuyerAttempt = await createPaymentAttempt(
      otherBuyer.token,
      order._id
    );
    const farmerAttempt = await createPaymentAttempt(farmer.token, order._id);

    assert.equal(otherBuyerAttempt.status, 404);
    assert.equal(farmerAttempt.status, 403);
    assert.equal(await Payment.countDocuments(), 0);
  });

  it('rejects invalid payment methods, ineligible orders, and already-paid orders', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const invalidMethod = await createPaymentAttempt(
      buyer.token,
      order._id,
      'BANK'
    );
    assert.equal(invalidMethod.status, 400);

    const cancelledOrder = await createOrder(farmer.user._id, buyer.user._id, {
      status: 'cancelled',
    });
    const ineligible = await createPaymentAttempt(buyer.token, cancelledOrder._id);
    assert.equal(ineligible.status, 409);

    await Order.updateOne(
      { _id: order._id },
      { $set: { paymentStatus: 'paid' } }
    );
    const paidOrder = await createPaymentAttempt(buyer.token, order._id);
    assert.equal(paidOrder.status, 409);
  });

  it('records a successful demo payment and changes only the order payment status', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const originalHistory = order.statusHistory.map((event) => event.toObject());

    const created = await createPaymentAttempt(buyer.token, order._id, 'CARD');
    const paymentId = created.body.data.payment._id;
    const res = await simulate(
      buyer.token,
      paymentId,
      'SUCCESS',
      { transactionId: 'CLIENT-REFERENCE' }
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.data.payment.status, 'paid');
    assert.match(res.body.data.payment.transactionId, /^CBDEMO-[A-F0-9]+$/);
    assert.notEqual(res.body.data.payment.transactionId, 'CLIENT-REFERENCE');
    assert.ok(res.body.data.payment.paidAt);
    assert.equal(res.body.data.payment.failureReason, null);
    assert.equal(res.body.data.payment.buyerId, undefined);

    const savedOrder = await Order.findById(order._id);
    assert.equal(savedOrder.paymentStatus, 'paid');
    assert.equal(savedOrder.status, 'confirmed');
    assert.deepEqual(
      savedOrder.statusHistory.map((event) => event.toObject()),
      originalHistory
    );
    assert.equal(
      await Payment.countDocuments({ orderId: order._id, status: 'paid' }),
      1
    );
  });

  it('records failures, prevents processing a failed attempt, and allows retry with a new attempt', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const first = await createPaymentAttempt(buyer.token, order._id, 'UPI');
    const failure = await simulate(
      buyer.token,
      first.body.data.payment._id,
      'FAILURE'
    );
    assert.equal(failure.status, 200);
    assert.equal(failure.body.data.payment.status, 'failed');
    assert.match(failure.body.data.payment.transactionId, /^CBDEMO-[A-F0-9]+$/);
    assert.equal(
      failure.body.data.payment.failureReason,
      'Demo payment was simulated as failed.'
    );
    assert.equal((await Order.findById(order._id)).paymentStatus, 'pending');
    const farmerOrdersAfterFailure = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${farmer.token}`);
    assert.equal(
      farmerOrdersAfterFailure.body.data.orders[0].paymentSummary.status,
      'failed'
    );

    const reuseFailedAttempt = await simulate(
      buyer.token,
      first.body.data.payment._id,
      'SUCCESS'
    );
    assert.equal(reuseFailedAttempt.status, 409);

    const second = await createPaymentAttempt(buyer.token, order._id, 'CARD');
    assert.equal(second.status, 201);
    assert.notEqual(
      second.body.data.payment._id,
      first.body.data.payment._id
    );
    const success = await simulate(
      buyer.token,
      second.body.data.payment._id,
      'SUCCESS'
    );
    assert.equal(success.status, 200);
    assert.equal(await Payment.countDocuments({ orderId: order._id }), 2);
    assert.equal(await Payment.countDocuments({ orderId: order._id, status: 'paid' }), 1);
    const farmerOrdersAfterSuccess = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${farmer.token}`);
    assert.equal(
      farmerOrdersAfterSuccess.body.data.orders[0].paymentSummary.status,
      'paid'
    );
    assert.equal(
      farmerOrdersAfterSuccess.body.data.orders[0].paymentSummary.transactionId,
      success.body.data.payment.transactionId
    );
  });

  it('prevents another successful payment after the order is paid', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const first = await createPaymentAttempt(buyer.token, order._id);
    assert.equal(
      (await simulate(buyer.token, first.body.data.payment._id, 'SUCCESS')).status,
      200
    );

    const second = await createPaymentAttempt(buyer.token, order._id);
    assert.equal(second.status, 409);
    assert.equal(
      await Payment.countDocuments({ orderId: order._id, status: 'paid' }),
      1
    );
  });

  it('allows only the associated buyer and farmer to view safe payment details', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const otherFarmer = await registerUser('farmer');
    const otherBuyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const payment = await createPaymentAttempt(buyer.token, order._id);
    const farmerSimulation = await simulate(
      farmer.token,
      payment.body.data.payment._id,
      'SUCCESS'
    );
    assert.equal(farmerSimulation.status, 403);
    const success = await simulate(
      buyer.token,
      payment.body.data.payment._id,
      'SUCCESS'
    );

    const buyerView = await request(app)
      .get(`/api/payments/orders/${order._id}`)
      .set('Authorization', `Bearer ${buyer.token}`);
    const farmerView = await request(app)
      .get(`/api/payments/orders/${order._id}`)
      .set('Authorization', `Bearer ${farmer.token}`);
    const otherBuyerView = await request(app)
      .get(`/api/payments/orders/${order._id}`)
      .set('Authorization', `Bearer ${otherBuyer.token}`);
    const otherFarmerView = await request(app)
      .get(`/api/payments/orders/${order._id}`)
      .set('Authorization', `Bearer ${otherFarmer.token}`);

    assert.equal(buyerView.status, 200);
    assert.equal(farmerView.status, 200);
    assert.equal(otherBuyerView.status, 404);
    assert.equal(otherFarmerView.status, 404);
    assert.equal(buyerView.body.data.payments[0].status, 'paid');
    assert.equal(buyerView.body.data.payments[0].buyerId, undefined);
    assert.equal(
      buyerView.body.data.payments[0].transactionId,
      success.body.data.payment.transactionId
    );
    assert.equal(farmerView.body.data.order.paymentStatus, 'paid');
  });

  it('requires successful payment before a farmer can move an order into processing', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const unpaidAdvance = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'processing' });
    assert.equal(unpaidAdvance.status, 409);
    assert.equal((await Order.findById(order._id)).status, 'confirmed');

    const attempt = await createPaymentAttempt(buyer.token, order._id);
    await simulate(buyer.token, attempt.body.data.payment._id, 'SUCCESS');
    const paidAdvance = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'processing' });
    assert.equal(paidAdvance.status, 200);
    assert.equal(paidAdvance.body.data.order.status, 'processing');
  });

  it('rejects invalid outcomes, unauthorized simulation, and simulation in production', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const otherBuyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const attempt = await createPaymentAttempt(buyer.token, order._id);
    const paymentId = attempt.body.data.payment._id;

    const invalidOutcome = await simulate(buyer.token, paymentId, 'PENDING');
    assert.equal(invalidOutcome.status, 400);
    const unauthorized = await simulate(otherBuyer.token, paymentId, 'SUCCESS');
    assert.equal(unauthorized.status, 404);

    const previousProductionValue = env.isProduction;
    try {
      env.isProduction = true;
      const creationDisabled = await createPaymentAttempt(buyer.token, order._id);
      assert.equal(creationDisabled.status, 503);
      const disabled = await simulate(buyer.token, paymentId, 'SUCCESS');
      assert.equal(disabled.status, 503);
      assert.equal((await Payment.findById(paymentId)).status, 'pending');
      assert.equal(await Payment.countDocuments({ orderId: order._id }), 1);
    } finally {
      env.isProduction = previousProductionValue;
    }
  });

  it('allows only one successful payment under concurrent simulations', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const attempt = await createPaymentAttempt(buyer.token, order._id);

    const [firstResult, secondResult] = await Promise.all([
      simulate(buyer.token, attempt.body.data.payment._id, 'SUCCESS'),
      simulate(buyer.token, attempt.body.data.payment._id, 'SUCCESS'),
    ]);

    const statuses = [firstResult.status, secondResult.status].sort(
      (left, right) => left - right
    );
    assert.equal(statuses[0], 200);
    assert.equal(statuses[1], 409);
    assert.equal(
      await Payment.countDocuments({ orderId: order._id, status: 'paid' }),
      1
    );
    assert.equal((await Order.findById(order._id)).paymentStatus, 'paid');
  });
});
