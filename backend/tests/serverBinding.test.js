import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { describe, it } from 'node:test';
import { listenHttpServer } from '../src/config/http-server.js';

describe('HTTP server binding', () => {
  it('binds to all IPv4 interfaces', async () => {
    const httpServer = http.createServer((_req, res) => res.end());
    listenHttpServer(httpServer, 0);
    await once(httpServer, 'listening');

    assert.equal(httpServer.address().address, '0.0.0.0');

    await new Promise((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
  });
});
