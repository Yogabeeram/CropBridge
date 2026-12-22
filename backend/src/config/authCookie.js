import jwt from 'jsonwebtoken';
import { env } from './env.js';

export const AUTH_COOKIE_NAME = 'cropbridge_auth';

const cookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: env.isProduction ? 'none' : 'lax',
  path: '/',
};

export const setAuthCookie = (res, token) => {
  const decoded = jwt.decode(token);
  const lifetimeSeconds =
    decoded?.exp && decoded?.iat ? decoded.exp - decoded.iat : 7 * 24 * 60 * 60;

  res.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieOptions,
    maxAge: lifetimeSeconds * 1000,
  });
};

export const clearAuthCookie = (res) =>
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);
