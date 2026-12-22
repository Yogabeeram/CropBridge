import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.info(
      `[DB] MongoDB connected (${mongoose.connection.host}/${mongoose.connection.name})`
    );
  });

  mongoose.connection.on('error', (err) => {
    console.error(`[DB] MongoDB connection error: ${err.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[DB] MongoDB disconnected');
  });
};

export const connectDB = async () => {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI environment variable is missing.');
  }

  registerConnectionListeners();

  try {
    await mongoose.connect(env.mongodbUri, {
      dbName: 'cropbridge',
      serverSelectionTimeoutMS: 10000,
    });
    return mongoose.connection;
  } catch (error) {
    throw new Error(`Unable to connect to MongoDB: ${error.message}`);
  }
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};

export const getDatabaseStatus = () => {
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    state: READY_STATE_LABELS[readyState] || 'unknown',
    name: mongoose.connection.name || null,
    host: mongoose.connection.host || null,
  };
};
