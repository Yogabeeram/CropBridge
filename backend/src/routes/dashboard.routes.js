import { Router } from 'express';
import {
  getAdminDashboard,
  getAdminRecords,
  getAdminUserById,
  getAdminUsers,
  getBuyerDashboard,
  getFarmerVerifications,
  getFarmerDashboard,
  updateFarmerVerification,
  updateUserAccountStatus,
  updateUserRole,
} from '../controllers/dashboard.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';

const router = Router();

router.get('/farmer/dashboard', authenticate, authorizeRoles('farmer'), getFarmerDashboard);
router.get('/buyer/dashboard', authenticate, authorizeRoles('buyer'), getBuyerDashboard);
router.get('/admin/dashboard', authenticate, authorizeRoles('admin'), getAdminDashboard);
router.get('/admin/users', authenticate, authorizeRoles('admin'), getAdminUsers);
router.get('/admin/users/:id', authenticate, authorizeRoles('admin'), getAdminUserById);
router.patch('/admin/users/:id/role', authenticate, authorizeRoles('admin'), updateUserRole);
router.patch('/admin/users/:id/status', authenticate, authorizeRoles('admin'), updateUserAccountStatus);
router.get('/admin/farmers/verifications', authenticate, authorizeRoles('admin'), getFarmerVerifications);
router.patch('/admin/farmers/:id/verification', authenticate, authorizeRoles('admin'), updateFarmerVerification);
router.get('/admin/records/:type', authenticate, authorizeRoles('admin'), getAdminRecords);

export default router;
