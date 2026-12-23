/**
 * Auth module data models.
 * Users and refreshTokens collections per spec section 7.
 * Models only handle data access — no business logic.
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { UserRole, OrganizerProfileStatus, UserStatus } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// User schema
// ---------------------------------------------------------------------------

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash: string;
  roles: UserRole[];
  emailVerified: boolean;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  organizerProfile?: {
    businessName?: string;
    phone?: string;
    status: OrganizerProfileStatus;
    approvedBy?: Types.ObjectId;
    approvedAt?: Date;
    paystackSubaccountCode?: string;
  };
  status: UserStatus;
}

const organizerProfileSchema = new Schema(
  {
    businessName: { type: String, trim: true },
    phone: { type: String, trim: true },
    status: {
      type: String,
      enum: ['none', 'pending', 'approved', 'rejected', 'suspended'],
      default: 'none',
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    paystackSubaccountCode: { type: String, trim: true },
  },
  { _id: false },
);

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    roles: [{ type: String, enum: ['attendee', 'organizer', 'admin'] }],
    emailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, index: true },
    emailVerificationExpires: { type: Date },
    passwordResetToken: { type: String, index: true },
    passwordResetExpires: { type: Date },
    organizerProfile: organizerProfileSchema,
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
    },
  },
  { timestamps: true },
);

export const UserModel: Model<UserDocument> =
  mongoose.models.User || mongoose.model<UserDocument>('User', userSchema);
// ---------------------------------------------------------------------------
// RefreshToken schema
// ---------------------------------------------------------------------------

export interface RefreshTokenDocument extends Document {
  userId: Types.ObjectId;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt?: Date;
  replacedBy?: string;
  userAgent?: string;
  ip?: string;
}

const refreshTokenSchema = new Schema<RefreshTokenDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tokenHash: { type: String, required: true },
    familyId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedBy: { type: String },
    userAgent: { type: String },
    ip: { type: String },
  },
  { timestamps: true },
);

refreshTokenSchema.index({ userId: 1 });
refreshTokenSchema.index({ familyId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

export const RefreshTokenModel: Model<RefreshTokenDocument> =
  mongoose.models.RefreshToken ||
  mongoose.model<RefreshTokenDocument>('RefreshToken', refreshTokenSchema);

// ---------------------------------------------------------------------------
// Type-safe helper exports
// ---------------------------------------------------------------------------

export type { UserRole, OrganizerProfileStatus, UserStatus };
