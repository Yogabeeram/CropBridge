import mongoose from 'mongoose';

export const TRANSPORT_STATUSES = [
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
];

export const TRANSPORT_STATUS_TRANSITIONS = {
  assigned: ['picked_up'],
  picked_up: ['in_transit'],
  in_transit: ['delivered'],
  delivered: [],
};

const trackingEntrySchema = new mongoose.Schema({
  status: {
    type: String,
    enum: TRANSPORT_STATUSES,
    required: true,
  },
  location: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200,
  },
  note: {
    type: String,
    trim: true,
    maxlength: 500,
    default: '',
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  timestamp: {
    type: Date,
    required: true,
    default: Date.now,
  },
});

const transportSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    transporterName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    transporterPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    vehicleNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      minlength: 2,
      maxlength: 20,
    },
    vehicleType: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    pickupLocation: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 200,
    },
    deliveryLocation: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 200,
    },
    estimatedDeliveryDate: {
      type: Date,
      required: true,
    },
    actualPickupDate: {
      type: Date,
      default: null,
    },
    actualDeliveryDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: TRANSPORT_STATUSES,
      default: 'assigned',
      required: true,
    },
    trackingHistory: {
      type: [trackingEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

transportSchema.index({ orderId: 1 }, { unique: true });
transportSchema.index({ farmerId: 1, createdAt: -1 });
transportSchema.index({ buyerId: 1, createdAt: -1 });

export const Transport = mongoose.model('Transport', transportSchema);
