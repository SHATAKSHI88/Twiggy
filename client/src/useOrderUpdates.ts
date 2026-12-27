import { useEffect, useState } from 'react';
import { token } from './api';

export interface OrderUpdate {
  orderId: string;
  status: string;
  restaurantName: string;
  estimatedDeliveryAt: string;
}

/** Reads the order event stream with fetch, because EventSource cannot send a bearer token. */
export function useOrderUpdates() {
  const [updates, setUpdates] = useState<OrderUpdate[]>([]);
  useEffect(() => {
    const abort = new AbortController();
    async function listen() {
      while (!abort.signal.aborted) {
        try {
          const res = await fetch('/api/orders/events', {
            headers: { authorization: `Bearer ${token.get()}` },
            signal: abort.signal,
          });
          if (res.status === 401) return;
          const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
          let buffer = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            const blocks = (buffer + value).split('\n\n');
            buffer = blocks.pop()!;
            for (const block of blocks) {
              if (!block.startsWith('data: ')) continue;
              const next = JSON.parse(block.slice(6)) as OrderUpdate;
              // A reconnect repeats the current status, so skip ones already shown.
              setUpdates((all) =>
                all.some((u) => u.orderId === next.orderId && u.status === next.status) ? all : [...all, next]);
            }
          }
        } catch {
          // Dropped connection: retry below.
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    void listen();
    return () => abort.abort();
  }, []);
  return updates;
}
