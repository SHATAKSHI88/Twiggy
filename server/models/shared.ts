import { Schema } from 'mongoose';

export const pointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: { type: [Number], required: true }, // [lng, lat]
  },
  { _id: false },
);

export const addressSchema = new Schema(
  {
    line: { type: String, required: true },
    location: { type: pointSchema, required: true },
  },
  { _id: false },
);

/** Line item frozen at preview/order time, so later price changes don't affect it. */
export const lineSchema = new Schema(
  {
    dishId: { type: String, ref: 'Dish', required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);
