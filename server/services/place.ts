import mongoose from 'mongoose';
import { Cart, Confirmation, Order } from '../models/index.js';
import { orderableRestaurant, priceCart } from './cart.js';
import { DomainError } from './errors.js';
import { assertAllowed, HIGH_VALUE_LIMIT } from './guardrails.js';
import { getOrder, schedule } from './orders.js';
import { getProfile } from './profile.js';

const invalid = (message: string) => new DomainError('CONFIRMATION_INVALID', message, 409);

export async function placeOrder(userId: string, confirmationId: string, acknowledged = false) {
  const now = new Date();
  // Scoped to the user: someone else's id looks the same as a made-up one.
  const c = await Confirmation.findOne({ _id: confirmationId, userId });
  if (!c) throw invalid('Unknown confirmation id. Call preview_order first.');
  if (c.usedAt) throw invalid('This confirmation was already used.');
  if (c.expiresAt <= now) throw invalid('Confirmation expired. Preview the order again.');

  // Everything is re-checked: the profile, clock or catalog may have changed since preview.
  const profile = await getProfile(userId);
  const { cart, lines, total } = await priceCart(userId);
  if (cart.version !== c.cartVersion) throw invalid('The cart changed. Preview the order again.');
  await orderableRestaurant(c.restaurantId, profile);
  for (const { dish } of lines) assertAllowed(profile, dish);
  if (total !== c.total) throw invalid('Prices changed. Preview the order again.');
  const [lng, lat] = c.address!.location.coordinates;
  const [pLng, pLat] = profile.address.location.coordinates;
  if (c.address!.line !== profile.address.line || lng !== pLng || lat !== pLat) {
    throw invalid('The delivery address changed. Preview the order again.');
  }
  if (total > HIGH_VALUE_LIMIT && !acknowledged) {
    throw new DomainError(
      'HIGH_VALUE_NOT_ACKNOWLEDGED',
      `Total is Rs ${total}, above Rs ${HIGH_VALUE_LIMIT}. Ask the user, then set acknowledgeHighValue.`,
      409,
    );
  }

  // Use the confirmation, empty the cart and create the order together, or not at all.
  let orderId = '';
  await mongoose.connection.transaction(async (session) => {
    const claimed = await Confirmation.updateOne(
      { _id: confirmationId, userId, usedAt: null, expiresAt: { $gt: now } },
      { usedAt: now },
      { session },
    );
    if (!claimed.modifiedCount) throw invalid('This confirmation was already used.');
    const emptied = await Cart.updateOne(
      { userId, version: c.cartVersion },
      { $set: { items: [], restaurantId: null }, $inc: { version: 1 } },
      { session },
    );
    if (!emptied.modifiedCount) throw invalid('The cart changed. Preview the order again.');
    const [order] = await Order.create(
      [{
        userId, confirmationId, restaurantId: c.restaurantId, items: c.items, total: c.total,
        address: c.address, ...schedule(now, c.prepMinutes, c.travelMinutes),
      }],
      { session },
    );
    orderId = order!.id;
  });
  return getOrder(userId, orderId);
}
