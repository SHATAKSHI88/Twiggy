import { model, Schema } from 'mongoose';
import { CITIES, DIETS, USER_ALLERGENS } from './enums.js';
import { addressSchema } from './shared.js';

const profileSchema = new Schema(
  {
    name: String,
    diet: { type: String, enum: DIETS, required: true },
    allergens: { type: [{ type: String, enum: USER_ALLERGENS }], default: [] },
    city: { type: String, enum: CITIES, required: true },
    address: addressSchema,
    budget: { type: Number, min: 0 },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    email: { type: String, lowercase: true, trim: true }, // absent for eval users
    passwordHash: { type: String, select: false },
    isEval: { type: Boolean, default: false },
    profile: { type: profileSchema, required: true },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });

export const User = model('User', userSchema);
