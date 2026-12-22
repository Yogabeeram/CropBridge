import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

export const USER_ROLES = ['farmer', 'buyer', 'admin'];
export const ACCOUNT_STATUSES = ['active', 'inactive'];
export const FARMER_VERIFICATION_STATUSES = [
  'not_applicable',
  'pending',
  'verified',
  'rejected',
];

const sanitizeUser = (_doc, ret) => {
  delete ret.password;
  delete ret.__v;
  delete ret.tokenVersion;
  delete ret.verificationReviewedBy;
  if (ret.role !== 'farmer') {
    delete ret.verificationStatus;
    delete ret.verificationSubmittedAt;
    delete ret.verificationReviewedAt;
    delete ret.verificationRejectionReason;
  }
  return ret;
};

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        'Please provide a valid email address',
      ],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      minlength: [7, 'Phone number must be at least 7 digits'],
      maxlength: [20, 'Phone number cannot exceed 20 characters'],
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
      minlength: [3, 'Address must be at least 3 characters'],
      maxlength: [200, 'Address cannot exceed 200 characters'],
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Role must be farmer, buyer, or admin',
      },
      default: 'buyer',
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'active',
      required: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      required: true,
      select: false,
    },
    verificationStatus: {
      type: String,
      enum: FARMER_VERIFICATION_STATUSES,
      default() {
        return this.role === 'farmer' ? 'pending' : 'not_applicable';
      },
      required: true,
    },
    verificationSubmittedAt: {
      type: Date,
      default: null,
    },
    verificationReviewedAt: {
      type: Date,
      default: null,
    },
    verificationReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verificationRejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform: sanitizeUser,
    },
    toObject: {
      transform: sanitizeUser,
    },
  }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) {
    return;
  }

  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model('User', userSchema);
