import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import { Dish } from '../models/index.js';
import { addToCart, viewCart } from '../services/cart.js';
import { createGroupLink, groupAdd, groupMenu } from '../services/group.js';
import { findDish, makeUser, setupDb } from './helpers.js';

before(setupDb);
after(() => mongoose.disconnect());

const anyone = { diet: 'nonveg' as const, allergens: [] };

async function group(profile: object = {}) {
  const host = await makeUser(profile as Record<string, unknown>);
  const dish = await findDish({ city: 'Bengaluru', vegType: 'veg', allergens: { $ne: 'dairy' }, name: /dosa|idli|rice/i });
  await addToCart(host.userId, { dishId: dish._id, quantity: 1, mode: 'add', replaceCart: false });
  const { code } = await createGroupLink(host.userId);
  return { ...host, dish, code };
}

describe('group order', () => {
  it('lets a friend add to the host’s cart', async () => {
    const g = await group();
    await groupAdd(g.code, anyone, g.dish._id, 2);
    assert.equal((await viewCart(g.userId)).items[0]!.quantity, 3);
  });
  it('blocks dishes that break the friend’s or the host’s limits', async () => {
    const g = await group();
    const chicken = await Dish.findOne({ restaurantId: g.dish.restaurantId, vegType: 'nonveg' });
    const dairyDish = await Dish.findOne({ restaurantId: g.dish.restaurantId, allergens: 'dairy' });
    assert.ok(chicken || dairyDish, 'fixture needs a dish to block');
    if (chicken) await assert.rejects(groupAdd(g.code, { diet: 'veg', allergens: [] }, chicken._id, 1), { code: 'PROFILE_VIOLATION' });
    if (dairyDish) await assert.rejects(groupAdd(g.code, { diet: 'nonveg', allergens: ['dairy'] }, dairyDish._id, 1), { code: 'PROFILE_VIOLATION' });
    const host = await group({ allergens: ['dairy'] });
    const dairy = await Dish.findOne({ restaurantId: host.dish.restaurantId, allergens: 'dairy' });
    if (dairy) await assert.rejects(groupAdd(host.code, anyone, dairy._id, 1), { code: 'PROFILE_VIOLATION' });
    const names = (await groupMenu(host.code, anyone)).dishes.map((d) => d.dishId);
    if (dairy) assert.ok(!names.includes(dairy._id));
  });
  it('rejects a wrong code and another restaurant’s dish', async () => {
    const g = await group();
    await assert.rejects(groupAdd('nope', anyone, g.dish._id, 1), { code: 'GROUP_CLOSED' });
    const other = await findDish({ restaurantId: { $ne: g.dish.restaurantId } });
    await assert.rejects(groupAdd(g.code, anyone, other._id, 1), { code: 'DISH_NOT_FOUND' });
  });
  it('closes when the cart is emptied', async () => {
    const g = await group();
    await addToCart(g.userId, { dishId: g.dish._id, quantity: 0, mode: 'set', replaceCart: false });
    await assert.rejects(groupMenu(g.code, anyone), { code: 'GROUP_CLOSED' });
  });
});
