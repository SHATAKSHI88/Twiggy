import { model, Schema } from 'mongoose';
import { ORDER_STATUSES } from './enums.js';
import { addressSchema, lineSchema } from './shared.js';

const historySchema = new Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, required: true },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    restaurantId: { type: String, ref: 'Restaurant', required: true },
    // Unique: one confirmation can never create two orders.
    confirmationId: { type: String, required: true, unique: true },
    items: { type: [lineSchema], required: true },
    total: { type: Number, required: true, min: 0 },
    address: { type: addressSchema, required: true },
    status: { type: String, enum: ORDER_STATUSES, required: true, default: 'PLACED' },
    statusHistory: { type: [historySchema], default: [] },
    etaMinutes: { type: Number, required: true },
    nextStatusAt: { type: Date, default: null }, // read by the simulator
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, nextStatusAt: 1 });

export const Order = model('Order', orderSchema);
