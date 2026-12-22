import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Notification } from '../models/Notification.js';
import { toSafeNotification } from '../services/notification.service.js';
import { AppError } from '../utils/AppError.js';

const parsePositiveInteger = (value, defaultValue, label, maximum = Number.MAX_SAFE_INTEGER) => {
  if (value === undefined) return defaultValue;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new AppError(`${label} must be a positive integer no greater than ${maximum}.`, 400);
  }
  return parsed;
};

const validateNotificationId = (id, next) => {
  if (!mongoose.isValidObjectId(id)) {
    next(new AppError('Invalid notification ID format.', 400));
    return false;
  }
  return true;
};

export const getNotifications = asyncHandler(async (req, res, next) => {
  let page;
  let limit;
  try {
    page = parsePositiveInteger(req.query.page, 1, 'Page');
    limit = parsePositiveInteger(req.query.limit, 20, 'Limit', 50);
  } catch (error) {
    return next(error);
  }
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return next(new AppError('Page is outside the supported range.', 400));
  }

  const ownerFilter = { recipientId: req.user._id };
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(ownerFilter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(ownerFilter),
    Notification.countDocuments({ ...ownerFilter, isRead: false }),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      notifications: notifications.map(toSafeNotification),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
      unreadCount,
    },
  });
});

export const markNotificationRead = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!validateNotificationId(id, next)) return;

  let notification = await Notification.findOneAndUpdate(
    { _id: id, recipientId: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } },
    { returnDocument: 'after', runValidators: true }
  ).lean();
  if (!notification) {
    notification = await Notification.findOne({
      _id: id,
      recipientId: req.user._id,
    }).lean();
  }
  if (!notification) {
    return next(new AppError('Notification not found.', 404));
  }

  return res.status(200).json({
    success: true,
    data: { notification: toSafeNotification(notification) },
  });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const readAt = new Date();
  const result = await Notification.updateMany(
    { recipientId: req.user._id, isRead: false },
    { $set: { isRead: true, readAt } }
  );
  return res.status(200).json({
    success: true,
    data: { modifiedCount: result.modifiedCount },
  });
});

export const deleteNotification = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!validateNotificationId(id, next)) return;

  const notification = await Notification.findOneAndDelete({
    _id: id,
    recipientId: req.user._id,
  });
  if (!notification) {
    return next(new AppError('Notification not found.', 404));
  }

  return res.status(200).json({
    success: true,
    message: 'Notification deleted.',
  });
});
