import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, it } from 'node:test';
import { createApp } from '../app.js';
import { setupDb } from './helpers.js';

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

const post = (path: string, body: object) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

it('rejects a missing or wrong bearer token', async () => {
  assert.equal((await post('/mcp', {})).status, 401);
  const res = await fetch(`${base}/mcp`, { method: 'POST', headers: { authorization: 'Bearer nope' } });
  assert.equal(res.status, 401);
});

it('runs the whole flow with a test token', async () => {
  const profile = { diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 };
  const { token } = (await (await post('/api/eval/token', profile)).json()) as { token: string };
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  }));

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    'add_to_cart', 'cancel_order', 'get_menu', 'place_order',
    'preview_order', 'search_restaurants', 'track_order', 'view_cart',
  ]);
  assert.ok(tools.every((t) => t.inputSchema && t.outputSchema));

  // callTool also validates structuredContent against each output schema.
  const call = async (name: string, args: object = {}) => {
    const r = await client.callTool({ name, arguments: args as Record<string, unknown> });
    const text = (r.content as { text: string }[])[0]!.text;
    return { isError: !!r.isError, text, data: r.structuredContent as Record<string, any> };
  };
  const ok = async (name: string, args?: object) => {
    const r = await call(name, args);
    assert.ok(!r.isError, `${name}: ${r.text}`);
    return r.data;
  };

  await ok('search_restaurants', { maxPrice: 400 });
  await ok('get_menu', { restaurantId: 'R001' });
  assert.match((await call('add_to_cart', { dishId: 'D0002' })).text, /PROFILE_VIOLATION/);
  await ok('add_to_cart', { dishId: 'D0001' });
  await ok('add_to_cart', { dishId: 'D0001', quantity: 2, mode: 'set' });
  await ok('view_cart');
  assert.ok((await call('place_order', {})).isError, 'place_order needs a confirmation id');
  const preview = await ok('preview_order');
  const order = await ok('place_order', { confirmationId: preview.confirmationId });
  await ok('track_order');
  assert.equal((await ok('cancel_order', { orderId: order.orderId })).status, 'CANCELLED');
  await client.close();
});
