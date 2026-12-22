import { Router } from 'express';
import {
  createCrop,
  deleteCrop,
  getAllCrops,
  getCropById,
  getMyCrops,
  updateCrop,
  uploadCropImages,
} from '../controllers/crop.controller.js';
import {
  authenticate,
  authorizeRoles,
  requireVerifiedFarmer,
} from '../middleware/auth.js';
import { uploadCropImagesMiddleware } from '../middleware/upload.js';

const router = Router();

router.post(
  '/upload-images',
  authenticate,
  authorizeRoles('farmer'),
  requireVerifiedFarmer,
  uploadCropImagesMiddleware,
  uploadCropImages
);

router.get('/my', authenticate, authorizeRoles('farmer'), getMyCrops);
router.get('/', getAllCrops);
router.get('/:id', getCropById);

router.post(
  '/',
  authenticate,
  authorizeRoles('farmer'),
  requireVerifiedFarmer,
  uploadCropImagesMiddleware,
  createCrop
);

router.put(
  '/:id',
  authenticate,
  authorizeRoles('farmer'),
  requireVerifiedFarmer,
  uploadCropImagesMiddleware,
  updateCrop
);

router.patch(
  '/:id',
  authenticate,
  authorizeRoles('farmer'),
  requireVerifiedFarmer,
  uploadCropImagesMiddleware,
  updateCrop
);

router.delete('/:id', authenticate, authorizeRoles('farmer'), deleteCrop);

export default router;
