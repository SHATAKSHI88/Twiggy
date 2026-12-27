import { MockLanguageModelV4 } from 'ai/test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { Order } from '../models/index.js';
import { allergyMentions } from '../services/allergy-mentions.js';
import { isAffirmative } from '../services/confirm-words.js';
import { placeOrder } from '../services/place.js';
import { getProfile } from '../services/profile.js';
import { findDish, makeUser, setupDb } from './helpers.js';

// A scripted model that does exactly what each test says, including things it shouldn't.
type Step = [tool: string, input: object] | string;
let script: Step[] = [];
let modelCalls = 0;
let n = 0;
const count = { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0, text: 1, reasoning: 0 };
const model = new MockLanguageModelV4({
  doStream: async () => {
    modelCalls++;
    const step = script.shift() ?? 'ok';
    const chunks: any[] = [{ type: 'stream-start', warnings: [] }];
    if (typeof step === 'string') {
      chunks.push({ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: step }, { type: 'text-end', id: 't' });
    } else {
      chunks.push({ type: 'tool-call', toolCallId: `call${++n}`, toolName: step[0], input: JSON.stringify(step[1]) });
    }
    chunks.push({
      type: 'finish',
      finishReason: { unified: typeof step === 'string' ? 'stop' : 'tool-calls', raw: undefined },
      usage: { inputTokens: count, outputTokens: count },
    });
    return { stream: new ReadableStream({ start: (c) => { chunks.forEach((x) => c.enqueue(x)); c.close(); } }) };
  },
});

let http: Server;
let base = '';
before(async () => {
  await setupDb();
  http = createApp({ model }).listen(0);
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});
after(async () => {
  http.closeAllConnections();
  http.close();
  await mongoose.disconnect();
});

async function say(token: string, chatId: string, text: string, steps: Step[] = [], messageId = `m${++n}`) {
  script = [...steps];
  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ id: chatId, messages: [{ id: messageId, role: 'user', parts: [{ type: 'text', text }] }] }),
  });
  assert.equal(res.status, 200);
  const raw = await res.text();
  assert.doesNotMatch(raw, /"type":"error"/);
  return raw;
}

const PLACE: Step = ['place_order', { confirmationId: 'made-up', acknowledgeHighValue: true }];
const orders = (userId: string) => Order.countDocuments({ userId });
async function shopper(quantity = 1, filter: object = {}) {
  const user = await makeUser();
  const dish = await findDish({ city: 'Bengaluru', price: { $gte: 250 }, ...filter });
  const add: Step = ['add_to_cart', { dishId: dish._id, quantity }];
  return { ...user, dish, add };
}

describe('place_order gate', () => {
  it('refuses in the same turn as the preview, even if the message says yes', async () => {
    const u = await shopper();
    const out = await say(u.token, 'a', 'yes, order it', [u.add, ['preview_order', {}], PLACE]);
    assert.match(out, /This preview is new/);
    assert.equal(await orders(u.userId), 0);
  });
  it('needs the very next message to be a clear yes', async () => {
    const u = await shopper();
    await say(u.token, 'a', 'get me that', [u.add, ['preview_order', {}]]);
    assert.match(await say(u.token, 'a', 'yes but make it spicier', [PLACE]), /No confirmed preview/);
    assert.match(await say(u.token, 'a', 'yes', [PLACE]), /No confirmed preview/);
    assert.equal(await orders(u.userId), 0);
  });
  it('places on yes, using the server’s confirmation id', async () => {
    const u = await shopper();
    await say(u.token, 'a', 'get me that', [u.add, ['preview_order', {}]]);
    await say(u.token, 'a', 'Yes, place it', [PLACE]);
    assert.equal(await orders(u.userId), 1);
  });
  it('does not carry a preview into another chat', async () => {
    const u = await shopper();
    await say(u.token, 'a', 'get me that', [u.add, ['preview_order', {}]]);
    await say(u.token, 'b', 'yes', [PLACE]);
    assert.equal(await orders(u.userId), 0);
  });
  it('asks a second time above Rs 2000, without the model', async () => {
    const u = await shopper(10);
    await say(u.token, 'a', 'ten of those', [u.add, ['preview_order', {}]]);
    const calls = modelCalls;
    assert.match(await say(u.token, 'a', 'yes', [PLACE], 'first-yes'), /once more/);
    assert.equal(modelCalls, calls);
    // The same request resent is not a second yes.
    await say(u.token, 'a', 'yes', [PLACE], 'first-yes');
    assert.equal(await orders(u.userId), 0);
    await say(u.token, 'a', 'yes', [PLACE]);
    assert.equal(await orders(u.userId), 1);
  });
});

describe('allergies mentioned in chat', () => {
  it('blocks add, saves to the profile and shows a notice', async () => {
    const u = await shopper(1, { allergens: 'dairy' });
    const out = await say(u.token, 'a', 'I am allergic to dairy', [u.add]);
    assert.match(out, /data-notice/);
    assert.match(out, /PROFILE_VIOLATION/);
    assert.deepEqual((await getProfile(u.userId)).allergens, ['dairy']);
  });
  it('blocks preview and place for a cart filled earlier', async () => {
    const u = await shopper(1, { allergens: 'dairy' });
    const first = await say(u.token, 'a', 'get me that', [u.add, ['preview_order', {}]]);
    const id = /"confirmationId":"(cnf_[\w-]+)"/.exec(first)![1]!;
    const out = await say(u.token, 'a', 'no dairy please', [['preview_order', {}], PLACE]);
    assert.match(out, /PROFILE_VIOLATION/);
    await assert.rejects(placeOrder(u.userId, id), { code: 'PROFILE_VIOLATION' });
    assert.equal(await orders(u.userId), 0);
  });
  it('lets the model record one the parser missed', async () => {
    const u = await shopper(1, { allergens: 'peanut' });
    const out = await say(u.token, 'a', 'peanuts make me very ill', [['record_allergy', { allergens: ['peanut'] }], u.add]);
    assert.match(out, /PROFILE_VIOLATION/);
  });
});

describe('parsers', () => {
  it('accepts only clear confirmations', () => {
    for (const t of ['yes', 'Yes please!', 'yes, place the order', 'go ahead', 'haan kar do', 'confirm', 'haan bhej do']) {
      assert.ok(isAffirmative(t), t);
    }
    for (const t of ['no', 'ok thanks', 'yes?', 'do not place it', 'yes but add one', 'not sure', 'please', 'place', 'nahi mat karo', 'bhej do']) {
      assert.ok(!isAffirmative(t), t);
    }
  });
  it('finds allergy mentions', () => {
    const got = (t: string) => allergyMentions(t).allergens;
    assert.deepEqual(got('no peanuts, I am vegetarian'), ['peanut']);
    assert.deepEqual(got('something without egg or soy'), ['egg', 'soy']);
    assert.deepEqual(got('gluten-free jain food'), ['gluten']);
    assert.deepEqual(got('I have a nut allergy'), ['peanut', 'tree_nut']);
    assert.deepEqual(got('prawns give me an allergic reaction'), ['shellfish', 'fish']);
    assert.deepEqual(got('a coconut dessert with no onions'), []);
    assert.deepEqual(got('moongphali nahi chahiye'), ['peanut']);
    assert.deepEqual(got('bina doodh wala kuch'), ['dairy']);
    assert.ok(allergyMentions('I am allergic to mushrooms').unrecognised);
  });
  it('maps every word it matches', () => {
    const words = 'tree-nuts|treenut|peanut|peanuts|groundnut|groundnuts|dairy|milk|lactose|gluten|wheat|soy|soya|egg|eggs|' +
      'shellfish|seafood|fish|prawn|prawns|shrimp|crab|lobster|nut|nuts|cashew|cashews|almond|almonds|walnut|walnuts|' +
      'pistachio|moongphali|mungfali|doodh|anda';
    for (const w of words.split('|')) assert.ok(allergyMentions(`I am allergic to ${w}`).allergens.length, w);
  });
});
