import { model, Schema } from 'mongoose';
import { addressSchema, lineSchema } from './shared.js';

const confirmationSchema = new Schema(
  {
    _id: { type: String, required: true }, // random, unguessable
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    cartVersion: { type: Number, required: true },
    restaurantId: { type: String, ref: 'Restaurant', required: true },
    items: { type: [lineSchema], required: true },
    total: { type: Number, required: true, min: 0 },
    address: { type: addressSchema, required: true },
    prepMinutes: { type: Number, required: true },
    travelMinutes: { type: Number, required: true },
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

confirmationSchema.index({ userId: 1, createdAt: -1 });
// Cleanup only, a day after expiry. Validity is always checked in code.
confirmationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86_400 });

export const Confirmation = model('Confirmation', confirmationSchema);
