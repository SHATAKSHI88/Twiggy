import { createHash, randomBytes } from 'node:crypto';
import { Dish, GroupLink, Restaurant } from '../models/index.js';
import { addToCart, loadCart, orderableRestaurant } from './cart.js';
import { DomainError } from './errors.js';
import { assertAllowed, isAllowed, type Restrictions } from './guardrails.js';
import { getProfile } from './profile.js';

const HOURS = 1;
const hash = (code: string) => createHash('sha256').update(code).digest('hex');

export async function createGroupLink(hostId: string) {
  const cart = await loadCart(hostId);
  if (!cart.restaurantId) throw new DomainError('CART_EMPTY', 'Add a dish first, then invite friends');
  const code = randomBytes(18).toString('base64url');
  const expiresAt = new Date(Date.now() + HOURS * 3_600_000);
  await GroupLink.create({ _id: hash(code), hostId, restaurantId: cart.restaurantId, expiresAt });
  return { code, expiresAt: expiresAt.toISOString() };
}

async function openLink(code: string) {
  const link = await GroupLink.findOne({ _id: hash(code), expiresAt: { $gt: new Date() } });
  const hostId = link ? String(link.hostId) : '';
  // Closes once the host orders, empties the cart or switches restaurant.
  if (!link || (await loadCart(hostId)).restaurantId !== link.restaurantId) {
    throw new DomainError('GROUP_CLOSED', 'This group order is closed', 404);
  }
  return { hostId, restaurantId: link.restaurantId };
}

/** Dishes that are safe for both the friend and the host, whose cart this is. */
export async function groupMenu(code: string, friend: Restrictions) {
  const { hostId, restaurantId } = await openLink(code);
  const host = await getProfile(hostId);
  const restaurant = await Restaurant.findById(restaurantId);
  const dishes = await Dish.find({ restaurantId }).sort({ _id: 1 });
  return {
    restaurantName: restaurant!.name,
    dishes: dishes
      .filter((d) => isAllowed(friend, d) && isAllowed(host, d))
      .map((d) => ({ dishId: d._id, name: d.name, price: d.price })),
  };
}

export async function groupAdd(code: string, friend: Restrictions, dishId: string, quantity: number) {
  const { hostId, restaurantId } = await openLink(code);
  const dish = await Dish.findById(dishId);
  if (!dish || dish.restaurantId !== restaurantId) {
    throw new DomainError('DISH_NOT_FOUND', 'Not on this menu', 404);
  }
  assertAllowed(friend, dish);
  await orderableRestaurant(restaurantId, await getProfile(hostId));
  // addToCart re-checks the host's profile. It never places an order.
  await addToCart(hostId, { dishId, quantity, mode: 'add', replaceCart: false });
  return { added: dish.name, quantity };
}
