import { model, Schema } from 'mongoose';
import { addressSchema, lineSchema } from './shared.js';

const orderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    restaurantId: { type: String, ref: 'Restaurant', required: true },
    // Unique: one confirmation can never create two orders.
    confirmationId: { type: String, required: true, unique: true },
    items: { type: [lineSchema], required: true },
    total: { type: Number, required: true, min: 0 },
    address: { type: addressSchema, required: true },
    // Status is derived from these times (see services/orders.ts), never stored.
    placedAt: { type: Date, required: true },
    acceptedAt: { type: Date, required: true },
    preparingAt: { type: Date, required: true },
    outForDeliveryAt: { type: Date, required: true },
    deliveredAt: { type: Date, required: true },
    cancelledAt: { type: Date, default: null },
    etaMinutes: { type: Number, required: true },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });

export const Order = model('Order', orderSchema);
