import { Cart, Dish, Restaurant } from '../models/index.js';
import type { AddToCartInput } from '../schemas.js';
import { DomainError } from './errors.js';
import { travelMinutes } from './geo.js';
import {
  allergenNotice, assertAllowed, effectiveAllergens, HIGH_VALUE_LIMIT, isAllowed,
} from './guardrails.js';
import { isOpenNow } from './hours.js';
import { getProfile, type Profile } from './profile.js';

const MAX_QUANTITY = 50;

export async function loadCart(userId: string) {
  try {
    await Cart.updateOne({ userId }, { $setOnInsert: { userId } }, { upsert: true });
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e; // created concurrently
  }
  return (await Cart.findOne({ userId }).lean())!;
}

export async function orderableRestaurant(restaurantId: string, profile: Profile) {
  const r = await Restaurant.findById(restaurantId);
  if (!r) throw new DomainError('RESTAURANT_NOT_FOUND', 'No such restaurant', 404);
  if (r.city !== profile.city) {
    throw new DomainError('NOT_DELIVERABLE', `${r.name} does not deliver to ${profile.city}`);
  }
  if (!isOpenNow(r)) throw new DomainError('RESTAURANT_CLOSED', `${r.name} is closed`);
  return r;
}

export async function addToCart(userId: string, input: AddToCartInput) {
  const { dishId, quantity, mode, replaceCart } = input;
  const removing = mode === 'set' && quantity === 0;
  if (!removing && quantity < 1) throw new DomainError('INVALID_QUANTITY', 'Quantity must be at least 1');
  const profile = await getProfile(userId);
  const dish = await Dish.findById(dishId);
  if (!dish) throw new DomainError('DISH_NOT_FOUND', 'No such dish', 404);
  if (!removing) {
    await orderableRestaurant(dish.restaurantId, profile);
    assertAllowed(profile, dish);
  }

  // Compare-and-swap on version so concurrent edits are never lost.
  for (let attempt = 0; attempt < 5; attempt++) {
    const cart = await loadCart(userId);
    let items = cart.items.map((i) => ({ dishId: i.dishId, quantity: i.quantity }));
    if (!removing && items.length && cart.restaurantId !== dish.restaurantId) {
      if (!replaceCart) {
        throw new DomainError(
          'DIFFERENT_RESTAURANT',
          'The cart has dishes from another restaurant. Set replaceCart to start over.',
          409,
        );
      }
      items = [];
    }
    const existing = items.find((i) => i.dishId === dishId);
    const next = mode === 'set' ? quantity : (existing?.quantity ?? 0) + quantity;
    if (next > MAX_QUANTITY) {
      throw new DomainError('INVALID_QUANTITY', `At most ${MAX_QUANTITY} of one dish`);
    }
    items = items.filter((i) => i.dishId !== dishId);
    if (next > 0) items.push({ dishId, quantity: next });
    const restaurantId = !items.length ? null : removing ? cart.restaurantId : dish.restaurantId;

    const res = await Cart.updateOne(
      { userId, version: cart.version },
      { $set: { items, restaurantId }, $inc: { version: 1 } },
    );
    if (res.modifiedCount) return viewCart(userId);
  }
  throw new DomainError('CART_BUSY', 'The cart changed at the same time, please retry', 409);
}

/** Cart lines priced from the current catalog. */
export async function priceCart(userId: string) {
  const cart = await loadCart(userId);
  const dishes = await Dish.find({ _id: { $in: cart.items.map((i) => i.dishId) } });
  const lines = cart.items.map((i) => {
    const dish = dishes.find((d) => d._id === i.dishId);
    if (!dish) throw new DomainError('DISH_NOT_FOUND', `${i.dishId} is no longer available`, 409);
    return { dish, quantity: i.quantity };
  });
  const total = lines.reduce((sum, l) => sum + l.dish.price * l.quantity, 0);
  return { cart, lines, total };
}

export async function viewCart(userId: string) {
  const profile = await getProfile(userId);
  const { cart, lines, total } = await priceCart(userId);
  const r = cart.restaurantId ? await Restaurant.findById(cart.restaurantId) : null;
  const warnings: string[] = [];
  if (r && !isOpenNow(r)) warnings.push(`${r.name} is closed right now`);
  if (r && r.city !== profile.city) warnings.push(`${r.name} does not deliver to ${profile.city}`);
  for (const { dish } of lines) {
    if (!isAllowed(profile, dish)) warnings.push(`${dish.name} no longer fits your profile`);
  }
  const eta =
    r && lines.length
      ? Math.max(...lines.map((l) => l.dish.prepMinutes)) +
        travelMinutes(r.location!.coordinates, profile.address.location.coordinates)
      : null;

  return {
    restaurantId: r?._id ?? null,
    restaurantName: r?.name ?? null,
    items: lines.map(({ dish, quantity }) => ({
      dishId: dish._id,
      name: dish.name,
      quantity,
      unitPrice: dish.price,
      lineTotal: dish.price * quantity,
      vegType: dish.vegType,
      allergens: effectiveAllergens(dish),
    })),
    itemTotal: total,
    budget: profile.budget,
    overBudget: profile.budget !== null && total > profile.budget,
    requiresHighValueAcknowledgement: total > HIGH_VALUE_LIMIT,
    etaMinutes: eta,
    warnings,
    allergenNotice: allergenNotice(profile.allergens),
  };
}
