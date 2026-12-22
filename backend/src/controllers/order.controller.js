import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Order, ORDER_STATUS_TRANSITIONS, ORDER_STATUSES } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Transport } from '../models/Transport.js';
import { AppError } from '../utils/AppError.js';

const populateOrderForRole = (query, role) =>
  query
    .populate('cropId', 'cropName category unit images location')
    .populate(
      role === 'buyer' ? 'farmerId' : 'buyerId',
      'name address phone'
    );

export const getMyOrders = asyncHandler(async (req, res) => {
  const ownerField = req.user.role === 'buyer' ? 'buyerId' : 'farmerId';
  const orders = await populateOrderForRole(
    Order.find({ [ownerField]: req.user._id }).sort({ createdAt: -1 }),
    req.user.role
  );
  const paymentAttempts = orders.length
    ? await Payment.find({ orderId: { $in: orders.map((order) => order._id) } })
        .sort({ createdAt: -1 })
        .select(
          'orderId amount currency paymentMethod transactionId status paidAt failureReason createdAt'
        )
        .lean()
    : [];
  const transports = orders.length
    ? await Transport.find({ orderId: { $in: orders.map((order) => order._id) } })
        .select(
          '_id orderId transporterName transporterPhone vehicleNumber vehicleType pickupLocation deliveryLocation estimatedDeliveryDate actualPickupDate actualDeliveryDate status trackingHistory createdAt updatedAt'
        )
        .lean()
    : [];
  const transportByOrder = new Map(
    transports.map((transport) => [transport.orderId.toString(), transport])
  );
  const latestPaymentByOrder = new Map();
  for (const payment of paymentAttempts) {
    const key = payment.orderId.toString();
    const current = latestPaymentByOrder.get(key);
    if (!current || (payment.status === 'paid' && current.status !== 'paid')) {
      latestPaymentByOrder.set(key, payment);
    }
  }
  const ordersWithPaymentSummary = orders.map((order) => {
    const serializedOrder = order.toJSON();
    const payment = latestPaymentByOrder.get(order._id.toString());
    serializedOrder.paymentSummary = payment
      ? {
          amount: payment.amount,
          currency: payment.currency,
          paymentMethod: payment.paymentMethod,
          transactionId: payment.transactionId,
          status: payment.status,
          paidAt: payment.paidAt,
          failureReason: payment.failureReason,
          createdAt: payment.createdAt,
        }
      : null;
    const assignedTransport = transportByOrder.get(order._id.toString());
    serializedOrder.transport = assignedTransport
      ? {
          _id: assignedTransport._id,
          orderId: assignedTransport.orderId,
          transporterName: assignedTransport.transporterName,
          transporterPhone: assignedTransport.transporterPhone,
          vehicleNumber: assignedTransport.vehicleNumber,
          vehicleType: assignedTransport.vehicleType,
          pickupLocation: assignedTransport.pickupLocation,
          deliveryLocation: assignedTransport.deliveryLocation,
          estimatedDeliveryDate: assignedTransport.estimatedDeliveryDate,
          actualPickupDate: assignedTransport.actualPickupDate,
          actualDeliveryDate: assignedTransport.actualDeliveryDate,
          status: assignedTransport.status,
          trackingHistory: assignedTransport.trackingHistory,
          createdAt: assignedTransport.createdAt,
          updatedAt: assignedTransport.updatedAt,
        }
      : null;
    return serializedOrder;
  });

  return res.status(200).json({
    success: true,
    count: orders.length,
    data: { orders: ordersWithPaymentSummary },
  });
});

export const getOrderById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid order ID format.', 400));
  }

  const ownerField = req.user.role === 'buyer' ? 'buyerId' : 'farmerId';
  const order = await populateOrderForRole(
    Order.findOne({ _id: id, [ownerField]: req.user._id }),
    req.user.role
  );

  if (!order) {
    return next(new AppError('Order not found.', 404));
  }

  return res.status(200).json({
    success: true,
    data: { order },
  });
});

export const updateOrderStatus = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const status = req.body?.status;

  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid order ID format.', 400));
  }

  if (typeof status !== 'string' || !ORDER_STATUSES.includes(status)) {
    return next(new AppError('A valid order status is required.', 400));
  }

  const order = await Order.findOne({ _id: id, farmerId: req.user._id });
  if (!order) {
    return next(new AppError('Order not found.', 404));
  }

  const validNextStatuses = ORDER_STATUS_TRANSITIONS[order.status] || [];
  if (!validNextStatuses.includes(status)) {
    return next(
      new AppError(
        `Cannot change order status from ${order.status} to ${status}.`,
        400
      )
    );
  }
  if (status === 'processing' && order.paymentStatus !== 'paid') {
    return next(
      new AppError('Order payment must succeed before processing can begin.', 409)
    );
  }

  const historyEntries = [];
  if (order.statusHistory.length === 0) {
    historyEntries.push({
      status: order.status,
      changedAt: order.createdAt,
      changedBy: order.farmerId,
    });
  }
  historyEntries.push({
    status,
    changedAt: new Date(),
    changedBy: req.user._id,
  });

  const updatedOrder = await populateOrderForRole(
    Order.findOneAndUpdate(
      { _id: id, farmerId: req.user._id, status: order.status },
      {
        $set: { status },
        $push: { statusHistory: { $each: historyEntries } },
      },
      { returnDocument: 'after', runValidators: true }
    ),
    'farmer'
  );

  if (!updatedOrder) {
    return next(
      new AppError(
        'Order status changed while you were updating it. Refresh and try again.',
        409
      )
    );
  }

  return res.status(200).json({
    success: true,
    message: `Order status updated to ${status}.`,
    data: { order: updatedOrder },
  });
});
