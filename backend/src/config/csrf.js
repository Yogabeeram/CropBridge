import crypto from 'node:crypto';
import { doubleCsrf } from 'csrf-csrf';
import { env } from './env.js';

const csrfCookieName =
  env.nodeEnv === 'production' ? '__Host-cb-csrf' : 'cb-csrf';
const csrfSessionCookieName =
  env.nodeEnv === 'production' ? '__Host-cb-session' : 'cb-session';

const csrfUtilities = doubleCsrf({
  getSecret: () => env.jwtSecret,
  getSessionIdentifier: (req) =>
    req.csrfSessionIdentifier ||
    req.cookies?.[csrfSessionCookieName] ||
    req.ip ||
    'anonymous',
  cookieName: csrfCookieName,
  cookieOptions: {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000,
  },
  size: 32,
  ignoredMethods: ['GET', 'HEAD', 'OPTIONS'],
  getCsrfTokenFromRequest: (req) => req.headers['x-csrf-token'],
  skipCsrfProtection: () =>
    env.nodeEnv === 'test' || Boolean(process.env.NODE_TEST_CONTEXT),
});

export const generateCsrfToken = (req, res) => {
  let sessionIdentifier = req.cookies?.[csrfSessionCookieName];
  if (!sessionIdentifier) {
    sessionIdentifier = crypto.randomBytes(32).toString('hex');
    res.cookie(csrfSessionCookieName, sessionIdentifier, {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: env.isProduction ? 'none' : 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000,
    });
  }
  req.csrfSessionIdentifier = sessionIdentifier;
  return csrfUtilities.generateCsrfToken(req, res);
};
export const doubleCsrfProtection = csrfUtilities.doubleCsrfProtection;
