import { randomBytes } from 'node:crypto';
import { Confirmation } from '../models/index.js';
import { orderableRestaurant, priceCart } from './cart.js';
import { DomainError } from './errors.js';
import { travelMinutes } from './geo.js';
import { allergenNotice, assertAllowed, HIGH_VALUE_LIMIT } from './guardrails.js';
import { getProfile } from './profile.js';

export const CONFIRMATION_MINUTES = 10;

export async function previewOrder(userId: string) {
  const profile = await getProfile(userId);
  const { cart, lines, total } = await priceCart(userId);
  if (!lines.length) throw new DomainError('CART_EMPTY', 'The cart is empty');
  const r = await orderableRestaurant(cart.restaurantId!, profile);
  for (const { dish } of lines) assertAllowed(profile, dish);

  const items = lines.map(({ dish, quantity }) => ({
    dishId: dish._id, name: dish.name, quantity, unitPrice: dish.price,
  }));
  const prepMinutes = Math.max(...lines.map((l) => l.dish.prepMinutes));
  const travel = travelMinutes(r.location!.coordinates, profile.address.location.coordinates);
  const confirmationId = `cnf_${randomBytes(18).toString('base64url')}`;
  const expiresAt = new Date(Date.now() + CONFIRMATION_MINUTES * 60_000);
  await Confirmation.create({
    _id: confirmationId, userId, cartVersion: cart.version, restaurantId: r._id,
    items, total, address: profile.address, prepMinutes, travelMinutes: travel, expiresAt,
  });

  return {
    confirmationId,
    expiresAt: expiresAt.toISOString(),
    restaurantId: r._id,
    restaurantName: r.name,
    items: items.map((i) => ({ ...i, lineTotal: i.unitPrice * i.quantity })),
    itemTotal: total,
    deliveryAddress: profile.address.line,
    etaMinutes: prepMinutes + travel,
    budget: profile.budget,
    overBudget: profile.budget !== null && total > profile.budget,
    requiresHighValueAcknowledgement: total > HIGH_VALUE_LIMIT,
    allergenNotice: allergenNotice(profile.allergens),
  };
}
