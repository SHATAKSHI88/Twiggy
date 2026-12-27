import { model, Schema } from 'mongoose';

// Only the SHA-256 of a bearer token is stored.
const tokenSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);
tokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Token = model('Token', tokenSchema);
