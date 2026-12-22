import { Server } from 'socket.io';
import { parseCookie } from 'cookie';
import { AUTH_COOKIE_NAME } from './authCookie.js';
import { User } from '../models/User.js';
import { verifyToken } from '../utils/jwt.js';
import { env } from './env.js';

let ioInstance = null;

export const notificationRoomForUser = (userId) => `user:${userId}`;

export const authenticateSocket = async (socket, next) => {
  const cookies = parseCookie(socket.handshake.headers?.cookie || '');
  const token =
    socket.handshake.auth?.token || cookies[AUTH_COOKIE_NAME];
  if (typeof token !== 'string' || !token) {
    return next(new Error('Authentication required.'));
  }

  try {
    const decoded = verifyToken(token);
    const user = await User.findById(decoded.sub).select(
      '_id role accountStatus +tokenVersion'
    );
    if (!user || user.accountStatus === 'inactive') {
      return next(new Error('Authentication failed.'));
    }
    if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
      return next(new Error('Authentication failed.'));
    }

    socket.data.user = {
      id: user._id.toString(),
      role: user.role,
    };
    return next();
  } catch {
    return next(new Error('Authentication failed.'));
  }
};

export const initSocket = (httpServer) => {
  const allowedOrigins = env.clientOrigins;

  ioInstance = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true,
    },
  });

  ioInstance.use(authenticateSocket);

  ioInstance.on('connection', (socket) => {
    console.info(`[Socket.IO] Client connected: ${socket.id}`);
    socket.join(notificationRoomForUser(socket.data.user.id));

    socket.emit('connection:ack', {
      socketId: socket.id,
      service: 'CropBridge',
      timestamp: new Date().toISOString(),
    });

    socket.on('health:ping', (callback) => {
      const payload = {
        status: 'ok',
        timestamp: new Date().toISOString(),
      };
      if (typeof callback === 'function') {
        callback(payload);
      } else {
        socket.emit('health:pong', payload);
      }
    });

    socket.on('disconnect', (reason) => {
      console.info(`[Socket.IO] Client disconnected: ${socket.id} (${reason})`);
    });
  });

  return ioInstance;
};

export const getIO = () => {
  if (!ioInstance) {
    throw new Error('Socket.IO has not been initialized yet.');
  }
  return ioInstance;
};

export const emitNotificationToUser = (recipientId, notification) => {
  if (!ioInstance) return false;
  ioInstance
    .to(notificationRoomForUser(recipientId.toString()))
    .emit('notification:new', notification);
  return true;
};

export const disconnectUserSockets = (userId) => {
  if (!ioInstance) return false;
  ioInstance
    .in(notificationRoomForUser(userId.toString()))
    .disconnectSockets(true);
  return true;
};

export const getSocketStatus = () => ({
  initialized: Boolean(ioInstance),
  connectedClients: ioInstance ? ioInstance.engine.clientsCount : 0,
});
