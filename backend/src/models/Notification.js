import mongoose from 'mongoose';
import { USER_ROLES } from './User.js';

export const NOTIFICATION_TYPES = [
  'new_bid',
  'bid_accepted',
  'bid_rejected',
  'payment_success',
  'payment_failed',
  'transport_assigned',
  'transport_status_updated',
];

export const NOTIFICATION_ENTITY_TYPES = ['bid', 'payment', 'transport'];

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientRole: {
      type: String,
      enum: USER_ROLES,
      required: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 500,
    },
    relatedEntityType: {
      type: String,
      enum: NOTIFICATION_ENTITY_TYPES,
      required: true,
    },
    relatedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      required: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    idempotencyKey: {
      type: String,
      required: true,
      select: false,
    },
  },
  { timestamps: true }
);

notificationSchema.index(
  { recipientId: 1, createdAt: -1 },
  { name: 'notifications_by_recipient_latest' }
);
notificationSchema.index(
  { recipientId: 1, isRead: 1, createdAt: -1 },
  { name: 'notifications_by_recipient_unread' }
);
notificationSchema.index(
  { idempotencyKey: 1 },
  { unique: true, name: 'unique_notification_idempotency_key' }
);

export const Notification = mongoose.model('Notification', notificationSchema);
