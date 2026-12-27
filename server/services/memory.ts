import { Dish, Order, Restaurant } from '../models/index.js';
import { isAllowed } from './guardrails.js';
import { getProfile } from './profile.js';

/** The restaurant the user orders from most, with what they had there last. */
export async function usualOrder(userId: string) {
  const orders = await Order.find({ userId, cancelledAt: null }).sort({ placedAt: -1 }).limit(20);
  if (!orders.length) return null;
  const counts = new Map<string, number>();
  for (const o of orders) counts.set(o.restaurantId, (counts.get(o.restaurantId) ?? 0) + 1);
  // Ties go to the most recent: the map keeps newest-first order.
  const [restaurantId, timesOrdered] = [...counts].sort((a, b) => b[1] - a[1])[0]!;
  const last = orders.find((o) => o.restaurantId === restaurantId)!;

  const profile = await getProfile(userId);
  const [restaurant, dishes] = await Promise.all([
    Restaurant.findById(restaurantId),
    Dish.find({ _id: { $in: last.items.map((i) => i.dishId) } }),
  ]);
  if (!restaurant || restaurant.city !== profile.city) return null;
  // Past orders never override the current diet or allergies.
  const items = last.items.flatMap((i) => {
    const dish = dishes.find((d) => d._id === i.dishId);
    return dish && isAllowed(profile, dish) ? [{ dishId: dish._id, name: dish.name, quantity: i.quantity }] : [];
  });
  if (!items.length) return null;
  return { restaurantId, restaurantName: restaurant.name, timesOrdered, items };
}
