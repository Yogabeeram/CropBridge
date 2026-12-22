import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';
import { getSocketStatus } from '../config/socket.js';

export const getHealth = (_req, res) => {
  const database = getDatabaseStatus();
  const socket = getSocketStatus();

  res.status(200).json({
    success: true,
    service: 'CropBridge API',
    status: database.connected ? 'healthy' : 'degraded',
    environment: env.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
    realtime: socket,
  });
};
