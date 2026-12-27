import { model, Schema } from 'mongoose';
import { CITIES, CUISINES } from './enums.js';
import { pointSchema } from './shared.js';

const restaurantSchema = new Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    city: { type: String, enum: CITIES, required: true },
    cuisine: { type: String, enum: CUISINES, required: true },
    description: { type: String, default: '' }, // UNTRUSTED text
    location: { type: pointSchema, required: true },
    rating: { type: Number, required: true },
    // Minutes after midnight IST. closesAt < opensAt means it closes the next day.
    opensAt: { type: Number, required: true, min: 0, max: 1439 },
    closesAt: { type: Number, required: true, min: 0, max: 1439 },
    isOpen: { type: Boolean, required: true },
    priceBand: { type: Number, required: true, min: 1, max: 4 },
  },
  { versionKey: false },
);

restaurantSchema.index({ city: 1, cuisine: 1, rating: -1 });
restaurantSchema.index({ city: 1, rating: -1 });
restaurantSchema.index({ location: '2dsphere' });

export const Restaurant = model('Restaurant', restaurantSchema);
