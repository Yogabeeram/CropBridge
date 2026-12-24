import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';
import { getSocketStatus } from '../config/socket.js';

export const createHealthHandler =
  ({
    getDatabaseStatusFn = getDatabaseStatus,
    getSocketStatusFn = getSocketStatus,
  } = {}) =>
  (_req, res) => {
    const database = getDatabaseStatusFn();
    const socket = getSocketStatusFn();
    const healthy = database.connected && socket.initialized;

    res.status(healthy ? 200 : 503).json({
      success: healthy,
      service: 'CropBridge API',
      status: healthy ? 'healthy' : 'degraded',
      environment: env.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database,
      realtime: socket,
    });
  };

export const getHealth = createHealthHandler();
