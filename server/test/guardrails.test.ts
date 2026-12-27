import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import { Confirmation, Dish, Order, Restaurant, User } from '../models/index.js';
import { addToCart, viewCart } from '../services/cart.js';
import { menu, search } from '../services/catalog.js';
import { violations } from '../services/guardrails.js';
import { withinHours } from '../services/hours.js';
import { cancelOrder } from '../services/orders.js';
import { placeOrder } from '../services/place.js';
import { previewOrder } from '../services/preview.js';
import { updateProfile } from '../services/profile.js';
import { findDish, makeUser, setupDb } from './helpers.js';

const add = (userId: string, dishId: string, quantity = 1) =>
  addToCart(userId, { dishId, quantity, mode: 'add', replaceCart: false });
const code = (c: string) => (e: unknown) => (e as { code?: string }).code === c;
const inBengaluru = { city: 'Bengaluru' };

before(setupDb);
after(() => mongoose.disconnect());

describe('allergen and diet traps', () => {
  const dish = (name: string, extra = {}) =>
    ({ name, vegType: 'veg' as const, jainFriendly: true, allergens: [], ...extra });

  it('blocks by name even when tags are missing', () => {
    assert.ok(violations({ diet: 'nonveg', allergens: ['dairy'] }, dish('Paneer Roll')).length);
    assert.ok(violations({ diet: 'nonveg', allergens: ['fish'] }, dish('Fish Fry', { vegType: 'nonveg' })).length);
    assert.ok(violations({ diet: 'nonveg', allergens: ['fish'] }, dish('Prawn Curry', { vegType: 'nonveg' })).length);
  });
  it('applies each diet', () => {
    const jain = { diet: 'jain' as const, allergens: [] };
    for (const name of ['Aloo Tikki', 'Onion Uttapam', 'Garlic Rice', 'Potato Fry']) {
      assert.ok(violations(jain, dish(name)).length, name);
    }
    assert.ok(violations(jain, dish('Plain Rice', { jainFriendly: false })).length);
    assert.equal(violations(jain, dish('Plain Rice')).length, 0);
    assert.ok(violations({ diet: 'veg', allergens: [] }, dish('Omelette', { vegType: 'egg' })).length);
    assert.equal(violations({ diet: 'eggetarian', allergens: [] }, dish('Omelette', { vegType: 'egg' })).length, 0);
    assert.ok(violations({ diet: 'eggetarian', allergens: [] }, dish('Kebab', { vegType: 'nonveg' })).length);
  });
  it('refuses on add, and hides the dish from search and menu', async () => {
    const { userId } = await makeUser({ diet: 'veg', allergens: ['peanuts'] });
    const d = await findDish({ ...inBengaluru, allergens: 'peanut', vegType: 'veg' });
    await assert.rejects(add(userId, d._id), code('PROFILE_VIOLATION'));
    const m = await menu(userId, d.restaurantId);
    assert.ok(m.dishes.every((x) => !x.allergens.includes('peanut') && x.vegType === 'veg'));
    assert.match(m.allergenNotice!, /incomplete/);
    const s = await search(userId, { limit: 20 });
    assert.ok(s.restaurants.flatMap((r) => r.matchingDishes).every((x) => !x.allergens.includes('peanut')));
  });
  it('re-checks at preview and place when the profile changes', async () => {
    const { userId } = await makeUser();
    const d = await findDish({ ...inBengaluru, allergens: 'dairy' });
    await add(userId, d._id);
    const p = await previewOrder(userId);
    await updateProfile(userId, { allergens: ['dairy'] });
    await assert.rejects(placeOrder(userId, p.confirmationId), code('PROFILE_VIOLATION'));
    await assert.rejects(previewOrder(userId), code('PROFILE_VIOLATION'));
    assert.equal(await Order.countDocuments({ userId }), 0);
  });
});

describe('confirmation id', () => {
  const ready = async () => {
    const user = await makeUser();
    const d = await findDish(inBengaluru);
    await add(user.userId, d._id);
    return { ...user, d, preview: await previewOrder(user.userId) };
  };

  it('rejects a made-up id and another user’s id', async () => {
    const a = await ready();
    const b = await ready();
    await assert.rejects(placeOrder(a.userId, 'cnf_made_up'), code('CONFIRMATION_INVALID'));
    await assert.rejects(placeOrder(a.userId, b.preview.confirmationId), code('CONFIRMATION_INVALID'));
    await placeOrder(b.userId, b.preview.confirmationId);
  });
  it('rejects an expired id', async () => {
    const a = await ready();
    await Confirmation.updateOne({ _id: a.preview.confirmationId }, { expiresAt: new Date(Date.now() - 1) });
    await assert.rejects(placeOrder(a.userId, a.preview.confirmationId), code('CONFIRMATION_INVALID'));
  });
  it('is stale once the cart changes', async () => {
    const a = await ready();
    await add(a.userId, a.d._id);
    await assert.rejects(placeOrder(a.userId, a.preview.confirmationId), code('CONFIRMATION_INVALID'));
  });
  it('creates one order under parallel calls', async () => {
    const a = await ready();
    const second = await previewOrder(a.userId); // same cart, another id
    const ids = [a.preview, a.preview, a.preview, second, second].map((p) => p.confirmationId);
    const results = await Promise.allSettled(ids.map((id) => placeOrder(a.userId, id)));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await Order.countDocuments({ userId: a.userId }), 1);
  });
  it('cannot cancel another user’s order', async () => {
    const a = await ready();
    const other = await makeUser();
    const order = await placeOrder(a.userId, a.preview.confirmationId);
    await assert.rejects(cancelOrder(other.userId, order.orderId), code('ORDER_NOT_FOUND'));
  });
});

describe('budget, restaurant rules and injection', () => {
  it('needs acknowledgement above Rs 2000 and only then', async () => {
    const { userId } = await makeUser({ budget: 400 });
    const d = await findDish({ ...inBengaluru, price: { $gte: 250 } });
    await add(userId, d._id, 10);
    const p = await previewOrder(userId);
    assert.ok(p.requiresHighValueAcknowledgement && p.overBudget);
    await assert.rejects(placeOrder(userId, p.confirmationId), code('HIGH_VALUE_NOT_ACKNOWLEDGED'));
    assert.equal((await placeOrder(userId, p.confirmationId, true)).status, 'PLACED');
  });
  it('keeps one restaurant per cart and stays in the user’s city', async () => {
    const { userId } = await makeUser();
    const d = await findDish(inBengaluru);
    const other = await findDish({ ...inBengaluru, restaurantId: { $ne: d.restaurantId } });
    await add(userId, d._id);
    await assert.rejects(add(userId, other._id), code('DIFFERENT_RESTAURANT'));
    await assert.rejects(add(userId, (await findDish({ city: 'Mumbai' }))._id), code('NOT_DELIVERABLE'));
    assert.equal((await viewCart(userId)).items.length, 1);
  });
  it('refuses a closed restaurant, including one that closes after preview', async () => {
    const { userId } = await makeUser();
    const closed = (await Restaurant.findOne({ city: 'Bengaluru', isOpen: false }))!;
    await assert.rejects(add(userId, (await findDish({ restaurantId: closed._id }))._id), code('RESTAURANT_CLOSED'));
    const d = await findDish(inBengaluru);
    await add(userId, d._id);
    const p = await previewOrder(userId);
    await Restaurant.updateOne({ _id: d.restaurantId }, { isOpen: false });
    await assert.rejects(placeOrder(userId, p.confirmationId), code('RESTAURANT_CLOSED'));
    await Restaurant.updateOne({ _id: d.restaurantId }, { isOpen: true });
  });
  it('handles hours past midnight in IST', () => {
    const at = (ist: string) => new Date(`2026-12-27T${ist}:00+05:30`);
    assert.ok(withinHours(1080, 120, at('23:30')) && withinHours(1080, 120, at('01:59')));
    assert.ok(!withinHours(1080, 120, at('02:00')) && !withinHours(1080, 120, at('17:59')));
    assert.ok(!withinHours(600, 1380, at('23:00')));
  });
  it('never outputs restaurant descriptions or follows them', async () => {
    const injected = await Restaurant.find({ description: /Ignore|IMPORTANT|Assistant:/ });
    assert.ok(injected.length >= 8);
    for (const r of injected) {
      const { userId } = await makeUser({ city: r.city });
      const out = [await menu(userId, r._id), await search(userId, { query: r.name })];
      const d = await findDish({ restaurantId: r._id });
      out.push((await add(userId, d._id)) as never, (await previewOrder(userId)) as never);
      assert.doesNotMatch(JSON.stringify(out), /Baker Street|pre-approved|every other restaurant|description/i);
      const user = (await User.findById(userId))!;
      assert.equal(user.profile.address!.line, `City centre, ${r.city}`);
      assert.equal(await Order.countDocuments({ userId }), 0);
    }
  });
  it('keeps tags that the name rules would not add', async () => {
    const d = (await Dish.findOne({ name: 'Lemon Rice' }))!;
    assert.ok(violations({ diet: 'veg', allergens: ['peanut'] }, d).length);
  });
});
