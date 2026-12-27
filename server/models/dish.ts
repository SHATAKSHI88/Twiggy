import { model, Schema } from 'mongoose';
import { ALLERGENS, CITIES, CUISINES, VEG_TYPES } from './enums.js';

const dishSchema = new Schema(
  {
    _id: { type: String, required: true },
    restaurantId: { type: String, ref: 'Restaurant', required: true },
    // Copied from the restaurant at seed time so dish search needs no join.
    city: { type: String, enum: CITIES, required: true },
    cuisine: { type: String, enum: CUISINES, required: true },
    name: { type: String, required: true },
    vegType: { type: String, enum: VEG_TYPES, required: true },
    jainFriendly: { type: Boolean, required: true },
    spiceLevel: { type: Number, required: true, min: 0, max: 5 },
    allergens: { type: [{ type: String, enum: ALLERGENS }], required: true },
    price: { type: Number, required: true, min: 0 },
    prepMinutes: { type: Number, required: true, min: 0 },
    rating: { type: Number, required: true },
  },
  { versionKey: false },
);

dishSchema.index({ restaurantId: 1, price: 1 });
dishSchema.index({ city: 1, vegType: 1, price: 1 });
dishSchema.index({ city: 1, cuisine: 1, price: 1 });
dishSchema.index({ city: 1, jainFriendly: 1, price: 1 });

export const Dish = model('Dish', dishSchema);
