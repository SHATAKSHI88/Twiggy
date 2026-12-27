import { Router } from 'express';
import { requireAuth } from '../http.js';
import { addToCartInput, placeInput, searchInput } from '../schemas.js';
import { addToCart, viewCart } from '../services/cart.js';
import { menu, search } from '../services/catalog.js';
import { usualOrder } from '../services/memory.js';
import { cancelOrder, getOrder, listOrders } from '../services/orders.js';
import { placeOrder } from '../services/place.js';
import { previewOrder } from '../services/preview.js';

const NUMERIC = ['maxPrice', 'minRating', 'maxEtaMinutes', 'minSpice', 'maxSpice', 'limit'];
const BOOLEAN = ['vegOnly', 'includeClosed'];

// Query strings are text; convert known keys, then validate with the shared schema.
function fromQuery(query: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(query).map(([key, v]) => {
      if (NUMERIC.includes(key) && typeof v === 'string' && v !== '') return [key, Number(v)];
      if (BOOLEAN.includes(key) && (v === 'true' || v === 'false')) return [key, v === 'true'];
      if (key === 'excludeAllergens' && typeof v === 'string') return [key, v.split(',')];
      return [key, v];
    }),
  );
}

export function commerceRoutes() {
  const router = Router();
  router.use(['/restaurants', '/cart', '/orders'], requireAuth);

  router.get('/restaurants', async (req, res) => {
    res.json(await search(res.locals.userId, searchInput.parse(fromQuery(req.query))));
  });
  router.get('/restaurants/:id/menu', async (req, res) => {
    res.json(await menu(res.locals.userId, String(req.params.id)));
  });
  router.get('/cart', async (_req, res) => {
    res.json(await viewCart(res.locals.userId));
  });
  router.post('/cart/items', async (req, res) => {
    res.json(await addToCart(res.locals.userId, addToCartInput.parse(req.body)));
  });
  router.post('/orders/preview', async (_req, res) => {
    res.json(await previewOrder(res.locals.userId));
  });
  router.post('/orders', async (req, res) => {
    const { confirmationId, acknowledgeHighValue } = placeInput.parse(req.body);
    res.status(201).json(await placeOrder(res.locals.userId, confirmationId, acknowledgeHighValue));
  });
  router.get('/orders', async (_req, res) => {
    res.json(await listOrders(res.locals.userId));
  });
  router.get('/orders/usual', async (_req, res) => {
    res.json(await usualOrder(res.locals.userId));
  });
  router.get('/orders/:id', async (req, res) => {
    res.json(await getOrder(res.locals.userId, String(req.params.id)));
  });
  router.post('/orders/:id/cancel', async (req, res) => {
    res.json(await cancelOrder(res.locals.userId, String(req.params.id)));
  });
  return router;
}
