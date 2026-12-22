import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { uploadImageBuffer } from '../src/config/cloudinary.js';
import { env } from '../src/config/env.js';
import { Bid } from '../src/models/Bid.js';
import { Crop } from '../src/models/Crop.js';
import { Order } from '../src/models/Order.js';
import { User } from '../src/models/User.js';

let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

after(async () => {
  await mongoose.connection.close();
  if (mongod) {
    await mongod.stop();
  }
  await fs.rm(path.resolve(process.cwd(), 'uploads'), { recursive: true, force: true });
});

beforeEach(async () => {
  await Order.deleteMany({});
  await Bid.deleteMany({});
  await Crop.deleteMany({});
  await User.deleteMany({});
});

const registerAndLogin = async (overrides, { verified = true } = {}) => {
  const payload = {
    name: 'Test User',
    email: 'test@cropbridge.in',
    password: 'Password123',
    phone: '+91 98765 43210',
    address: 'Indore, Madhya Pradesh',
    role: 'farmer',
    ...overrides,
  };

  const res = await request(app).post('/api/auth/register').send(payload);
  assert.equal(res.status, 201);
  if (verified) {
    await User.updateOne(
      { _id: res.body.data.user._id },
      { $set: { verificationStatus: 'verified' } }
    );
    res.body.data.user.verificationStatus = 'verified';
  }
  return {
    token: res.body.data.token,
    user: res.body.data.user,
  };
};

describe('Farmer Crop Management & Owner Authorization', () => {
  const futureDateIso = () => new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();

  const validCropPayload = () => ({
    cropName: 'Lokwan Premium Wheat',
    category: 'Grains & Cereals',
    description: 'Clean, sun-dried Lokwan wheat harvested in April with 10% moisture.',
    quantity: 4500,
    unit: 'kg',
    quality: 'Grade A',
    expectedPrice: 34,
    location: 'Dewas, Madhya Pradesh',
    images: ['https://res.cloudinary.com/demo/image/upload/wheat.jpg'],
    biddingEndTime: futureDateIso(),
  });

  it('blocks pending farmers from creating crop listings', async () => {
    const farmer = await registerAndLogin(
      { email: 'pending-farmer@cropbridge.in' },
      { verified: false }
    );

    const res = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send(validCropPayload());

    assert.equal(res.status, 403);
    assert.equal(await Crop.countDocuments({ farmerId: farmer.user._id }), 0);
  });

  it('allows an authenticated farmer to add a crop listing and persists all fields in MongoDB', async () => {
    const farmer = await registerAndLogin({ email: 'farmer1@cropbridge.in' });

    const res = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send(validCropPayload());

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);

    const created = res.body.data.crop;
    assert.equal(created.farmerId, farmer.user._id);
    assert.equal(created.cropName, 'Lokwan Premium Wheat');
    assert.equal(created.quantity, 4500);
    assert.equal(created.unit, 'kg');
    assert.equal(created.quality, 'Grade A');
    assert.equal(created.expectedPrice, 34);
    assert.equal(created.status, 'active');
    assert.ok(created.createdAt);

    const dbCrop = await Crop.findById(created._id);
    assert.ok(dbCrop);
    assert.equal(dbCrop.farmerId.toString(), farmer.user._id);
  });

  it('rejects crop creation by buyers, unauthenticated users, and invalid crop payloads', async () => {
    const unauth = await request(app).post('/api/crops').send(validCropPayload());
    assert.equal(unauth.status, 401);

    const buyer = await registerAndLogin({
      email: 'buyer1@cropbridge.in',
      role: 'buyer',
    });
    const buyerAttempt = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send(validCropPayload());
    assert.equal(buyerAttempt.status, 403);

    const farmer = await registerAndLogin({ email: 'farmerval@cropbridge.in' });
    const invalidPayload = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({
        cropName: 'A',
        category: 'InvalidCategory',
        description: 'Too short',
        quantity: -5,
        unit: 'invalid_unit',
        quality: '',
        expectedPrice: 0,
        location: '',
        biddingEndTime: new Date(Date.now() - 3600 * 1000).toISOString(),
      });

    assert.equal(invalidPayload.status, 400);
    assert.ok(Array.isArray(invalidPayload.body.details));
    assert.ok(invalidPayload.body.details.length >= 5);
  });

  it('returns only the logged-in farmer listings on GET /api/crops/my', async () => {
    const farmerA = await registerAndLogin({ email: 'farmera@cropbridge.in' });
    const farmerB = await registerAndLogin({ email: 'farmerb@cropbridge.in' });

    await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmerA.token}`)
      .send({ ...validCropPayload(), cropName: 'Farmer A Wheat' });

    await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmerB.token}`)
      .send({ ...validCropPayload(), cropName: 'Farmer B Onions', category: 'Vegetables' });

    const resA = await request(app)
      .get('/api/crops/my')
      .set('Authorization', `Bearer ${farmerA.token}`);

    assert.equal(resA.status, 200);
    assert.equal(resA.body.count, 1);
    assert.equal(resA.body.data.crops[0].cropName, 'Farmer A Wheat');
  });

  it('enforces owner-only edit and delete permissions across farmers', async () => {
    const owner = await registerAndLogin({ email: 'owner@cropbridge.in' });
    const otherFarmer = await registerAndLogin({ email: 'other@cropbridge.in' });

    const createRes = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${owner.token}`)
      .send(validCropPayload());

    const cropId = createRes.body.data.crop._id;

    // Non-owner cannot edit
    const hijackEdit = await request(app)
      .put(`/api/crops/${cropId}`)
      .set('Authorization', `Bearer ${otherFarmer.token}`)
      .send({ expectedPrice: 1 });
    assert.equal(hijackEdit.status, 403);

    // Non-owner cannot delete
    const hijackDelete = await request(app)
      .delete(`/api/crops/${cropId}`)
      .set('Authorization', `Bearer ${otherFarmer.token}`);
    assert.equal(hijackDelete.status, 403);

    // Owner can edit
    const ownerEdit = await request(app)
      .put(`/api/crops/${cropId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ expectedPrice: 38, status: 'in_negotiation' });
    assert.equal(ownerEdit.status, 200);
    assert.equal(ownerEdit.body.data.crop.expectedPrice, 38);
    assert.equal(ownerEdit.body.data.crop.status, 'in_negotiation');

    // Owner can delete
    const ownerDelete = await request(app)
      .delete(`/api/crops/${cropId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(ownerDelete.status, 200);

    const afterDelete = await Crop.findById(cropId);
    assert.equal(afterDelete, null);
  });

  it('prevents quantity or unit changes and deletion while bids reference a crop', async () => {
    const farmer = await registerAndLogin({ email: 'bidowner@cropbridge.in' });
    const buyer = await registerAndLogin({
      email: 'bidbuyer@cropbridge.in',
      role: 'buyer',
    });

    const createRes = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send(validCropPayload());
    const cropId = createRes.body.data.crop._id;

    const bidRes = await request(app)
      .post('/api/bids')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ cropId, bidAmount: 36, quantity: 4500 });
    assert.equal(bidRes.status, 201);

    const quantityChange = await request(app)
      .patch(`/api/crops/${cropId}`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ quantity: 4000 });
    assert.equal(quantityChange.status, 409);

    const unitChange = await request(app)
      .patch(`/api/crops/${cropId}`)
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ unit: 'ton' });
    assert.equal(unitChange.status, 409);

    const deleteRes = await request(app)
      .delete(`/api/crops/${cropId}`)
      .set('Authorization', `Bearer ${farmer.token}`);
    assert.equal(deleteRes.status, 409);

    const unchangedCrop = await Crop.findById(cropId);
    assert.equal(unchangedCrop.quantity, 4500);
    assert.equal(unchangedCrop.unit, 'kg');
    assert.equal(await Bid.countDocuments({ cropId }), 1);
  });

  it('does not allow farmers to create or mark listings sold or expired', async () => {
    const farmer = await registerAndLogin({ email: 'lifecycle@cropbridge.in' });

    const createRes = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ ...validCropPayload(), status: 'sold' });
    assert.equal(createRes.status, 400);

    const validCreate = await request(app)
      .post('/api/crops')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send(validCropPayload());
    const cropId = validCreate.body.data.crop._id;

    for (const status of ['sold', 'expired']) {
      const updateRes = await request(app)
        .patch(`/api/crops/${cropId}`)
        .set('Authorization', `Bearer ${farmer.token}`)
        .send({ status });
      assert.equal(updateRes.status, 400);
    }

    assert.equal((await Crop.findById(cropId)).status, 'active');
  });

  it('handles multipart image upload validation and Cloudinary upload stream integration', async () => {
    const farmer = await registerAndLogin({ email: 'uploader@cropbridge.in' });
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    // Reject non-image MIME types
    const badMime = await request(app)
      .post('/api/crops/upload-images')
      .set('Authorization', `Bearer ${farmer.token}`)
      .attach('images', Buffer.from('not-an-image'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    assert.equal(badMime.status, 400);

    // Reject a spoofed image MIME with non-image contents
    const spoofedMime = await request(app)
      .post('/api/crops/upload-images')
      .set('Authorization', `Bearer ${farmer.token}`)
      .attach('images', Buffer.from('not-an-image'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    assert.equal(spoofedMime.status, 400);

    // Valid PNG upload (dev fallback when Cloudinary keys aren't set)
    const goodUpload = await request(app)
      .post('/api/crops/upload-images')
      .set('Authorization', `Bearer ${farmer.token}`)
      .attach('images', pngHeader, {
        filename: 'wheat.png',
        contentType: 'image/png',
      });
    assert.equal(goodUpload.status, 200);
    assert.equal(goodUpload.body.data.images.length, 1);

    // Verify Cloudinary upload_stream path when Cloudinary keys are configured
    const prevCloudinary = { ...env.cloudinary };
    env.cloudinary.cloudName = 'test-cloud';
    env.cloudinary.apiKey = 'test-key';
    env.cloudinary.apiSecret = 'test-secret';

    try {
      const mockUploader = {
        upload_stream: (_options, cb) => ({
          end: () =>
            cb(null, {
              secure_url: 'https://res.cloudinary.com/test-cloud/image/upload/v1/crop.png',
              public_id: 'cropbridge/crops/crop',
            }),
        }),
      };

      const uploaded = await uploadImageBuffer(
        { buffer: pngHeader, mimetype: 'image/png' },
        mockUploader
      );
      assert.equal(uploaded.provider, 'cloudinary');
      assert.equal(
        uploaded.url,
        'https://res.cloudinary.com/test-cloud/image/upload/v1/crop.png'
      );
    } finally {
      env.cloudinary.cloudName = prevCloudinary.cloudName;
      env.cloudinary.apiKey = prevCloudinary.apiKey;
      env.cloudinary.apiSecret = prevCloudinary.apiSecret;
    }
  });
});
