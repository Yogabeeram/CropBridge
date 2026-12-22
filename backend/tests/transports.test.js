import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { Order } from '../src/models/Order.js';
import { Transport } from '../src/models/Transport.js';
import { User } from '../src/models/User.js';

let replSet;
let nextUserId = 0;

before(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([User.init(), Order.init(), Transport.init()]);
});

after(async () => {
  await mongoose.connection.close();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  await Transport.deleteMany({});
  await Order.deleteMany({});
  await User.deleteMany({});
});

const registerUser = async (role) => {
  nextUserId += 1;
  const res = await request(app).post('/api/auth/register').send({
    name: `${role} transport tester`,
    email: `${role}-${nextUserId}@transports.cropbridge.in`,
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
    quantity: 300,
    unit: 'kg',
    agreedPrice: 40,
    totalAmount: 12000,
    status: 'confirmed',
    paymentStatus: 'paid',
    ...overrides,
  });

const transportPayload = (overrides = {}) => ({
  transporterName: 'Narmada Logistics',
  transporterPhone: '+91 98765 43210',
  vehicleNumber: 'MP09 AB 1234',
  vehicleType: 'Truck',
  pickupLocation: 'Indore Farm Gate',
  deliveryLocation: 'Bhopal Wholesale Market',
  estimatedDeliveryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
  ...overrides,
});

const assignTransport = (token, orderId, payload = transportPayload()) =>
  request(app)
    .post(`/api/transports/orders/${orderId}`)
    .set('Authorization', `Bearer ${token}`)
    .send(payload);

const updateTransportStatus = (token, transportId, status, overrides = {}) =>
  request(app)
    .patch(`/api/transports/${transportId}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      status,
      location: 'Indore Transport Hub',
      note: `Recorded ${status} milestone.`,
      ...overrides,
    });

describe('Transport and delivery tracking API', () => {
  it('lets the associated farmer assign transport to a paid order without changing order status', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const res = await assignTransport(farmer.token, order._id);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.transport.status, 'assigned');
    assert.equal(res.body.data.transport.transporterName, 'Narmada Logistics');
    assert.equal(res.body.data.transport.vehicleNumber, 'MP09 AB 1234');
    assert.equal(res.body.data.transport.actualPickupDate, null);
    assert.equal(res.body.data.transport.actualDeliveryDate, null);
    assert.equal(res.body.data.transport.trackingHistory.length, 1);
    assert.equal(res.body.data.transport.trackingHistory[0].status, 'assigned');
    assert.equal(
      String(res.body.data.transport.trackingHistory[0].updatedBy),
      farmer.user._id
    );

    const savedTransport = await Transport.findById(res.body.data.transport._id);
    assert.equal(String(savedTransport.orderId), String(order._id));
    assert.equal(String(savedTransport.farmerId), farmer.user._id);
    assert.equal(String(savedTransport.buyerId), buyer.user._id);
    assert.equal((await Order.findById(order._id)).status, 'confirmed');
  });

  it('rejects assignments by another farmer and assignments to unpaid or terminal orders', async () => {
    const farmer = await registerUser('farmer');
    const otherFarmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const paidOrder = await createOrder(farmer.user._id, buyer.user._id);
    const unpaidOrder = await createOrder(farmer.user._id, buyer.user._id, {
      paymentStatus: 'pending',
    });
    const deliveredOrder = await createOrder(farmer.user._id, buyer.user._id, {
      status: 'delivered',
    });

    const otherFarmerAssignment = await assignTransport(
      otherFarmer.token,
      paidOrder._id
    );
    const unpaidAssignment = await assignTransport(farmer.token, unpaidOrder._id);
    const deliveredAssignment = await assignTransport(
      farmer.token,
      deliveredOrder._id
    );

    assert.equal(otherFarmerAssignment.status, 404);
    assert.equal(unpaidAssignment.status, 409);
    assert.equal(deliveredAssignment.status, 409);
    assert.equal(await Transport.countDocuments(), 0);
  });

  it('rejects duplicate assignments and invalid transporter details', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const invalidPhone = await assignTransport(
      farmer.token,
      order._id,
      transportPayload({ transporterPhone: 'not-a-phone' })
    );
    const invalidVehicle = await assignTransport(
      farmer.token,
      order._id,
      transportPayload({ vehicleNumber: '***' })
    );
    const invalidDate = await assignTransport(
      farmer.token,
      order._id,
      transportPayload({
        estimatedDeliveryDate: new Date(Date.now() - 1000).toISOString(),
      })
    );
    assert.equal(invalidPhone.status, 400);
    assert.equal(invalidVehicle.status, 400);
    assert.equal(invalidDate.status, 400);

    const first = await assignTransport(farmer.token, order._id);
    const duplicate = await assignTransport(farmer.token, order._id);
    assert.equal(first.status, 201);
    assert.equal(duplicate.status, 409);
    assert.equal(await Transport.countDocuments({ orderId: order._id }), 1);
  });

  it('allows the associated buyer and farmer to view tracking but hides it from unrelated users', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const otherFarmer = await registerUser('farmer');
    const otherBuyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const created = await assignTransport(farmer.token, order._id);

    const buyerView = await request(app)
      .get(`/api/transports/orders/${order._id}`)
      .set('Authorization', `Bearer ${buyer.token}`);
    const farmerView = await request(app)
      .get(`/api/transports/orders/${order._id}`)
      .set('Authorization', `Bearer ${farmer.token}`);
    const otherBuyerView = await request(app)
      .get(`/api/transports/orders/${order._id}`)
      .set('Authorization', `Bearer ${otherBuyer.token}`);
    const otherFarmerView = await request(app)
      .get(`/api/transports/orders/${order._id}`)
      .set('Authorization', `Bearer ${otherFarmer.token}`);
    const buyerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${buyer.token}`);
    const farmerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${farmer.token}`);

    assert.equal(buyerView.status, 200);
    assert.equal(farmerView.status, 200);
    assert.equal(otherBuyerView.status, 404);
    assert.equal(otherFarmerView.status, 404);
    assert.equal(buyerOrders.status, 200);
    assert.equal(farmerOrders.status, 200);
    assert.equal(buyerView.body.data.transport._id, created.body.data.transport._id);
    assert.equal(buyerView.body.data.transport.trackingHistory.length, 1);
    assert.equal(buyerView.body.data.transport.buyerId, undefined);
    assert.equal(buyerView.body.data.transport.farmerId, undefined);
    assert.equal(buyerOrders.body.data.orders[0].transport.status, 'assigned');
    assert.equal(farmerOrders.body.data.orders[0].transport.status, 'assigned');
  });

  it('returns an empty tracking state to an order owner before transport is assigned', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);

    const res = await request(app)
      .get(`/api/transports/orders/${order._id}`)
      .set('Authorization', `Bearer ${buyer.token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.transport, null);
  });

  it('records each valid forward transition and sets actual pickup and delivery dates', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id, {
      status: 'processing',
    });
    const created = await assignTransport(farmer.token, order._id);
    const transportId = created.body.data.transport._id;

    const pickedUp = await updateTransportStatus(
      farmer.token,
      transportId,
      'picked_up'
    );
    assert.equal(pickedUp.status, 200);
    assert.ok(pickedUp.body.data.transport.actualPickupDate);

    const inTransit = await updateTransportStatus(
      farmer.token,
      transportId,
      'in_transit',
      { location: 'Dewas Highway', note: 'Shipment departed the hub.' }
    );
    assert.equal(inTransit.status, 200);

    const delivered = await updateTransportStatus(
      farmer.token,
      transportId,
      'delivered',
      { location: 'Bhopal Market', note: 'Shipment received.' }
    );
    assert.equal(delivered.status, 200);
    assert.ok(delivered.body.data.transport.actualDeliveryDate);
    assert.deepEqual(
      delivered.body.data.transport.trackingHistory.map((entry) => entry.status),
      ['assigned', 'picked_up', 'in_transit', 'delivered']
    );
    assert.equal(
      delivered.body.data.transport.trackingHistory[2].location,
      'Dewas Highway'
    );
    assert.equal(
      delivered.body.data.transport.trackingHistory[3].note,
      'Shipment received.'
    );
    assert.ok(
      delivered.body.data.transport.trackingHistory.every((entry) =>
        entry.timestamp && entry.updatedBy === farmer.user._id
      )
    );
    assert.equal((await Order.findById(order._id)).status, 'processing');
  });

  it('rejects skipped, duplicate, backward, unrelated and post-delivery updates', async () => {
    const farmer = await registerUser('farmer');
    const otherFarmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const created = await assignTransport(farmer.token, order._id);
    const transportId = created.body.data.transport._id;

    const skipped = await updateTransportStatus(
      farmer.token,
      transportId,
      'in_transit'
    );
    assert.equal(skipped.status, 400);

    const pickedUp = await updateTransportStatus(
      farmer.token,
      transportId,
      'picked_up'
    );
    assert.equal(pickedUp.status, 200);
    const duplicate = await updateTransportStatus(
      farmer.token,
      transportId,
      'picked_up'
    );
    const backward = await updateTransportStatus(
      farmer.token,
      transportId,
      'assigned'
    );
    const unrelated = await updateTransportStatus(
      otherFarmer.token,
      transportId,
      'in_transit'
    );
    assert.equal(duplicate.status, 400);
    assert.equal(backward.status, 400);
    assert.equal(unrelated.status, 404);

    await updateTransportStatus(farmer.token, transportId, 'in_transit');
    const delivered = await updateTransportStatus(
      farmer.token,
      transportId,
      'delivered'
    );
    assert.equal(delivered.status, 200);
    const afterDelivery = await updateTransportStatus(
      farmer.token,
      transportId,
      'delivered'
    );
    assert.equal(afterDelivery.status, 400);
  });

  it('prevents concurrent requests from recording duplicate milestone transitions', async () => {
    const farmer = await registerUser('farmer');
    const buyer = await registerUser('buyer');
    const order = await createOrder(farmer.user._id, buyer.user._id);
    const created = await assignTransport(farmer.token, order._id);
    const transportId = created.body.data.transport._id;

    const results = await Promise.all([
      updateTransportStatus(farmer.token, transportId, 'picked_up'),
      updateTransportStatus(farmer.token, transportId, 'picked_up'),
    ]);

    assert.equal(results.filter((result) => result.status === 200).length, 1);
    assert.ok(results.every((result) => [200, 400, 409].includes(result.status)));
    const savedTransport = await Transport.findById(transportId);
    assert.equal(
      savedTransport.trackingHistory.filter((entry) => entry.status === 'picked_up').length,
      1
    );
  });
});
