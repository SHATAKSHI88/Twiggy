import { Cart, Confirmation, Order } from '../models/index.js';
import { DomainError } from './errors.js';
import { getOrder, schedule } from './orders.js';

export async function placeOrder(userId: string, confirmationId: string, _acknowledged = false) {
  const now = new Date();
  const c = await Confirmation.findOneAndUpdate(
    { _id: confirmationId, userId, usedAt: null, expiresAt: { $gt: now } },
    { usedAt: now },
  );
  if (!c) throw new DomainError('CONFIRMATION_INVALID', 'Preview the order again', 409);
  const order = await Order.create({
    userId, confirmationId, restaurantId: c.restaurantId, items: c.items, total: c.total,
    address: c.address, ...schedule(now, c.prepMinutes, c.travelMinutes),
  });
  await Cart.updateOne({ userId }, { $set: { items: [], restaurantId: null }, $inc: { version: 1 } });
  return getOrder(userId, order.id);
}
