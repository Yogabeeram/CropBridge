import mongoose from 'mongoose';
import { CROP_UNITS } from './Crop.js';

export const ORDER_STATUSES = [
  'confirmed',
  'processing',
  'ready_for_pickup',
  'in_transit',
  'delivered',
  'cancelled',
];

export const ORDER_STATUS_TRANSITIONS = {
  confirmed: ['processing'],
  processing: ['ready_for_pickup'],
  ready_for_pickup: ['in_transit'],
  in_transit: ['delivered'],
  delivered: [],
  cancelled: [],
};

const orderStatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    cropId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Crop',
      required: [true, 'Crop reference is required'],
    },
    bidId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bid',
      required: [true, 'Bid reference is required'],
    },
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Farmer reference is required'],
    },
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer reference is required'],
    },
    quantity: {
      type: Number,
      required: [true, 'Order quantity is required'],
      min: [0.01, 'Quantity must be greater than 0'],
    },
    unit: {
      type: String,
      required: [true, 'Unit is required'],
      enum: CROP_UNITS,
    },
    agreedPrice: {
      type: Number,
      required: [true, 'Agreed price per unit is required'],
      min: [0.01, 'Agreed price must be greater than 0'],
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0.01, 'Total amount must be greater than 0'],
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'confirmed',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    statusHistory: {
      type: [orderStatusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

orderSchema.index({ cropId: 1 }, { unique: true });
orderSchema.index({ bidId: 1 }, { unique: true });
orderSchema.index({ farmerId: 1, createdAt: -1 });
orderSchema.index({ buyerId: 1, createdAt: -1 });

export const Order = mongoose.model('Order', orderSchema);
