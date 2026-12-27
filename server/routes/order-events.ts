import { Router } from 'express';
import { requireAuth } from '../http.js';
import { DomainError } from '../services/errors.js';
import { getOrder } from '../services/orders.js';

const FINAL = ['DELIVERED', 'CANCELLED'];

/** Server-sent events: one message each time the latest order changes status. */
export function orderEventRoutes(intervalMs = 3000) {
  const router = Router();
  router.get('/orders/events', requireAuth, (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    let seen: string | undefined;
    let first = true;
    let timer: NodeJS.Timeout | undefined;
    let closed = false;

    async function tick() {
      try {
        const o = await getOrder(res.locals.userId);
        const key = `${o.orderId}:${o.status}`;
        // On connect, orders already finished are old news.
        if (!closed && key !== seen && !(first && FINAL.includes(o.status))) {
          const { orderId, status, restaurantName, estimatedDeliveryAt } = o;
          res.write(`data: ${JSON.stringify({ orderId, status, restaurantName, estimatedDeliveryAt })}\n\n`);
        }
        seen = key;
      } catch (e) {
        if (!(e instanceof DomainError)) console.error(e); // no order yet is normal
      }
      first = false;
      if (closed) return;
      res.write(': ping\n\n');
      timer = setTimeout(tick, intervalMs);
    }
    res.on('close', () => {
      closed = true;
      clearTimeout(timer);
    });
    void tick();
  });
  return router;
}
