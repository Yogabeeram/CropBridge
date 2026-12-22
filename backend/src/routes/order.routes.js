import { Router } from 'express';
import {
  getMyOrders,
  getOrderById,
  updateOrderStatus,
} from '../controllers/order.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, authorizeRoles('buyer', 'farmer'));
router.get('/my', getMyOrders);
router.get('/:id', getOrderById);
router.patch(
  '/:id/status',
  authorizeRoles('farmer'),
  updateOrderStatus
);

export default router;
