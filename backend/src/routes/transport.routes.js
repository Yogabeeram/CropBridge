import { Router } from 'express';
import {
  assignTransport,
  getOrderTransport,
  updateTransportStatus,
} from '../controllers/transport.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);
router.post(
  '/orders/:orderId',
  authorizeRoles('farmer'),
  assignTransport
);
router.get(
  '/orders/:orderId',
  authorizeRoles('buyer', 'farmer'),
  getOrderTransport
);
router.patch(
  '/:transportId/status',
  authorizeRoles('farmer'),
  updateTransportStatus
);

export default router;
