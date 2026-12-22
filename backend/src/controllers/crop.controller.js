import mongoose from 'mongoose';
import { uploadImageBuffer } from '../config/cloudinary.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Bid } from '../models/Bid.js';
import { Order } from '../models/Order.js';
import {
  Crop,
  CROP_CATEGORIES,
  CROP_STATUSES,
  CROP_UNITS,
} from '../models/Crop.js';
import { AppError } from '../utils/AppError.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const validateAndSanitizeCropInput = (body, { isUpdate = false } = {}) => {
  body = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = [];
  const data = {};

  const hasField = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (!isUpdate || hasField('cropName')) {
    const val = typeof body.cropName === 'string' ? body.cropName.trim() : '';
    if (val.length < 2 || val.length > 120) {
      errors.push('Crop name must be between 2 and 120 characters.');
    } else {
      data.cropName = val;
    }
  }

  if (!isUpdate || hasField('category')) {
    const val = typeof body.category === 'string' ? body.category.trim() : '';
    if (!CROP_CATEGORIES.includes(val)) {
      errors.push(`Category must be one of: ${CROP_CATEGORIES.join(', ')}.`);
    } else {
      data.category = val;
    }
  }

  if (!isUpdate || hasField('description')) {
    const val = typeof body.description === 'string' ? body.description.trim() : '';
    if (val.length < 10 || val.length > 1500) {
      errors.push('Description must be between 10 and 1500 characters.');
    } else {
      data.description = val;
    }
  }

  if (!isUpdate || hasField('quantity')) {
    const num = Number(body.quantity);
    if (!Number.isFinite(num) || num <= 0) {
      errors.push('Quantity must be a positive number greater than 0.');
    } else {
      data.quantity = num;
    }
  }

  if (!isUpdate || hasField('unit')) {
    const val = typeof body.unit === 'string' ? body.unit.trim().toLowerCase() : 'kg';
    if (!CROP_UNITS.includes(val)) {
      errors.push(`Unit must be one of: ${CROP_UNITS.join(', ')}.`);
    } else {
      data.unit = val;
    }
  }

  if (!isUpdate || hasField('quality')) {
    const val = typeof body.quality === 'string' ? body.quality.trim() : '';
    if (val.length < 2 || val.length > 60) {
      errors.push('Quality grade must be between 2 and 60 characters.');
    } else {
      data.quality = val;
    }
  }

  if (!isUpdate || hasField('expectedPrice')) {
    const num = Number(body.expectedPrice);
    if (!Number.isFinite(num) || num <= 0) {
      errors.push('Expected price must be a positive number greater than 0.');
    } else {
      data.expectedPrice = num;
    }
  }

  if (!isUpdate || hasField('location')) {
    const val = typeof body.location === 'string' ? body.location.trim() : '';
    if (val.length < 2 || val.length > 160) {
      errors.push('Location must be between 2 and 160 characters.');
    } else {
      data.location = val;
    }
  }

  if (!isUpdate || hasField('biddingEndTime')) {
    const date = new Date(body.biddingEndTime);
    if (!body.biddingEndTime || Number.isNaN(date.getTime())) {
      errors.push('Please provide a valid bidding end date and time.');
    } else if (date.getTime() <= Date.now()) {
      errors.push('Bidding end time must be in the future.');
    } else {
      data.biddingEndTime = date;
    }
  }

  if (hasField('status')) {
    const val = typeof body.status === 'string' ? body.status.trim() : '';
    const allowedStatuses = CROP_STATUSES.filter(
      (status) => status !== 'sold' && status !== 'expired'
    );
    if (!allowedStatuses.includes(val)) {
      errors.push(
        `Status must be one of: ${allowedStatuses.join(', ')}. Sold and expired statuses are managed by the listing lifecycle.`
      );
    } else {
      data.status = val;
    }
  }

  if (hasField('images')) {
    let parsedImages = body.images;
    if (typeof parsedImages === 'string') {
      try {
        parsedImages = JSON.parse(parsedImages);
      } catch {
        parsedImages = [parsedImages];
      }
    }

    if (!Array.isArray(parsedImages)) {
      errors.push('Images must be an array of image URLs.');
    } else {
      const cleaned = parsedImages
        .filter((item) => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim());
      if (cleaned.length > 5) {
        errors.push('You can attach at most 5 images per crop listing.');
      } else {
        data.images = cleaned;
      }
    }
  }

  return { errors, data };
};

export const uploadCropImages = asyncHandler(async (req, res, next) => {
  if (!req.files || req.files.length === 0) {
    return next(new AppError('Please select at least one image to upload.', 400));
  }

  const uploaded = await Promise.all(req.files.map((file) => uploadImageBuffer(file)));

  return res.status(200).json({
    success: true,
    message: `${uploaded.length} image(s) uploaded successfully.`,
    data: {
      images: uploaded.map((item) => item.url),
      uploads: uploaded,
    },
  });
});

export const createCrop = asyncHandler(async (req, res, next) => {
  const { errors, data } = validateAndSanitizeCropInput(req.body, { isUpdate: false });

  if (errors.length > 0) {
    return next(new AppError('Invalid crop listing input.', 400, errors));
  }

  let uploadedUrls = [];
  if (req.files && req.files.length > 0) {
    const results = await Promise.all(req.files.map((file) => uploadImageBuffer(file)));
    uploadedUrls = results.map((item) => item.url);
  }

  const mergedImages = [...(data.images || []), ...uploadedUrls].slice(0, 5);

  const crop = await Crop.create({
    ...data,
    images: mergedImages,
    farmerId: req.user._id,
  });

  return res.status(201).json({
    success: true,
    message: 'Crop listing created successfully.',
    data: {
      crop,
    },
  });
});

export const getMyCrops = asyncHandler(async (req, res) => {
  const crops = await Crop.find({ farmerId: req.user._id }).sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    count: crops.length,
    data: {
      crops,
    },
  });
});

export const getAllCrops = asyncHandler(async (req, res) => {
  const {
    search,
    category,
    location,
    minPrice,
    maxPrice,
    sort = 'newest',
    includeUnavailable,
  } = req.query;

  const filter = {};

  if (includeUnavailable !== 'true') {
    filter.status = { $in: ['active', 'in_negotiation'] };
    filter.biddingEndTime = { $gt: new Date() };
  }

  if (search && String(search).trim()) {
    filter.cropName = { $regex: escapeRegex(String(search).trim()), $options: 'i' };
  }

  if (category && category !== 'All') {
    filter.category = category;
  }

  if (location && String(location).trim()) {
    filter.location = { $regex: escapeRegex(String(location).trim()), $options: 'i' };
  }

  const parsedMin = minPrice !== undefined && minPrice !== '' ? Number(minPrice) : null;
  const parsedMax = maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null;

  if (
    (parsedMin !== null && Number.isFinite(parsedMin)) ||
    (parsedMax !== null && Number.isFinite(parsedMax))
  ) {
    filter.expectedPrice = {};
    if (parsedMin !== null && Number.isFinite(parsedMin)) {
      filter.expectedPrice.$gte = parsedMin;
    }
    if (parsedMax !== null && Number.isFinite(parsedMax)) {
      filter.expectedPrice.$lte = parsedMax;
    }
  }

  let sortOption = { createdAt: -1 };
  if (sort === 'price_asc') {
    sortOption = { expectedPrice: 1, createdAt: -1 };
  } else if (sort === 'price_desc') {
    sortOption = { expectedPrice: -1, createdAt: -1 };
  }

  const crops = await Crop.find(filter)
    .populate('farmerId', 'name address phone email')
    .sort(sortOption);

  return res.status(200).json({
    success: true,
    count: crops.length,
    data: {
      crops,
    },
  });
});

export const getCropById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid crop ID format.', 400));
  }

  const crop = await Crop.findById(id).populate('farmerId', 'name address phone email');
  if (!crop) {
    return next(new AppError('Crop listing not found.', 404));
  }

  const [bidCount, highestBidDoc] = await Promise.all([
    Bid.countDocuments({ cropId: crop._id }),
    Bid.findOne({ cropId: crop._id }).sort({ bidAmount: -1 }).select('bidAmount'),
  ]);

  const isExpired = new Date(crop.biddingEndTime).getTime() <= Date.now();
  const isAvailableForBidding =
    (crop.status === 'active' || crop.status === 'in_negotiation') && !isExpired;

  return res.status(200).json({
    success: true,
    data: {
      crop,
      biddingMeta: {
        isExpired,
        isAvailableForBidding,
        bidCount,
        highestBid: highestBidDoc?.bidAmount || null,
      },
    },
  });
});

export const updateCrop = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid crop ID format.', 400));
  }

  const crop = await Crop.findById(id);
  if (!crop) {
    return next(new AppError('Crop listing not found.', 404));
  }

  if (crop.farmerId.toString() !== req.user._id.toString()) {
    return next(
      new AppError('Access denied. Only the listing owner can edit this crop.', 403)
    );
  }

  if (crop.status === 'sold') {
    return next(new AppError('Sold crop listings cannot be edited.', 409));
  }

  const { errors, data } = validateAndSanitizeCropInput(req.body, { isUpdate: true });
  if (errors.length > 0) {
    return next(new AppError('Invalid crop update input.', 400, errors));
  }

  const [acceptedBid, existingOrder] = await Promise.all([
    Bid.exists({ cropId: crop._id, status: 'accepted' }),
    Order.exists({ cropId: crop._id }),
  ]);
  if (acceptedBid || existingOrder) {
    return next(
      new AppError('Crop listings with an accepted bid or order cannot be edited.', 409)
    );
  }

  const changesBidTerms =
    (data.quantity !== undefined && data.quantity !== crop.quantity) ||
    (data.unit !== undefined && data.unit !== crop.unit);
  if (
    changesBidTerms &&
    (await Bid.exists({ cropId: crop._id, status: 'pending' }))
  ) {
    return next(
      new AppError(
        'Crop quantity or unit cannot change while pending bids exist.',
        409
      )
    );
  }

  if (req.files && req.files.length > 0) {
    const results = await Promise.all(req.files.map((file) => uploadImageBuffer(file)));
    const newUrls = results.map((item) => item.url);
    data.images = [...(data.images ?? crop.images), ...newUrls].slice(0, 5);
  }

  const updatedCrop = await Crop.findOneAndUpdate(
    {
      _id: crop._id,
      farmerId: req.user._id,
      status: crop.status,
      __v: crop.__v,
    },
    {
      $set: data,
      $inc: { __v: 1 },
    },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updatedCrop) {
    return next(
      new AppError(
        'Crop listing changed while you were editing it. Refresh and try again.',
        409
      )
    );
  }

  return res.status(200).json({
    success: true,
    message: 'Crop listing updated successfully.',
    data: {
      crop: updatedCrop,
    },
  });
});

export const deleteCrop = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid crop ID format.', 400));
  }

  const crop = await Crop.findById(id);
  if (!crop) {
    return next(new AppError('Crop listing not found.', 404));
  }

  if (crop.farmerId.toString() !== req.user._id.toString()) {
    return next(
      new AppError('Access denied. Only the listing owner can delete this crop.', 403)
    );
  }

  const [existingBid, existingOrder] = await Promise.all([
    Bid.exists({ cropId: crop._id }),
    Order.exists({ cropId: crop._id }),
  ]);
  if (crop.status === 'sold' || existingBid || existingOrder) {
    return next(
      new AppError(
        'Crop listings with bids or orders cannot be deleted.',
        409
      )
    );
  }

  await crop.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Crop listing deleted successfully.',
    data: {
      deletedId: id,
    },
  });
});
