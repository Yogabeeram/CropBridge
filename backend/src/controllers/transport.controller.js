import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Order } from '../models/Order.js';
import {
  Transport,
  TRANSPORT_STATUS_TRANSITIONS,
  TRANSPORT_STATUSES,
} from '../models/Transport.js';
import { createAndEmitNotification } from '../services/notification.service.js';
import { AppError } from '../utils/AppError.js';

const toSafeTransport = (transport) => ({
  _id: transport._id,
  orderId: transport.orderId,
  transporterName: transport.transporterName,
  transporterPhone: transport.transporterPhone,
  vehicleNumber: transport.vehicleNumber,
  vehicleType: transport.vehicleType,
  pickupLocation: transport.pickupLocation,
  deliveryLocation: transport.deliveryLocation,
  estimatedDeliveryDate: transport.estimatedDeliveryDate,
  actualPickupDate: transport.actualPickupDate,
  actualDeliveryDate: transport.actualDeliveryDate,
  status: transport.status,
  trackingHistory: (transport.trackingHistory || []).map((entry) => ({
    _id: entry._id,
    status: entry.status,
    location: entry.location,
    note: entry.note,
    updatedBy: entry.updatedBy,
    timestamp: entry.timestamp,
  })),
  createdAt: transport.createdAt,
  updatedAt: transport.updatedAt,
});

const isValidObjectId = (id) => mongoose.isValidObjectId(id);

const requiredText = (value, label, maxLength) => {
  if (
    typeof value !== 'string' ||
    value.trim().length < 2 ||
    value.trim().length > maxLength
  ) {
    throw new AppError(
      `${label} must be between 2 and ${maxLength} characters.`,
      400
    );
  }
  return value.trim();
};

const validateTransportPhone = (value) => {
  if (typeof value !== 'string') {
    throw new AppError('A valid transporter phone number is required.', 400);
  }
  const phone = value.trim();
  const digits = phone.replace(/\D/g, '');
  if (!/^\+?[0-9][0-9\s().-]{8,19}$/.test(phone) || digits.length < 10 || digits.length > 15) {
    throw new AppError('A valid transporter phone number is required.', 400);
  }
  return phone;
};

const validateVehicleNumber = (value) => {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9 -]{1,19}$/.test(value.trim())
  ) {
    throw new AppError('A valid vehicle number is required.', 400);
  }
  return value.trim().toUpperCase();
};

export const assignTransport = asyncHandler(async (req, res, next) => {
  const { orderId } = req.params;
  if (!isValidObjectId(orderId)) {
    return next(new AppError('Invalid order ID format.', 400));
  }

  const order = await Order.findOne({
    _id: orderId,
    farmerId: req.user._id,
  });
  if (!order) {
    return next(new AppError('Order not found.', 404));
  }
  if (order.paymentStatus !== 'paid') {
    return next(
      new AppError('Successful payment is required before transport assignment.', 409)
    );
  }
  if (order.status === 'cancelled' || order.status === 'delivered') {
    return next(new AppError('Transport cannot be assigned to this order.', 409));
  }

  const body = req.body || {};
  const estimatedDeliveryDate = new Date(body.estimatedDeliveryDate);
  if (
    typeof body.estimatedDeliveryDate !== 'string' ||
    Number.isNaN(estimatedDeliveryDate.getTime()) ||
    estimatedDeliveryDate.getTime() <= Date.now()
  ) {
    return next(
      new AppError('Estimated delivery date must be a valid future date.', 400)
    );
  }

  let transport;
  try {
    transport = await Transport.create({
      orderId: order._id,
      farmerId: order.farmerId,
      buyerId: order.buyerId,
      transporterName: requiredText(body.transporterName, 'Transporter name', 100),
      transporterPhone: validateTransportPhone(body.transporterPhone),
      vehicleNumber: validateVehicleNumber(body.vehicleNumber),
      vehicleType: requiredText(body.vehicleType, 'Vehicle type', 40),
      pickupLocation: requiredText(body.pickupLocation, 'Pickup location', 200),
      deliveryLocation: requiredText(body.deliveryLocation, 'Delivery location', 200),
      estimatedDeliveryDate,
      status: 'assigned',
      trackingHistory: [
        {
          status: 'assigned',
          location: body.pickupLocation.trim(),
          note: 'Transport assigned.',
          updatedBy: req.user._id,
          timestamp: new Date(),
        },
      ],
    });
  } catch (error) {
    if (error?.code === 11000) {
      return next(
        new AppError('Transport has already been assigned to this order.', 409)
      );
    }
    throw error;
  }

  await createAndEmitNotification({
    recipientId: transport.buyerId,
    recipientRole: 'buyer',
    type: 'transport_assigned',
    title: 'Delivery transport assigned',
    message: 'The farmer assigned a transporter to your order.',
    relatedEntityType: 'transport',
    relatedEntityId: transport._id,
    idempotencyKey: `transport:${transport._id}:transport_assigned:${transport.buyerId}`,
  });

  return res.status(201).json({
    success: true,
    message: 'Transport assigned successfully.',
    data: { transport: toSafeTransport(transport) },
  });
});

export const getOrderTransport = asyncHandler(async (req, res, next) => {
  const { orderId } = req.params;
  if (!isValidObjectId(orderId)) {
    return next(new AppError('Invalid order ID format.', 400));
  }

  const ownerField = req.user.role === 'buyer' ? 'buyerId' : 'farmerId';
  const order = await Order.findOne({
    _id: orderId,
    [ownerField]: req.user._id,
  }).select('_id');
  if (!order) {
    return next(new AppError('Order not found.', 404));
  }

  const transport = await Transport.findOne({ orderId: order._id }).lean();
  return res.status(200).json({
    success: true,
    data: { transport: transport ? toSafeTransport(transport) : null },
  });
});

export const updateTransportStatus = asyncHandler(async (req, res, next) => {
  const { transportId } = req.params;
  if (!isValidObjectId(transportId)) {
    return next(new AppError('Invalid transport ID format.', 400));
  }

  const { status, location, note = '' } = req.body || {};
  if (typeof status !== 'string' || !TRANSPORT_STATUSES.includes(status)) {
    return next(new AppError('A valid transport status is required.', 400));
  }
  if (typeof location !== 'string' || location.trim().length < 2 || location.trim().length > 200) {
    return next(new AppError('Tracking location must be between 2 and 200 characters.', 400));
  }
  if (typeof note !== 'string' || note.trim().length > 500) {
    return next(new AppError('Tracking note must be 500 characters or fewer.', 400));
  }

  const transport = await Transport.findOne({
    _id: transportId,
    farmerId: req.user._id,
  });
  if (!transport) {
    return next(new AppError('Transport not found.', 404));
  }

  const nextStatuses = TRANSPORT_STATUS_TRANSITIONS[transport.status] || [];
  if (!nextStatuses.includes(status)) {
    return next(
      new AppError(
        `Cannot change transport status from ${transport.status} to ${status}.`,
        400
      )
    );
  }

  const timestamp = new Date();
  const setFields = { status };
  if (status === 'picked_up') setFields.actualPickupDate = timestamp;
  if (status === 'delivered') setFields.actualDeliveryDate = timestamp;

  const updatedTransport = await Transport.findOneAndUpdate(
    { _id: transport._id, farmerId: req.user._id, status: transport.status },
    {
      $set: setFields,
      $push: {
        trackingHistory: {
          status,
          location: location.trim(),
          note: note.trim(),
          updatedBy: req.user._id,
          timestamp,
        },
      },
    },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updatedTransport) {
    return next(
      new AppError(
        'Transport status changed while you were updating it. Refresh and try again.',
        409
      )
    );
  }

  await createAndEmitNotification({
    recipientId: updatedTransport.buyerId,
    recipientRole: 'buyer',
    type: 'transport_status_updated',
    title: 'Delivery status updated',
    message: `Your delivery is now ${status.replace(/_/g, ' ')}.`,
    relatedEntityType: 'transport',
    relatedEntityId: updatedTransport._id,
    idempotencyKey: `transport:${updatedTransport._id}:status:${status}:${updatedTransport.buyerId}`,
  });

  return res.status(200).json({
    success: true,
    message: `Transport status updated to ${status}.`,
    data: { transport: toSafeTransport(updatedTransport) },
  });
});
