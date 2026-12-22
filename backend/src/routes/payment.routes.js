import { Router } from 'express';
import {
  createOrderPayment,
  getOrderPayments,
  simulatePayment,
} from '../controllers/payment.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);
router.post(
  '/orders/:orderId/create',
  authorizeRoles('buyer'),
  createOrderPayment
);
router.post(
  '/:paymentId/simulate',
  authorizeRoles('buyer'),
  simulatePayment
);
router.get(
  '/orders/:orderId',
  authorizeRoles('buyer', 'farmer'),
  getOrderPayments
);

export default router;
