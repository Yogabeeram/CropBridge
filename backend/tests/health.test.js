import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import express from 'express';
import app from '../src/app.js';
import { createHealthHandler } from '../src/controllers/health.controller.js';
import { getDatabaseStatus } from '../src/config/db.js';
import { initSocket } from '../src/config/socket.js';

let mongod;
let httpServer;
let io;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  httpServer = http.createServer(app);
  io = initSocket(httpServer);
});

after(async () => {
  if (io) io.close();
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Health endpoint', () => {
  it('returns 200 when MongoDB and Socket.IO are healthy', async () => {
    const response = await request(httpServer).get('/api/health');

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.status, 'healthy');
    assert.equal(response.body.database.connected, true);
    assert.equal(response.body.realtime.initialized, true);
  });

  it('returns 503 when MongoDB is connected but Socket.IO is not initialized', async () => {
    const testApp = express();
    testApp.get(
      '/api/health',
      createHealthHandler({
        getDatabaseStatusFn: getDatabaseStatus,
        getSocketStatusFn: () => ({
          initialized: false,
          connectedClients: 0,
        }),
      })
    );

    const response = await request(testApp).get('/api/health');

    assert.equal(response.status, 503);
    assert.equal(response.body.success, false);
    assert.equal(response.body.status, 'degraded');
    assert.equal(response.body.database.connected, true);
    assert.equal(response.body.realtime.initialized, false);
    assert.equal(response.body.error, undefined);
    assert.equal(response.body.stack, undefined);
    assert.equal(response.body.connectionString, undefined);
  });

  it('returns 503 when MongoDB is disconnected', async () => {
    await mongoose.disconnect();

    const response = await request(httpServer).get('/api/health');

    assert.equal(response.status, 503);
    assert.equal(response.body.success, false);
    assert.equal(response.body.status, 'degraded');
    assert.equal(response.body.database.connected, false);
    assert.equal(response.body.realtime.initialized, true);
  });
});
