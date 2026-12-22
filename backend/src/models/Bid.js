import mongoose from 'mongoose';

export const BID_STATUSES = ['pending', 'accepted', 'rejected', 'withdrawn'];

const bidSchema = new mongoose.Schema(
  {
    cropId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Crop',
      required: [true, 'Crop reference is required'],
      index: true,
    },
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer reference is required'],
      index: true,
    },
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Farmer reference is required'],
      index: true,
    },
    bidAmount: {
      type: Number,
      required: [true, 'Bid price per unit is required'],
      min: [0.01, 'Bid amount must be greater than 0'],
    },
    quantity: {
      type: Number,
      required: [true, 'Bid quantity is required'],
      min: [0.01, 'Quantity must be greater than 0'],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [500, 'Message cannot exceed 500 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: BID_STATUSES,
      default: 'pending',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

bidSchema.index(
  { cropId: 1, buyerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending' },
  }
);

export const Bid = mongoose.model('Bid', bidSchema);
