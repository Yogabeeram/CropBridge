import { asyncHandler } from './asyncHandler.js';
import { AUTH_COOKIE_NAME } from '../config/authCookie.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../utils/jwt.js';

const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
};

const extractAuthToken = (req) =>
  req.cookies?.[AUTH_COOKIE_NAME] || extractBearerToken(req);

export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractAuthToken(req);

  if (!token) {
    return next(new AppError('Authentication required. Please sign in.', 401));
  }

  const decoded = verifyToken(token);
  const user = await User.findById(decoded.sub).select('+tokenVersion');

  if (!user) {
    return next(
      new AppError('The account belonging to this token no longer exists.', 401)
    );
  }
  if (user.accountStatus === 'inactive') {
    return next(new AppError('This account has been deactivated.', 403));
  }
  if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    return next(
      new AppError(
        'This session is no longer valid. Please sign in again.',
        401
      )
    );
  }

  req.user = user;
  return next();
});

export const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        403
      )
    );
  }

  return next();
};

export const requireVerifiedFarmer = (req, _res, next) => {
  if (!req.user || req.user.role !== 'farmer') {
    return next(new AppError('Farmer authentication required.', 403));
  }

  if (req.user.verificationStatus !== 'verified') {
    return next(
      new AppError(
        'Farmer verification is required before this action can be performed.',
        403
      )
    );
  }

  return next();
};
