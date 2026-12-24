import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { generateCsrfToken } from '../config/csrf.js';
import { getMe, login, logout, register } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: {
    success: false,
    status: 'fail',
    message: 'Too many login attempts. Please try again later.',
  },
});

export const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: {
    success: false,
    status: 'fail',
    message: 'Too many registration attempts. Please try again later.',
  },
});

router.get('/csrf', (req, res) => {
  const csrfToken = generateCsrfToken(req, res);
  res.status(200).json({
    success: true,
    data: { csrfToken },
  });
});
router.post('/register', registrationLimiter, register);
router.post('/login', loginLimiter, login);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);

export default router;
