import { model, Schema } from 'mongoose';

const itemSchema = new Schema(
  {
    dishId: { type: String, ref: 'Dish', required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

// One cart per user, holding dishes from one restaurant at a time.
const cartSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    restaurantId: { type: String, ref: 'Restaurant', default: null },
    items: { type: [itemSchema], default: [] },
    // Bumped on every change; a confirmation is only valid for the version it previewed.
    version: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);

export const Cart = model('Cart', cartSchema);
