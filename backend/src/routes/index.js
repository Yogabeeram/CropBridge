import { Router } from 'express';
import authRoutes from './auth.routes.js';
import bidRoutes from './bid.routes.js';
import cropRoutes from './crop.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import healthRoutes from './health.routes.js';
import orderRoutes from './order.routes.js';
import paymentRoutes from './payment.routes.js';
import notificationRoutes from './notification.routes.js';
import transportRoutes from './transport.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/crops', cropRoutes);
router.use('/bids', bidRoutes);
router.use('/orders', orderRoutes);
router.use('/payments', paymentRoutes);
router.use('/notifications', notificationRoutes);
router.use('/transports', transportRoutes);
router.use('/', dashboardRoutes);

export default router;
