import mongoose from 'mongoose';

export const CROP_CATEGORIES = [
  'Grains & Cereals',
  'Vegetables',
  'Fruits',
  'Spices',
  'Pulses & Oilseeds',
  'Coffee & Tea',
  'Other',
];

export const CROP_UNITS = ['kg', 'quintal', 'ton', 'crate', 'bag'];

export const CROP_STATUSES = ['active', 'in_negotiation', 'sold', 'expired', 'draft'];

const cropSchema = new mongoose.Schema(
  {
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Farmer reference is required'],
      index: true,
    },
    cropName: {
      type: String,
      required: [true, 'Crop name is required'],
      trim: true,
      minlength: [2, 'Crop name must be at least 2 characters'],
      maxlength: [120, 'Crop name cannot exceed 120 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: CROP_CATEGORIES,
        message: 'Invalid crop category',
      },
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0.01, 'Quantity must be greater than 0'],
    },
    unit: {
      type: String,
      required: [true, 'Unit is required'],
      enum: {
        values: CROP_UNITS,
        message: 'Unit must be kg, quintal, ton, crate, or bag',
      },
      default: 'kg',
    },
    quality: {
      type: String,
      required: [true, 'Quality grade is required'],
      trim: true,
      minlength: [2, 'Quality grade must be at least 2 characters'],
      maxlength: [60, 'Quality grade cannot exceed 60 characters'],
    },
    expectedPrice: {
      type: Number,
      required: [true, 'Expected price is required'],
      min: [0.01, 'Expected price must be greater than 0'],
    },
    location: {
      type: String,
      required: [true, 'Location is required'],
      trim: true,
      minlength: [2, 'Location must be at least 2 characters'],
      maxlength: [160, 'Location cannot exceed 160 characters'],
    },
    images: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 5,
        message: 'A crop listing can include at most 5 images',
      },
    },
    biddingEndTime: {
      type: Date,
      required: [true, 'Bidding end time is required'],
    },
    status: {
      type: String,
      enum: {
        values: CROP_STATUSES,
        message: 'Invalid crop status',
      },
      default: 'active',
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

export const Crop = mongoose.model('Crop', cropSchema);
