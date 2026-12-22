import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { Bid } from '../src/models/Bid.js';
import { Crop } from '../src/models/Crop.js';
import { Order } from '../src/models/Order.js';
import { User } from '../src/models/User.js';

let replSet;

before(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([User.init(), Crop.init(), Bid.init(), Order.init()]);
});

after(async () => {
  await mongoose.connection.close();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  await Order.deleteMany({});
  await Bid.deleteMany({});
  await Crop.deleteMany({});
  await User.deleteMany({});
});

const registerUser = async (overrides) => {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Test Account',
    email: 'account@cropbridge.in',
    password: 'Password123',
    phone: '+91 98100 00001',
    address: 'Indore, Madhya Pradesh',
    role: 'farmer',
    ...overrides,
  });
  assert.equal(res.status, 201);
  if ((overrides.role || 'farmer') === 'farmer') {
    await User.updateOne(
      { _id: res.body.data.user._id },
      { $set: { verificationStatus: 'verified' } }
    );
  }
  return { token: res.body.data.token, user: res.body.data.user };
};

const createTestCrop = async (farmerId, overrides = {}) =>
  Crop.create({
    farmerId,
    cropName: 'Sharbati Wheat Lot',
    category: 'Grains & Cereals',
    description: 'High-grade sun-dried Sharbati wheat harvested for full-lot bidding.',
    quantity: 3000,
    unit: 'kg',
    quality: 'Grade A',
    expectedPrice: 35,
    location: 'Sehore, Madhya Pradesh',
    images: ['/images/crop-wheat.svg'],
    biddingEndTime: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    status: 'active',
    ...overrides,
  });

describe('Step 2: Atomic Bid Acceptance & Order Creation (Replica Set Transactions)', () => {
  it('accepts a pending bid, rejects sibling bids, marks crop sold, and creates one accurately calculated order', async () => {
    const farmer = await registerUser({ email: 'farmer1@cb.in', role: 'farmer' });
    const buyerA = await registerUser({ email: 'buyera@cb.in', role: 'buyer' });
    const buyerB = await registerUser({ email: 'buyerb@cb.in', role: 'buyer' });
    const buyerC = await registerUser({ email: 'buyerc@cb.in', role: 'buyer' });

    const crop = await createTestCrop(farmer.user._id, { quantity: 3000, expectedPrice: 35 });

    const bidA = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ cropId: crop._id, bidAmount: 38, quantity: 3000 });
    const bidB = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyerB.token}`)
      .send({ cropId: crop._id, bidAmount: 36, quantity: 3000 });
    const bidC = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyerC.token}`)
      .send({ cropId: crop._id, bidAmount: 34, quantity: 3000 });

    assert.equal(bidA.status, 201);
    assert.equal(bidB.status, 201);
    assert.equal(bidC.status, 201);

    // 1. Farmer accepts pending bidA
    const acceptRes = await request(app)
      .patch(`/api/bids/${bidA.body.data.bid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });

    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.success, true);

    // 2. Winning bid becomes accepted
    assert.equal(acceptRes.body.data.bid.status, 'accepted');

    // 3. Other pending bids become rejected & rejectedCount matches
    assert.equal(acceptRes.body.data.rejectedCount, 2);
    const updatedB = await Bid.findById(bidB.body.data.bid._id);
    const updatedC = await Bid.findById(bidC.body.data.bid._id);
    assert.equal(updatedB.status, 'rejected');
    assert.equal(updatedC.status, 'rejected');

    // 4. Crop status becomes sold
    const updatedCrop = await Crop.findById(crop._id);
    assert.equal(updatedCrop.status, 'sold');

    // 5 & 6. Exactly one Order is created with accurate totalAmount = quantity * agreedPrice
    assert.ok(acceptRes.body.data.order);
    assert.equal(acceptRes.body.data.order.status, 'confirmed');
    assert.equal(acceptRes.body.data.order.agreedPrice, 38);
    assert.equal(acceptRes.body.data.order.quantity, 3000);
    assert.equal(acceptRes.body.data.order.totalAmount, 114000);
    assert.equal(acceptRes.body.data.order.paymentStatus, 'pending');
    assert.equal(acceptRes.body.data.order.statusHistory.length, 1);
    assert.equal(acceptRes.body.data.order.statusHistory[0].status, 'confirmed');
    assert.equal(await Order.countDocuments({ cropId: crop._id }), 1);
    assert.equal(await Order.countDocuments({ bidId: bidA.body.data.bid._id }), 1);
    assert.equal(
      String(acceptRes.body.data.order.bidId),
      String(bidA.body.data.bid._id)
    );
    assert.equal(
      String(acceptRes.body.data.order.cropId),
      String(crop._id)
    );
    assert.equal(
      String(acceptRes.body.data.order.buyerId),
      String(buyerA.user._id)
    );
    assert.equal(
      String(acceptRes.body.data.order.farmerId),
      String(farmer.user._id)
    );

    const buyerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${buyerA.token}`);
    const farmerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${farmer.token}`);
    const otherBuyerOrder = await request(app)
      .get(`/api/orders/${acceptRes.body.data.order._id}`)
      .set('Authorization', `Bearer ${buyerB.token}`);
    assert.equal(buyerOrders.status, 200);
    assert.equal(buyerOrders.body.count, 1);
    assert.equal(
      buyerOrders.body.data.orders[0]._id,
      acceptRes.body.data.order._id
    );
    assert.equal(farmerOrders.status, 200);
    assert.equal(farmerOrders.body.count, 1);
    assert.equal(
      farmerOrders.body.data.orders[0]._id,
      acceptRes.body.data.order._id
    );
    assert.equal(otherBuyerOrder.status, 404);

    const editSoldCrop = await request(app)
      .patch(`/api/crops/${crop._id}`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ expectedPrice: 40 });
    assert.equal(editSoldCrop.status, 409);

    const deleteSoldCrop = await request(app)
      .delete(`/api/crops/${crop._id}`)
      .set('Authorization', `Bearer ${farmer.token}`);
    assert.equal(deleteSoldCrop.status, 409);
    assert.ok(await Crop.findById(crop._id));
    assert.equal(await Order.countDocuments({ cropId: crop._id }), 1);

    // 9. Already accepted / already rejected bids cannot be accepted again
    const reAcceptWinner = await request(app)
      .patch(`/api/bids/${bidA.body.data.bid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });
    assert.equal(reAcceptWinner.status, 400);
    assert.equal(await Order.countDocuments({ cropId: crop._id }), 1);
    assert.equal(await Order.countDocuments({ bidId: bidA.body.data.bid._id }), 1);

    const acceptRejected = await request(app)
      .patch(`/api/bids/${bidB.body.data.bid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });
    assert.equal(acceptRejected.status, 400);
  });

  it('enforces farmer ownership and role authorization on bid acceptance', async () => {
    const ownerFarmer = await registerUser({ email: 'owner@cb.in', role: 'farmer' });
    const otherFarmer = await registerUser({ email: 'other@cb.in', role: 'farmer' });
    const buyer = await registerUser({ email: 'buyer@cb.in', role: 'buyer' });

    const crop = await createTestCrop(ownerFarmer.user._id);
    const bidRes = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: crop._id, bidAmount: 36, quantity: 3000 });
    const bidId = bidRes.body.data.bid._id;

    // 7. Another farmer cannot accept owner's bid
    const wrongFarmer = await request(app)
      .patch(`/api/bids/${bidId}/status`)
      .set('Authorization', `Bearer ${otherFarmer.token}`)
      .send({ status: 'accepted' });
    assert.equal(wrongFarmer.status, 403);

    // 8. Buyer cannot accept bids
    const buyerAttempt = await request(app)
      .patch(`/api/bids/${bidId}/status`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ status: 'accepted' });
    assert.equal(buyerAttempt.status, 403);

    // Confirm nothing was mutated
    assert.equal((await Bid.findById(bidId)).status, 'pending');
    assert.equal((await Crop.findById(crop._id)).status, 'active');
    assert.equal(await Order.countDocuments(), 0);
  });

  it('allows only one winner and one order under concurrent acceptance requests for different bids', async () => {
    const farmer = await registerUser({ email: 'conc-farmer@cb.in', role: 'farmer' });
    const buyer1 = await registerUser({ email: 'conc-b1@cb.in', role: 'buyer' });
    const buyer2 = await registerUser({ email: 'conc-b2@cb.in', role: 'buyer' });

    const crop = await createTestCrop(farmer.user._id);
    const bid1 = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer1.token}`)
      .send({ cropId: crop._id, bidAmount: 37, quantity: 3000 });
    const bid2 = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer2.token}`)
      .send({ cropId: crop._id, bidAmount: 39, quantity: 3000 });

    // 10. Two simultaneous acceptance requests for different bids on the same crop
    const [res1, res2] = await Promise.all([
      request(app)
        .patch(`/api/bids/${bid1.body.data.bid._id}/status`)
        .set('Authorization', `Bearer ${farmer.token}`)
        .send({ status: 'accepted' }),
      request(app)
        .patch(`/api/bids/${bid2.body.data.bid._id}/status`)
        .set('Authorization', `Bearer ${farmer.token}`)
        .send({ status: 'accepted' }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    assert.equal(statuses[0], 200);
    assert.ok([400, 409].includes(statuses[1]), `Expected 400 or 409, got ${statuses[1]}`);

    assert.equal(await Order.countDocuments({ cropId: crop._id }), 1);
    assert.equal(await Bid.countDocuments({ cropId: crop._id, status: 'accepted' }), 1);
    assert.equal(await Bid.countDocuments({ cropId: crop._id, status: 'rejected' }), 1);
    assert.equal((await Crop.findById(crop._id)).status, 'sold');
  });

  it('rolls back crop status, winning bid, and sibling rejections if order creation fails mid-transaction', async () => {
    const farmer = await registerUser({ email: 'txfail-farmer@cb.in', role: 'farmer' });
    const buyer1 = await registerUser({ email: 'txfail-b1@cb.in', role: 'buyer' });
    const buyer2 = await registerUser({ email: 'txfail-b2@cb.in', role: 'buyer' });

    const crop = await createTestCrop(farmer.user._id);
    const bid1 = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer1.token}`)
      .send({ cropId: crop._id, bidAmount: 40, quantity: 3000 });
    const bid2 = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer2.token}`)
      .send({ cropId: crop._id, bidAmount: 42, quantity: 3000 });

    // Pre-insert a conflicting Order on crop._id so Order.create fails inside the transaction
    // AFTER Crop.findOneAndUpdate, Bid.findOneAndUpdate, and Bid.updateMany have run.
    await Order.create({
      cropId: crop._id,
      bidId: new mongoose.Types.ObjectId(),
      farmerId: farmer.user._id,
      buyerId: buyer2.user._id,
      quantity: 3000,
      unit: 'kg',
      agreedPrice: 35,
      totalAmount: 105000,
    });

    // 11. Transaction failure leaves no partial changes
    const failRes = await request(app)
      .patch(`/api/bids/${bid1.body.data.bid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });

    assert.equal(failRes.status, 409);
    assert.equal(failRes.body.success, false);

    assert.equal((await Crop.findById(crop._id)).status, 'active');
    assert.equal((await Bid.findById(bid1.body.data.bid._id)).status, 'pending');
    assert.equal((await Bid.findById(bid2.body.data.bid._id)).status, 'pending');
    assert.equal(await Order.countDocuments({ cropId: crop._id }), 1);
  });

  it('rejecting a pending bid does not create an order or mark the crop sold', async () => {
    const farmer = await registerUser({ email: 'rej-farmer@cb.in', role: 'farmer' });
    const buyer = await registerUser({ email: 'rej-buyer@cb.in', role: 'buyer' });

    const crop = await createTestCrop(farmer.user._id);
    const bidRes = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: crop._id, bidAmount: 32, quantity: 3000 });
    const bidId = bidRes.body.data.bid._id;

    // 12. Reject pending bid
    const rejectRes = await request(app)
      .patch(`/api/bids/${bidId}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'rejected' });

    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.bid.status, 'rejected');
    assert.equal(rejectRes.body.data.order, null);
    assert.equal(rejectRes.body.data.rejectedCount, 0);

    assert.equal((await Crop.findById(crop._id)).status, 'active');
    assert.equal(await Order.countDocuments(), 0);

    // Already rejected bid cannot be rejected/accepted again
    const repeatReject = await request(app)
      .patch(`/api/bids/${bidId}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'rejected' });
    assert.equal(repeatReject.status, 400);
  });

  it('does not accept a bid when its quantity no longer matches the crop or its deadline has passed', async () => {
    const farmer = await registerUser({ email: 'consistency-farmer@cb.in', role: 'farmer' });
    const buyerA = await registerUser({ email: 'consistency-a@cb.in', role: 'buyer' });
    const buyerB = await registerUser({ email: 'consistency-b@cb.in', role: 'buyer' });

    const quantityCrop = await createTestCrop(farmer.user._id);
    const quantityBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ cropId: quantityCrop._id, bidAmount: 37, quantity: 3000 });
    assert.equal(quantityBid.status, 201);

    await Crop.updateOne({ _id: quantityCrop._id }, { $set: { quantity: 3500 } });

    const quantityAccept = await request(app)
      .patch(`/api/bids/${quantityBid.body.data.bid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });
    assert.equal(quantityAccept.status, 409);
    assert.equal((await Bid.findById(quantityBid.body.data.bid._id)).status, 'pending');
    assert.equal((await Crop.findById(quantityCrop._id)).status, 'active');
    assert.equal(await Order.countDocuments({ cropId: quantityCrop._id }), 0);

    const expiredCrop = await createTestCrop(farmer.user._id);
    const expiredBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyerB.token}`)
      .send({ cropId: expiredCrop._id, bidAmount: 38, quantity: 3000 });
    assert.equal(expiredBid.status, 201);

    await Crop.updateOne(
      { _id: expiredCrop._id },
      { $set: { biddingEndTime: new Date(Date.now() - 1000) } }
    );

    const expiredAccept = await request(app)
      .patch(`/api/bids/${expiredBid.body.data.bid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });
    assert.equal(expiredAccept.status, 409);
    assert.equal((await Bid.findById(expiredBid.body.data.bid._id)).status, 'pending');
    assert.equal((await Crop.findById(expiredCrop._id)).status, 'active');
    assert.equal(await Order.countDocuments({ cropId: expiredCrop._id }), 0);
  });

  it('serves orders normally when a historical accepted bid has no order document', async () => {
    const farmer = await registerUser({
      email: 'legacy-order-farmer@cb.in',
      role: 'farmer',
    });
    const buyer = await registerUser({
      email: 'legacy-order-buyer@cb.in',
      role: 'buyer',
    });
    const crop = await createTestCrop(farmer.user._id, { status: 'sold' });
    const historicalBid = await Bid.create({
      cropId: crop._id,
      buyerId: buyer.user._id,
      farmerId: farmer.user._id,
      bidAmount: 40,
      quantity: 3000,
      status: 'accepted',
    });

    assert.equal(await Order.countDocuments({ bidId: historicalBid._id }), 0);
    const buyerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${buyer.token}`);
    const farmerOrders = await request(app)
      .get('/api/orders/my')
      .set('Authorization', `Bearer ${farmer.token}`);
    const buyerBids = await request(app)
      .get('/api/bids/my')
      .set('Authorization', `Bearer ${buyer.token}`);

    assert.equal(buyerOrders.status, 200);
    assert.equal(buyerOrders.body.count, 0);
    assert.equal(farmerOrders.status, 200);
    assert.equal(farmerOrders.body.count, 0);
    assert.equal(buyerBids.status, 200);
    assert.equal(buyerBids.body.data.bids[0].status, 'accepted');
    assert.equal((await Bid.findById(historicalBid._id)).status, 'accepted');
    assert.equal(await Order.countDocuments({ bidId: historicalBid._id }), 0);
  });
});
