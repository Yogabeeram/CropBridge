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

let mongod;

before(async () => {
  mongod = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(mongod.getUri());
  await Promise.all([User.init(), Crop.init(), Bid.init(), Order.init()]);
});

after(async () => {
  await mongoose.connection.close();
  if (mongod) {
    await mongod.stop();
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
    name: 'Test User',
    email: 'user@cropbridge.in',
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

describe('Buyer Marketplace Filtering, Detail View & Bid Guards', () => {
  it('filters active crops by search, category, location, price range and sorts properly', async () => {
    const farmer = await registerUser({ email: 'seller@cropbridge.in', role: 'farmer' });

    const futureDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

    await Crop.insertMany([
      {
        farmerId: farmer.user._id,
        cropName: 'Sharbati Wheat',
        category: 'Grains & Cereals',
        description: 'High quality wheat lot ready for direct pickup.',
        quantity: 5000,
        unit: 'kg',
        quality: 'Grade A',
        expectedPrice: 32,
        location: 'Sehore, Madhya Pradesh',
        images: ['/images/crop-wheat.svg'],
        biddingEndTime: futureDate,
        status: 'active',
        createdAt: new Date(Date.now() - 3000),
      },
      {
        farmerId: farmer.user._id,
        cropName: 'Nashik Red Onions',
        category: 'Vegetables',
        description: 'Sorted Nashik red onions packed in 50 kg bags.',
        quantity: 9000,
        unit: 'kg',
        quality: 'Export Quality',
        expectedPrice: 24,
        location: 'Nashik, Maharashtra',
        images: ['/images/crop-onions.svg'],
        biddingEndTime: futureDate,
        status: 'active',
        createdAt: new Date(Date.now() - 1000),
      },
      {
        farmerId: farmer.user._id,
        cropName: 'Organic Turmeric',
        category: 'Spices',
        description: 'Pure Erode turmeric fingers with high curcumin.',
        quantity: 2000,
        unit: 'kg',
        quality: 'Organic Certified',
        expectedPrice: 140,
        location: 'Erode, Tamil Nadu',
        images: ['/images/crop-turmeric.svg'],
        biddingEndTime: futureDate,
        status: 'active',
        createdAt: new Date(Date.now() - 2000),
      },
      {
        farmerId: farmer.user._id,
        cropName: 'Expired Maize Lot',
        category: 'Grains & Cereals',
        description: 'Expired listing that must not appear in active marketplace.',
        quantity: 1000,
        unit: 'kg',
        quality: 'Grade A',
        expectedPrice: 20,
        location: 'Kota, Rajasthan',
        biddingEndTime: pastDate,
        status: 'active',
      },
      {
        farmerId: farmer.user._id,
        cropName: 'Sold Rice Lot',
        category: 'Grains & Cereals',
        description: 'Sold listing that must not appear in active marketplace.',
        quantity: 1000,
        unit: 'kg',
        quality: 'Grade A',
        expectedPrice: 65,
        location: 'Karnal, Haryana',
        biddingEndTime: futureDate,
        status: 'sold',
      },
    ]);

    // Default active listings exclude expired & sold
    const allRes = await request(app).get('/api/crops');
    assert.equal(allRes.status, 200);
    assert.equal(allRes.body.count, 3);
    // Newest first -> Nashik Red Onions
    assert.equal(allRes.body.data.crops[0].cropName, 'Nashik Red Onions');

    // Search by crop name
    const searchRes = await request(app).get('/api/crops?search=turmeric');
    assert.equal(searchRes.body.count, 1);
    assert.equal(searchRes.body.data.crops[0].cropName, 'Organic Turmeric');

    // Filter by category & location
    const locRes = await request(app).get(
      '/api/crops?category=Grains+%26+Cereals&location=Madhya+Pradesh'
    );
    assert.equal(locRes.body.count, 1);
    assert.equal(locRes.body.data.crops[0].cropName, 'Sharbati Wheat');

    // Filter by price range and sort price_asc
    const priceRes = await request(app).get('/api/crops?minPrice=20&maxPrice=40&sort=price_asc');
    assert.equal(priceRes.body.count, 2);
    assert.equal(priceRes.body.data.crops[0].expectedPrice, 24);
    assert.equal(priceRes.body.data.crops[1].expectedPrice, 32);

    // Sort price_desc
    const descRes = await request(app).get('/api/crops?sort=price_desc');
    assert.equal(descRes.body.data.crops[0].expectedPrice, 140);
  });

  it('enforces full-lot bidding, duplicate pending prevention (409), and bid guards', async () => {
    const farmer = await registerUser({
      name: 'Rajendra Patel',
      email: 'raj@farms.in',
      phone: '+91 98260 11223',
      address: 'Sehore, MP',
      role: 'farmer',
    });
    const buyer = await registerUser({
      name: 'Meera Krishnan',
      email: 'meera@buyers.in',
      role: 'buyer',
    });
    const secondBuyer = await registerUser({
      name: 'Vikram Rao',
      email: 'vikram@buyers.in',
      role: 'buyer',
    });

    const futureDate = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
    const pastDate = new Date(Date.now() - 60 * 60 * 1000);

    const activeCrop = await Crop.create({
      farmerId: farmer.user._id,
      cropName: 'Basmati 1121 Paddy',
      category: 'Grains & Cereals',
      description: 'Long-grain aromatic paddy ready for dispatch.',
      quantity: 3000,
      unit: 'kg',
      quality: 'Export Quality',
      expectedPrice: 75,
      location: 'Karnal, Haryana',
      images: ['/images/crop-rice.svg'],
      biddingEndTime: futureDate,
      status: 'active',
    });

    const expiredCrop = await Crop.create({
      farmerId: farmer.user._id,
      cropName: 'Expired Tomatoes',
      category: 'Vegetables',
      description: 'Tomato harvest whose deadline has already passed.',
      quantity: 1000,
      unit: 'kg',
      quality: 'Grade A',
      expectedPrice: 18,
      location: 'Nashik, Maharashtra',
      biddingEndTime: pastDate,
      status: 'active',
    });

    const soldCrop = await Crop.create({
      farmerId: farmer.user._id,
      cropName: 'Sold Soybeans',
      category: 'Pulses & Oilseeds',
      description: 'Already sold soybean lot.',
      quantity: 2000,
      unit: 'kg',
      quality: 'Grade A',
      expectedPrice: 48,
      location: 'Indore, MP',
      biddingEndTime: futureDate,
      status: 'sold',
    });

    // 8. Unauthenticated requests rejected
    const unauthBid = await request(app)
      .post('/api/bids')
      .send({ cropId: activeCrop._id, bidAmount: 76, quantity: 3000 });
    assert.equal(unauthBid.status, 401);

    // 7. Expired crop bidding rejected
    const expiredBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: expiredCrop._id, bidAmount: 19, quantity: 1000 });
    assert.equal(expiredBid.status, 400);

    // Sold/unavailable listing rejected
    const soldBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: soldCrop._id, bidAmount: 50, quantity: 2000 });
    assert.equal(soldBid.status, 400);

    // 2. Partial quantity rejected
    const partialQty = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: activeCrop._id, bidAmount: 76, quantity: 1500 });
    assert.equal(partialQty.status, 400);

    // 3. Quantity greater than crop quantity rejected
    const overQty = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: activeCrop._id, bidAmount: 76, quantity: 9999 });
    assert.equal(overQty.status, 400);

    // 4. Zero or negative bid price rejected
    const zeroPrice = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: activeCrop._id, bidAmount: 0, quantity: 3000 });
    assert.equal(zeroPrice.status, 400);

    const negativePrice = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: activeCrop._id, bidAmount: -10, quantity: 3000 });
    assert.equal(negativePrice.status, 400);

    // Reject farmer placing a bid
    const farmerBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ cropId: activeCrop._id, bidAmount: 76, quantity: 3000 });
    assert.equal(farmerBid.status, 403);

    // 1. Valid full-lot bid succeeds
    const validBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        cropId: activeCrop._id,
        bidAmount: 78,
        quantity: 3000,
        message: 'Ready to lift full 3000 kg lot within 2 days',
      });
    assert.equal(validBid.status, 201);
    assert.equal(validBid.body.data.bid.bidAmount, 78);
    assert.equal(validBid.body.data.bid.quantity, 3000);

    // 5. Duplicate pending bid from same buyer returns HTTP 409
    const duplicatePending = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId: activeCrop._id, bidAmount: 80, quantity: 3000 });
    assert.equal(duplicatePending.status, 409);

    // Concurrent pending bids from secondBuyer -> one succeeds (201), one fails (409 via pre-check or E11000)
    const [concA, concB] = await Promise.all([
      request(app)
        .post('/api/bids')
        .set('Authorization', `Bearer ${secondBuyer.token}`)
        .send({ cropId: activeCrop._id, bidAmount: 79, quantity: 3000 }),
      request(app)
        .post('/api/bids')
        .set('Authorization', `Bearer ${secondBuyer.token}`)
        .send({ cropId: activeCrop._id, bidAmount: 81, quantity: 3000 }),
    ]);
    const statuses = [concA.status, concB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    // Verify detail endpoint reflects farmer info & biddingMeta
    const detailRes = await request(app).get(`/api/crops/${activeCrop._id}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.crop.farmerId.name, 'Rajendra Patel');
    assert.equal(detailRes.body.data.biddingMeta.isAvailableForBidding, true);
    assert.equal(detailRes.body.data.biddingMeta.bidCount, 2);

    // Expired crop detail shows isExpired=true and isAvailableForBidding=false
    const expiredDetail = await request(app).get(`/api/crops/${expiredCrop._id}`);
    assert.equal(expiredDetail.status, 200);
    assert.equal(expiredDetail.body.data.biddingMeta.isExpired, true);
    assert.equal(expiredDetail.body.data.biddingMeta.isAvailableForBidding, false);

    // Buyer sees bid in /api/bids/my and farmer accepts validBid
    const myBids = await request(app)
      .get('/api/bids/my')
      .set('Authorization', `Bearer ${buyer.token}`);
    assert.equal(myBids.status, 200);
    assert.equal(myBids.body.count, 1);

    const acceptRes = await request(app)
      .patch(`/api/bids/${validBid.body.data.bid._id}/status`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ status: 'accepted' });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.bid.status, 'accepted');

    // 6. Crop with an existing accepted bid (even while crop.status is still 'active') rejects new bids
    const thirdBuyer = await registerUser({
      name: 'Anita Deshmukh',
      email: 'anita@buyers.in',
      role: 'buyer',
    });
    const afterAcceptedBid = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${thirdBuyer.token}`)
      .send({ cropId: activeCrop._id, bidAmount: 90, quantity: 3000 });
    assert.equal(afterAcceptedBid.status, 400);
  });
});
