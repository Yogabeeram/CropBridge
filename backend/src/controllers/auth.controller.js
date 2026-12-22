import { env } from '../config/env.js';
import {
  clearAuthCookie,
  setAuthCookie,
} from '../config/authCookie.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { signToken } from '../utils/jwt.js';

const PUBLIC_REGISTRATION_ROLES = ['farmer', 'buyer'];
const hasText = (value) => typeof value === 'string' && value.trim().length > 0;

export const register = asyncHandler(async (req, res, next) => {
  const {
    name,
    email,
    password,
    phone,
    address,
    role = 'buyer',
    adminInviteCode,
  } = req.body || {};

  const missingFields = [];
  if (!hasText(name)) missingFields.push('Name is required');
  if (!hasText(email)) missingFields.push('Email is required');
  if (typeof password !== 'string' || !password) {
    missingFields.push('Password is required');
  }
  if (!hasText(phone)) missingFields.push('Phone number is required');
  if (!hasText(address)) missingFields.push('Address is required');

  if (missingFields.length > 0) {
    return next(new AppError('Please complete all required registration fields.', 400, missingFields));
  }

  if (typeof password === 'string' && password.length < 6) {
    return next(new AppError('Password must be at least 6 characters long.', 400));
  }

  const normalizedRole = String(role).toLowerCase().trim();
  if (normalizedRole === 'admin') {
    if (!adminInviteCode || adminInviteCode !== env.adminInviteCode) {
      return next(
        new AppError(
          'Admin registration requires a valid administrator invite code.',
          403
        )
      );
    }
  } else if (!PUBLIC_REGISTRATION_ROLES.includes(normalizedRole)) {
    return next(
      new AppError('Role must be farmer, buyer, or admin.', 400)
    );
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return next(
      new AppError('An account with this email address already exists.', 409)
    );
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    phone: phone.trim(),
    address: address.trim(),
    role: normalizedRole,
    verificationStatus: normalizedRole === 'farmer' ? 'pending' : 'not_applicable',
    verificationSubmittedAt: normalizedRole === 'farmer' ? new Date() : null,
  });

  const token = signToken(user);
  setAuthCookie(res, token);

  return res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: {
      ...(env.nodeEnv === 'test' ? { token } : {}),
      user: user.toJSON(),
    },
  });
});

export const login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body || {};

  if (!hasText(email) || typeof password !== 'string' || !password) {
    return next(new AppError('Email and password are required.', 400));
  }

  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+password +tokenVersion'
  );

  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError('Invalid email or password.', 401));
  }
  if (user.accountStatus === 'inactive') {
    return next(new AppError('This account has been deactivated.', 403));
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  return res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      ...(env.nodeEnv === 'test' ? { token } : {}),
      user: user.toJSON(),
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, {
    $inc: { tokenVersion: 1 },
  });
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
});

export const getMe = (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user.toJSON(),
    },
  });
};
