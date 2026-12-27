import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { addToCart } from '../services/cart.js';
import { usualOrder } from '../services/memory.js';
import { placeOrder } from '../services/place.js';
import { previewOrder } from '../services/preview.js';
import { updateProfile } from '../services/profile.js';
import { findDish, makeUser, setupDb } from './helpers.js';

let http: Server;
let base = '';
before(async () => {
  await setupDb();
  http = createApp().listen(0);
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});
after(async () => {
  http.closeAllConnections();
  http.close();
  await mongoose.disconnect();
});

async function ordered() {
  const user = await makeUser();
  const dish = await findDish({ city: 'Bengaluru', allergens: 'dairy' });
  await addToCart(user.userId, { dishId: dish._id, quantity: 2, mode: 'add', replaceCart: false });
  const { confirmationId } = await previewOrder(user.userId);
  await placeOrder(user.userId, confirmationId);
  return { ...user, dish };
}

describe('usual order', () => {
  it('is empty for a new user and remembers a past order', async () => {
    assert.equal(await usualOrder((await makeUser()).userId), null);
    const u = await ordered();
    const usual = await usualOrder(u.userId);
    assert.deepEqual(usual?.items.map((i) => [i.dishId, i.quantity]), [[u.dish._id, 2]]);
  });
  it('drops dishes that no longer fit the profile', async () => {
    const u = await ordered();
    await updateProfile(u.userId, { allergens: ['dairy'] });
    assert.equal(await usualOrder(u.userId), null);
  });
});

describe('order events', () => {
  it('needs a token', async () => {
    assert.equal((await fetch(`${base}/api/orders/events`)).status, 401);
  });
  it('pushes the current status of the user’s own order', async () => {
    const u = await ordered();
    const abort = new AbortController();
    const res = await fetch(`${base}/api/orders/events`, {
      headers: { authorization: `Bearer ${u.token}` },
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10_000)]),
    });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let got = '';
    while (!got.includes('data: ')) got += (await reader.read()).value;
    abort.abort();
    assert.match(got, /"status":"PLACED"/);
  });
});
