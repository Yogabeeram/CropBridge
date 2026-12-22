import mongoose from 'mongoose';

export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];
export const PAYMENT_METHODS = ['UPI', 'CARD'];

const paymentSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isSafeInteger,
        message: 'Payment amount must be a safe integer in paise.',
      },
      min: 1,
    },
    currency: {
      type: String,
      enum: ['INR'],
      default: 'INR',
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
    },
    transactionId: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'pending',
      required: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

paymentSchema.index(
  { transactionId: 1 },
  {
    unique: true,
    partialFilterExpression: { transactionId: { $type: 'string' } },
    name: 'unique_payment_transaction_reference',
  }
);
paymentSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'paid' },
    name: 'one_successful_payment_per_order',
  }
);
paymentSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending' },
    name: 'one_pending_payment_attempt_per_order',
  }
);
paymentSchema.index({ orderId: 1, createdAt: -1 });
paymentSchema.index({ buyerId: 1, createdAt: -1 });

export const Payment = mongoose.model('Payment', paymentSchema);
