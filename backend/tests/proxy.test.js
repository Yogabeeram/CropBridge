import assert from 'node:assert/strict';
import express from 'express';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import app, { configureProxyTrust } from '../src/app.js';
import { env } from '../src/config/env.js';
import {
  loginLimiter,
  registrationLimiter,
} from '../src/routes/auth.routes.js';

const originalNodeEnv = env.nodeEnv;

before(() => {
  env.nodeEnv = 'development';
});

after(() => {
  env.nodeEnv = originalNodeEnv;
});

describe('Render proxy and authentication rate limiting', () => {
  it('enables one proxy hop only in production', () => {
    assert.equal(app.get('trust proxy'), false);

    const productionApp = express();
    configureProxyTrust(productionApp, true);
    assert.equal(productionApp.get('trust proxy'), 1);

    const developmentApp = express();
    configureProxyTrust(developmentApp, false);
    assert.equal(developmentApp.get('trust proxy'), false);
  });

  it('trusts exactly one proxy hop and limits clients by forwarded IP', async () => {
    const testApp = express();
    testApp.set('trust proxy', 1);
    testApp.post('/login', loginLimiter, (_req, res) =>
      res.status(401).json({ success: false })
    );

    const clientA = '203.0.113.10';
    const clientB = '198.51.100.20';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await request(testApp)
        .post('/login')
        .set('X-Forwarded-For', clientA);
      assert.equal(response.status, 401);
    }

    const limited = await request(testApp)
      .post('/login')
      .set('X-Forwarded-For', clientA);
    assert.equal(limited.status, 429);

    const otherClient = await request(testApp)
      .post('/login')
      .set('X-Forwarded-For', clientB);
    assert.equal(otherClient.status, 401);
  });

  it('allows 10 registration attempts and rejects the 11th', async () => {
    const testApp = express();
    testApp.set('trust proxy', 1);
    testApp.post('/register', registrationLimiter, (_req, res) =>
      res.status(201).json({ success: true })
    );

    const clientIp = '192.0.2.44';
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await request(testApp)
        .post('/register')
        .set('X-Forwarded-For', clientIp);
      assert.equal(response.status, 201);
    }

    const limited = await request(testApp)
      .post('/register')
      .set('X-Forwarded-For', clientIp);
    assert.equal(limited.status, 429);
  });
});
