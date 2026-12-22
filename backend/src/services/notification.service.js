import { Notification } from '../models/Notification.js';
import { emitNotificationToUser } from '../config/socket.js';

export const toSafeNotification = (notification) => ({
  _id: notification._id,
  recipientRole: notification.recipientRole,
  type: notification.type,
  title: notification.title,
  message: notification.message,
  relatedEntityType: notification.relatedEntityType,
  relatedEntityId: notification.relatedEntityId,
  isRead: notification.isRead,
  readAt: notification.readAt,
  createdAt: notification.createdAt,
  updatedAt: notification.updatedAt,
});

export const createAndEmitNotification = async (payload) => {
  let notification;
  let inserted = false;

  try {
    const result = await Notification.updateOne(
      { idempotencyKey: payload.idempotencyKey },
      { $setOnInsert: payload },
      { upsert: true, runValidators: true }
    );
    inserted = result.upsertedCount === 1;
    notification = await Notification.findOne({
      idempotencyKey: payload.idempotencyKey,
    }).lean();
  } catch (error) {
    if (error?.code === 11000) {
      try {
        notification = await Notification.findOne({
          idempotencyKey: payload.idempotencyKey,
        }).lean();
      } catch (lookupError) {
        console.error(
          '[Notifications] Failed to load an existing idempotent notification.',
          lookupError
        );
        return null;
      }
    } else {
      console.error('[Notifications] Failed to persist a notification.', error);
      return null;
    }
  }

  if (!notification) {
    console.error(
      `[Notifications] Notification persistence returned no record for ${payload.idempotencyKey}.`
    );
    return null;
  }

  const safeNotification = toSafeNotification(notification);
  if (inserted) {
    emitNotificationToUser(notification.recipientId, safeNotification);
  }
  return safeNotification;
};
