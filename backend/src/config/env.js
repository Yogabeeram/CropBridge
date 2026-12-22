import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parsePort = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) || parsed <= 0 ? fallback : parsed;
};

const isTestEnvironment =
  process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);

const parseClientOrigins = (value) =>
  (value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const parseDnsServers = (value) => {
  const servers = (value || '8.8.8.8,8.8.4.4')
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);
  return servers.length > 0 ? servers : ['8.8.8.8', '8.8.4.4'];
};

const isPlaceholder = (value) =>
  !value || value.startsWith('your_') || value.trim() === '';

const ephemeralTestSecret =
  isTestEnvironment ? crypto.randomBytes(32).toString('hex') : '';
const nodeEnv = isTestEnvironment
  ? 'test'
  : process.env.NODE_ENV || 'development';

export const env = {
  nodeEnv,
  port: parsePort(process.env.PORT, 5000),
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || ephemeralTestSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  clientOrigins: parseClientOrigins(
    process.env.CLIENT_URL || 'http://localhost:5173'
  ),
  dnsServers: parseDnsServers(process.env.CROPBRIDGE_DNS_SERVERS),
  adminInviteCode: process.env.ADMIN_INVITE_CODE || '',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  isProduction:
    process.env.NODE_ENV === 'production' && !isTestEnvironment,
  isDevelopment: nodeEnv === 'development',
};

export const validateEnv = () => {
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw new Error('Missing required environment variable: JWT_SECRET');
  }
  if (!/^\d+(?:ms|s|m|h|d|w|y)?$/.test(env.jwtExpiresIn)) {
    throw new Error('Invalid required environment variable: JWT_EXPIRES_IN');
  }

  if (!env.isProduction) return;

  if (!env.mongodbUri || !/^mongodb(?:\+srv)?:\/\//.test(env.mongodbUri)) {
    throw new Error('Missing or invalid required environment variable: MONGODB_URI');
  }

  if (!process.env.CLIENT_URL) {
    throw new Error('Missing required environment variable: CLIENT_URL');
  }
  const invalidOrigin = env.clientOrigins.find((origin) => {
    try {
      const url = new URL(origin);
      return url.protocol !== 'https:' || url.origin !== origin;
    } catch {
      return true;
    }
  });
  if (invalidOrigin) {
    throw new Error(
      'CLIENT_URL must contain HTTPS origin(s) without paths or trailing slashes.'
    );
  }

  if (!env.adminInviteCode || env.adminInviteCode.length < 16) {
    throw new Error(
      'Missing or insecure required environment variable: ADMIN_INVITE_CODE'
    );
  }

  const cloudinaryValues = Object.values(env.cloudinary);
  if (cloudinaryValues.some(isPlaceholder)) {
    throw new Error(
      'Cloudinary credentials are required in production for crop image uploads.'
    );
  }
};
