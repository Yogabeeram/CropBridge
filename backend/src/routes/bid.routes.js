import { Router } from 'express';
import {
  getFarmerBids,
  getMyBids,
  placeBid,
  respondToBid,
} from '../controllers/bid.controller.js';
import {
  authenticate,
  authorizeRoles,
  requireVerifiedFarmer,
} from '../middleware/auth.js';

const router = Router();

router.post('/', authenticate, authorizeRoles('buyer'), placeBid);
router.get('/my', authenticate, authorizeRoles('buyer'), getMyBids);
router.get('/farmer', authenticate, authorizeRoles('farmer'), getFarmerBids);
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('farmer'),
  requireVerifiedFarmer,
  respondToBid
);

export default router;
