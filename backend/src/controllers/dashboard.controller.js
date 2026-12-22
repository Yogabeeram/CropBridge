import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { disconnectUserSockets } from '../config/socket.js';
import { Bid, BID_STATUSES } from '../models/Bid.js';
import { Crop, CROP_STATUSES } from '../models/Crop.js';
import { Order, ORDER_STATUSES } from '../models/Order.js';
import { Payment, PAYMENT_STATUSES } from '../models/Payment.js';
import { Transport, TRANSPORT_STATUSES } from '../models/Transport.js';
import {
  ACCOUNT_STATUSES,
  FARMER_VERIFICATION_STATUSES,
  User,
  USER_ROLES,
} from '../models/User.js';
import { AppError } from '../utils/AppError.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePositiveInteger = (value, defaultValue, label, maximum) => {
  if (value === undefined) return defaultValue;
  const parsed = Number(value);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 1 ||
    (maximum && parsed > maximum)
  ) {
    throw new AppError(
      `${label} must be a positive integer${maximum ? ` no greater than ${maximum}` : ''}.`,
      400
    );
  }
  return parsed;
};

const toAdminUser = (user) => {
  const reviewer = user.verificationReviewedBy;
  const reviewerDetails =
    reviewer && reviewer.name
      ? {
          _id: reviewer._id,
          name: reviewer.name,
          email: reviewer.email,
        }
      : reviewer?.toString?.() || null;

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    address: user.address,
    role: user.role,
    accountStatus: user.accountStatus || 'active',
    verificationStatus:
      user.role === 'farmer' ? user.verificationStatus || 'pending' : null,
    verificationSubmittedAt:
      user.role === 'farmer'
        ? user.verificationSubmittedAt || user.createdAt
        : null,
    verificationReviewedAt: user.verificationReviewedAt || null,
    verificationReviewedBy: reviewerDetails,
    verificationRejectionReason:
      user.role === 'farmer' ? user.verificationRejectionReason || null : null,
    createdAt: user.createdAt,
  };
};

const userProfileFields =
  'name email phone address role accountStatus verificationStatus verificationSubmittedAt verificationReviewedAt verificationReviewedBy verificationRejectionReason createdAt';

const statusFilterForLegacyFarmers = {
  role: 'farmer',
  $or: [
    { verificationStatus: 'pending' },
    { verificationStatus: { $exists: false } },
  ],
};

export const getFarmerDashboard = (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Farmer workspace authorized.',
    data: {
      user: req.user.toJSON(),
      roleAccess: 'farmer',
    },
  });
};

export const getBuyerDashboard = (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Buyer workspace authorized.',
    data: {
      user: req.user.toJSON(),
      roleAccess: 'buyer',
    },
  });
};

export const getAdminDashboard = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    farmersCount,
    buyersCount,
    adminsCount,
    pendingFarmersCount,
    verifiedFarmersCount,
    totalCropListings,
    activeCrops,
    soldCrops,
    totalBids,
    totalOrders,
    successfulPaymentsCount,
    failedPaymentsCount,
    transportAssignments,
    users,
    recentUsers,
    recentCrops,
    recentBids,
    recentOrders,
    recentPayments,
    recentTransports,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'farmer' }),
    User.countDocuments({ role: 'buyer' }),
    User.countDocuments({ role: 'admin' }),
    User.countDocuments(statusFilterForLegacyFarmers),
    User.countDocuments({ role: 'farmer', verificationStatus: 'verified' }),
    Crop.countDocuments(),
    Crop.countDocuments({ status: 'active' }),
    Crop.countDocuments({ status: 'sold' }),
    Bid.countDocuments(),
    Order.countDocuments(),
    Payment.countDocuments({ status: 'paid' }),
    Payment.countDocuments({ status: 'failed' }),
    Transport.countDocuments(),
    User.find()
      .select(userProfileFields)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    User.find().select('name email role createdAt').sort({ createdAt: -1 }).limit(5).lean(),
    Crop.find().select('cropName status createdAt').sort({ createdAt: -1 }).limit(5).lean(),
    Bid.find().select('status bidAmount createdAt').sort({ createdAt: -1 }).limit(5).lean(),
    Order.find().select('status totalAmount createdAt updatedAt').sort({ updatedAt: -1 }).limit(5).lean(),
    Payment.find().select('status amount currency createdAt updatedAt').sort({ updatedAt: -1 }).limit(5).lean(),
    Transport.find().select('status createdAt updatedAt').sort({ updatedAt: -1 }).limit(5).lean(),
  ]);

  const recentActivity = [
    ...recentUsers.map((item) => ({
      _id: `user-${item._id}`,
      type: 'user',
      title: `${item.role} account registered`,
      description: `${item.name} (${item.email})`,
      createdAt: item.createdAt,
    })),
    ...recentCrops.map((item) => ({
      _id: `crop-${item._id}`,
      type: 'crop',
      title: `Crop listing ${item.status || 'created'}`,
      description: item.cropName,
      createdAt: item.createdAt,
    })),
    ...recentBids.map((item) => ({
      _id: `bid-${item._id}`,
      type: 'bid',
      title: `Bid ${item.status || 'placed'}`,
      description: `₹${Number(item.bidAmount).toLocaleString('en-IN')} per unit`,
      createdAt: item.createdAt,
    })),
    ...recentOrders.map((item) => ({
      _id: `order-${item._id}`,
      type: 'order',
      title: `Order ${item.status || 'updated'}`,
      description: `₹${Number(item.totalAmount).toLocaleString('en-IN')}`,
      createdAt: item.updatedAt || item.createdAt,
    })),
    ...recentPayments.map((item) => ({
      _id: `payment-${item._id}`,
      type: 'payment',
      title: `Mock payment ${item.status || 'updated'}`,
      description: `${item.currency} ${(item.amount / 100).toLocaleString('en-IN')}`,
      createdAt: item.updatedAt || item.createdAt,
    })),
    ...recentTransports.map((item) => ({
      _id: `transport-${item._id}`,
      type: 'transport',
      title: `Transport ${(item.status || 'updated').replace(/_/g, ' ')}`,
      description: 'Delivery tracking updated',
      createdAt: item.updatedAt || item.createdAt,
    })),
  ]
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    .slice(0, 12);

  return res.status(200).json({
    success: true,
    message: 'Admin workspace authorized.',
    data: {
      user: req.user.toJSON(),
      stats: {
        totalUsers,
        farmersCount,
        buyersCount,
        adminsCount,
        pendingFarmersCount,
        verifiedFarmersCount,
        totalCropListings,
        activeCrops,
        soldCrops,
        totalBids,
        totalOrders,
        successfulPaymentsCount,
        failedPaymentsCount,
        transportAssignments,
      },
      users: users.map(toAdminUser),
      recentActivity,
    },
  });
});

export const getAdminUsers = asyncHandler(async (req, res) => {
  const page = parsePositiveInteger(req.query.page, 1, 'Page');
  const limit = parsePositiveInteger(req.query.limit, 20, 'Limit', 100);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw new AppError('Page is outside the supported range.', 400);
  }

  const filters = [];
  const role = req.query.role || 'all';
  if (typeof role !== 'string' || (role !== 'all' && !USER_ROLES.includes(role))) {
    throw new AppError('Role filter is invalid.', 400);
  }
  if (role !== 'all') filters.push({ role });

  const accountStatus = req.query.accountStatus || 'all';
  if (
    typeof accountStatus !== 'string' ||
    (accountStatus !== 'all' && !ACCOUNT_STATUSES.includes(accountStatus))
  ) {
    throw new AppError('Account status filter is invalid.', 400);
  }
  if (accountStatus === 'active') {
    filters.push({
      $or: [
        { accountStatus: 'active' },
        { accountStatus: { $exists: false } },
      ],
    });
  } else if (accountStatus !== 'all') {
    filters.push({ accountStatus });
  }

  const search = req.query.search;
  if (search !== undefined) {
    if (typeof search !== 'string' || search.trim().length > 100) {
      throw new AppError('Search must be 100 characters or fewer.', 400);
    }
    if (search.trim()) {
      const expression = new RegExp(escapeRegex(search.trim()), 'i');
      filters.push({ $or: [{ name: expression }, { email: expression }] });
    }
  }

  const filter = filters.length ? { $and: filters } : {};
  const [users, total] = await Promise.all([
    User.find(filter)
      .select(userProfileFields)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      users: users.map(toAdminUser),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getAdminUserById = asyncHandler(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(new AppError('Invalid user ID format.', 400));
  }
  const user = await User.findById(req.params.id)
    .select(userProfileFields)
    .populate('verificationReviewedBy', 'name email')
    .lean();
  if (!user) return next(new AppError('User not found.', 404));

  return res.status(200).json({
    success: true,
    data: { user: toAdminUser(user) },
  });
});

export const getFarmerVerifications = asyncHandler(async (req, res) => {
  const status = req.query.status || 'pending';
  if (
    typeof status !== 'string' ||
    !['pending', 'verified', 'rejected', 'all'].includes(status)
  ) {
    throw new AppError('Verification status filter is invalid.', 400);
  }

  const page = parsePositiveInteger(req.query.page, 1, 'Page');
  const limit = parsePositiveInteger(req.query.limit, 20, 'Limit', 100);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw new AppError('Page is outside the supported range.', 400);
  }

  const filter = { role: 'farmer' };
  if (status === 'pending') {
    filter.$or = [
      { verificationStatus: 'pending' },
      { verificationStatus: { $exists: false } },
    ];
  } else if (status !== 'all') {
    filter.verificationStatus = status;
  }

  const [farmers, total] = await Promise.all([
    User.find(filter)
      .select(userProfileFields)
      .populate('verificationReviewedBy', 'name email')
      .sort({ verificationSubmittedAt: 1, createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      farmers: farmers.map(toAdminUser),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const updateFarmerVerification = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { status, reason } = req.body || {};
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid farmer ID format.', 400));
  }
  if (!['verified', 'rejected'].includes(status)) {
    return next(new AppError('Verification status must be verified or rejected.', 400));
  }
  if (
    status === 'rejected' &&
    (typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 500)
  ) {
    return next(
      new AppError('A rejection reason between 3 and 500 characters is required.', 400)
    );
  }

  const farmer = await User.findOneAndUpdate(
    {
      _id: id,
      role: 'farmer',
      $or: [
        { verificationStatus: 'pending' },
        { verificationStatus: { $exists: false } },
      ],
    },
    {
      $set: {
        verificationStatus: status,
        verificationReviewedAt: new Date(),
        verificationReviewedBy: req.user._id,
        verificationRejectionReason:
          status === 'rejected' ? reason.trim() : null,
      },
    },
    { returnDocument: 'after', runValidators: true }
  )
    .select(userProfileFields)
    .populate('verificationReviewedBy', 'name email')
    .lean();

  if (!farmer) {
    const existingFarmer = await User.exists({ _id: id, role: 'farmer' });
    return next(
      new AppError(
        existingFarmer
          ? 'This farmer verification request has already been reviewed.'
          : 'Farmer not found.',
        existingFarmer ? 409 : 404
      )
    );
  }

  return res.status(200).json({
    success: true,
    message: `Farmer verification ${status}.`,
    data: { farmer: toAdminUser(farmer) },
  });
});

export const updateUserRole = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { role } = req.body || {};
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid user ID format.', 400));
  }
  if (!USER_ROLES.includes(role)) {
    return next(new AppError('Invalid role. Must be farmer, buyer, or admin.', 400));
  }

  if (req.user._id.toString() === id && role !== 'admin') {
    return next(
      new AppError('You cannot remove your own administrator role.', 400)
    );
  }

  const updatedUser = await User.findById(id);
  if (!updatedUser) {
    return next(new AppError('User not found.', 404));
  }
  if (updatedUser.role !== role) {
    updatedUser.role = role;
    if (role === 'farmer') {
      updatedUser.verificationStatus = 'pending';
      updatedUser.verificationSubmittedAt = new Date();
      updatedUser.verificationReviewedAt = null;
      updatedUser.verificationReviewedBy = null;
      updatedUser.verificationRejectionReason = null;
    } else {
      updatedUser.verificationStatus = 'not_applicable';
      updatedUser.verificationSubmittedAt = null;
      updatedUser.verificationReviewedAt = null;
      updatedUser.verificationReviewedBy = null;
      updatedUser.verificationRejectionReason = null;
    }
    await updatedUser.save();
  }

  return res.status(200).json({
    success: true,
    message: `Updated ${updatedUser.name}'s role to ${role}.`,
    data: { user: toAdminUser(updatedUser) },
  });
});

export const updateUserAccountStatus = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { accountStatus } = req.body || {};
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid user ID format.', 400));
  }
  if (!ACCOUNT_STATUSES.includes(accountStatus)) {
    return next(new AppError('Account status must be active or inactive.', 400));
  }
  if (req.user._id.toString() === id && accountStatus === 'inactive') {
    return next(new AppError('You cannot deactivate your own account.', 400));
  }

  const user = await User.findByIdAndUpdate(
    id,
    { $set: { accountStatus } },
    { returnDocument: 'after', runValidators: true }
  )
    .select(userProfileFields)
    .lean();
  if (!user) return next(new AppError('User not found.', 404));
  if (accountStatus === 'inactive') disconnectUserSockets(user._id);

  return res.status(200).json({
    success: true,
    message: `Account ${accountStatus}.`,
    data: { user: toAdminUser(user) },
  });
});

const recordConfig = {
  crops: {
    model: Crop,
    statuses: CROP_STATUSES,
    select: '_id cropName category quantity unit expectedPrice location status createdAt farmerId',
    populate: [['farmerId', 'name email']],
  },
  bids: {
    model: Bid,
    statuses: BID_STATUSES,
    select: '_id cropId buyerId farmerId bidAmount quantity status message createdAt',
    populate: [
      ['cropId', 'cropName category'],
      ['buyerId', 'name email'],
      ['farmerId', 'name email'],
    ],
  },
  orders: {
    model: Order,
    statuses: ORDER_STATUSES,
    select: '_id cropId buyerId farmerId quantity unit agreedPrice totalAmount status paymentStatus createdAt updatedAt',
    populate: [
      ['cropId', 'cropName'],
      ['buyerId', 'name email'],
      ['farmerId', 'name email'],
    ],
  },
  payments: {
    model: Payment,
    statuses: PAYMENT_STATUSES,
    select: '_id orderId buyerId amount currency paymentMethod transactionId status paidAt createdAt updatedAt',
    populate: [
      ['buyerId', 'name email'],
      {
        path: 'orderId',
        select: 'cropId totalAmount',
        populate: { path: 'cropId', select: 'cropName' },
      },
    ],
  },
  transports: {
    model: Transport,
    statuses: TRANSPORT_STATUSES,
    select: '_id orderId farmerId buyerId transporterName vehicleNumber vehicleType pickupLocation deliveryLocation estimatedDeliveryDate actualPickupDate actualDeliveryDate status createdAt updatedAt',
    populate: [
      ['farmerId', 'name email'],
      ['buyerId', 'name email'],
      {
        path: 'orderId',
        select: 'cropId',
        populate: { path: 'cropId', select: 'cropName' },
      },
    ],
  },
};

export const getAdminRecords = asyncHandler(async (req, res) => {
  const { type } = req.params;
  const config = recordConfig[type];
  if (!config) {
    throw new AppError('Record type must be crops, bids, orders, payments, or transports.', 400);
  }

  const page = parsePositiveInteger(req.query.page, 1, 'Page');
  const limit = parsePositiveInteger(req.query.limit, 20, 'Limit', 100);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw new AppError('Page is outside the supported range.', 400);
  }

  const filter = {};
  const status = req.query.status;
  if (status !== undefined && status !== 'all') {
    if (typeof status !== 'string' || !config.statuses.includes(status)) {
      throw new AppError('Record status filter is invalid.', 400);
    }
    filter.status = status;
  }

  let query = config.model
    .find(filter)
    .select(config.select)
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit);
  for (const population of config.populate) {
    query = query.populate(
      Array.isArray(population)
        ? { path: population[0], select: population[1] }
        : population
    );
  }

  const [records, total] = await Promise.all([
    query.lean(),
    config.model.countDocuments(filter),
  ]);
  return res.status(200).json({
    success: true,
    data: {
      records,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});
