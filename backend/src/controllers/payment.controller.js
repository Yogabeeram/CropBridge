import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { env } from '../config/env.js';
import { Order } from '../models/Order.js';
import { Payment, PAYMENT_METHODS } from '../models/Payment.js';
import { createAndEmitNotification } from '../services/notification.service.js';
import { AppError } from '../utils/AppError.js';

const PAYMENT_FAILURE_REASON = 'Demo payment was simulated as failed.';

const toSafePayment = (payment) => ({
  _id: payment._id,
  orderId: payment.orderId,
  amount: payment.amount,
  currency: payment.currency,
  paymentMethod: payment.paymentMethod,
  transactionId: payment.transactionId,
  status: payment.status,
  paidAt: payment.paidAt,
  failureReason: payment.failureReason,
  createdAt: payment.createdAt,
  updatedAt: payment.updatedAt,
});

const createTransactionId = () =>
  `CBDEMO-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;

const ensureDemoPaymentsEnabled = (next) => {
  if (!env.isProduction) return true;
  next(new AppError('Mock payments are disabled in production.', 503));
  return false;
};

const validateObjectId = (id, label, next) => {
  if (!mongoose.isValidObjectId(id)) {
    next(new AppError(`Invalid ${label} format.`, 400));
    return false;
  }
  return true;
};

const getOrderAmountInPaise = (totalAmount) => {
  const amount = Math.round(Number(totalAmount) * 100);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new AppError('Order amount cannot be used for payment.', 400);
  }
  return amount;
};

export const createOrderPayment = asyncHandler(async (req, res, next) => {
  if (!ensureDemoPaymentsEnabled(next)) return;
  const { orderId } = req.params;
  if (!validateObjectId(orderId, 'order ID', next)) return;

  const { paymentMethod } = req.body || {};
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    return next(new AppError('Payment method must be UPI or CARD.', 400));
  }

  const order = await Order.findOne({ _id: orderId, buyerId: req.user._id });
  if (!order) {
    return next(new AppError('Order not found.', 404));
  }
  if (order.paymentStatus === 'paid') {
    return next(new AppError('This order has already been paid.', 409));
  }
  if (order.status !== 'confirmed') {
    return next(
      new AppError('Only confirmed orders can start a demo payment.', 409)
    );
  }

  const existingPendingPayment = await Payment.exists({
    orderId: order._id,
    status: 'pending',
  });
  if (existingPendingPayment) {
    return next(
      new AppError(
        'A pending demo payment already exists for this order. Complete or retry it before creating another attempt.',
        409
      )
    );
  }

  const amount = getOrderAmountInPaise(order.totalAmount);
  let payment;
  try {
    payment = await Payment.create({
      orderId: order._id,
      buyerId: req.user._id,
      amount,
      currency: 'INR',
      paymentMethod,
      status: 'pending',
    });
  } catch (error) {
    if (error?.code === 11000) {
      return next(
        new AppError(
          'A pending demo payment already exists for this order. Complete or retry it before creating another attempt.',
          409
        )
      );
    }
    throw error;
  }

  return res.status(201).json({
    success: true,
    message: 'Demo payment attempt created.',
    data: {
      payment: toSafePayment(payment),
      checkout: {
        orderReference: order._id.toString(),
        amount: payment.amount,
        currency: payment.currency,
        paymentMethods: PAYMENT_METHODS,
        notice: 'DEMO PAYMENT – NO REAL MONEY IS CHARGED',
      },
    },
  });
});

export const simulatePayment = asyncHandler(async (req, res, next) => {
  if (!ensureDemoPaymentsEnabled(next)) return;

  const { paymentId } = req.params;
  if (!validateObjectId(paymentId, 'payment ID', next)) return;

  const { outcome } = req.body || {};
  if (!['SUCCESS', 'FAILURE'].includes(outcome)) {
    return next(new AppError('Outcome must be SUCCESS or FAILURE.', 400));
  }

  const session = await mongoose.startSession();
  let updatedPayment = null;
  let notificationPayload = null;
  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findOne({
        _id: paymentId,
        buyerId: req.user._id,
      }).session(session);

      if (!payment) {
        throw new AppError('Payment attempt not found.', 404);
      }
      if (payment.status !== 'pending') {
        throw new AppError(
          'This payment attempt has already been processed. Start a new attempt to retry.',
          409
        );
      }

      const order = await Order.findOne({
        _id: payment.orderId,
        buyerId: req.user._id,
      }).session(session);
      if (!order) {
        throw new AppError('Order not found.', 404);
      }
      if (order.paymentStatus === 'paid') {
        throw new AppError('This order has already been paid.', 409);
      }
      if (order.status !== 'confirmed') {
        throw new AppError(
          'Only confirmed orders can complete a demo payment.',
          409
        );
      }

      const isSuccess = outcome === 'SUCCESS';
      const transactionId = createTransactionId();
      updatedPayment = await Payment.findOneAndUpdate(
        { _id: payment._id, buyerId: req.user._id, status: 'pending' },
        {
          $set: {
            status: isSuccess ? 'paid' : 'failed',
            transactionId,
            paidAt: isSuccess ? new Date() : null,
            failureReason: isSuccess ? null : PAYMENT_FAILURE_REASON,
          },
        },
        { returnDocument: 'after', runValidators: true, session }
      );

      if (!updatedPayment) {
        throw new AppError(
          'This payment attempt has already been processed.',
          409
        );
      }

      if (isSuccess) {
        const updatedOrder = await Order.findOneAndUpdate(
          {
            _id: order._id,
            buyerId: req.user._id,
            paymentStatus: { $ne: 'paid' },
            status: 'confirmed',
          },
          { $set: { paymentStatus: 'paid' } },
          { returnDocument: 'after', runValidators: true, session }
        );

        if (!updatedOrder) {
          throw new AppError(
            'This order has already been paid or is no longer eligible.',
            409
          );
        }
        notificationPayload = {
          recipientId: order.farmerId,
          recipientRole: 'farmer',
          type: 'payment_success',
          title: 'Demo payment successful',
          message: `The buyer completed the demo payment of ₹${(updatedPayment.amount / 100).toLocaleString('en-IN')}.`,
          relatedEntityType: 'payment',
          relatedEntityId: updatedPayment._id,
          idempotencyKey: `payment:${updatedPayment._id}:payment_success:${order.farmerId}`,
        };
      } else {
        notificationPayload = {
          recipientId: order.buyerId,
          recipientRole: 'buyer',
          type: 'payment_failed',
          title: 'Demo payment failed',
          message: 'Your demo payment could not be completed. You can retry from the order details page.',
          relatedEntityType: 'payment',
          relatedEntityId: updatedPayment._id,
          idempotencyKey: `payment:${updatedPayment._id}:payment_failed:${order.buyerId}`,
        };
      }
    });
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    if (
      error?.code === 11000 ||
      error?.code === 112 ||
      error?.hasErrorLabel?.('TransientTransactionError')
    ) {
      return next(
        new AppError(
          'Payment could not be completed because the order was updated concurrently. Refresh and try a new attempt.',
          409
        )
      );
    }
    return next(error);
  } finally {
    await session.endSession();
  }

  await createAndEmitNotification(notificationPayload);

  return res.status(200).json({
    success: true,
    message:
      updatedPayment.status === 'paid'
        ? 'Demo payment succeeded. No real money was charged.'
        : 'Demo payment failed. You can start a new attempt.',
    data: { payment: toSafePayment(updatedPayment) },
  });
});

export const getOrderPayments = asyncHandler(async (req, res, next) => {
  const { orderId } = req.params;
  if (!validateObjectId(orderId, 'order ID', next)) return;

  const ownerField = req.user.role === 'buyer' ? 'buyerId' : 'farmerId';
  const order = await Order.findOne({
    _id: orderId,
    [ownerField]: req.user._id,
  }).select('_id totalAmount paymentStatus');

  if (!order) {
    return next(new AppError('Order not found.', 404));
  }

  const payments = await Payment.find({ orderId: order._id })
    .sort({ createdAt: -1 })
    .lean();

  return res.status(200).json({
    success: true,
    data: {
      order: {
        _id: order._id,
        totalAmount: order.totalAmount,
        paymentStatus: order.paymentStatus || 'pending',
      },
      payments: payments.map(toSafePayment),
    },
  });
});
