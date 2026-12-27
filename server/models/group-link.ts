import { model, Schema } from 'mongoose';

// Lets friends add dishes to the host's cart. Only a hash of the link code is stored.
const groupLinkSchema = new Schema({
  _id: { type: String, required: true },
  hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  restaurantId: { type: String, ref: 'Restaurant', required: true },
  expiresAt: { type: Date, required: true },
});
groupLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const GroupLink = model('GroupLink', groupLinkSchema);
