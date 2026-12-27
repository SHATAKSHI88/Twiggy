import { useCallback, useEffect, useState } from 'react';
import { api, type Cart, type Order } from './api';

/** Refetches when `version` changes and every 5 seconds. */
export function CartPanel({ version }: { version: number }) {
  const [cart, setCart] = useState<Cart>();
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState('');
  const [link, setLink] = useState('');

  async function invite() {
    try {
      const { code } = await api<{ code: string }>('/group', 'POST');
      setLink(`${location.origin}/join/${code}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const load = useCallback(async () => {
    try {
      const [c, orders] = await Promise.all([api<Cart>('/cart'), api<Order[]>('/orders')]);
      setCart(c);
      setOrder(orders[0]);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { void load(); }, [load, version]);
  useEffect(() => {
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function change(path: string, body?: unknown) {
    try {
      await api(path, 'POST', body);
    } catch (e) {
      setError((e as Error).message);
    }
    await load();
  }
  const setQuantity = (dishId: string, quantity: number) => change('/cart/items', { dishId, quantity, mode: 'set' });

  return (
    <aside aria-label="Cart">
      <h2>Cart</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!cart?.items.length ? <p>Your cart is empty. Ask Genie for something to eat.</p> : (
        <>
          <p>{cart.restaurantName}</p>
          <button onClick={invite}>Invite friends</button>
          {link && <input readOnly aria-label="Group order link" value={link} onFocus={(e) => e.target.select()} />}
          <ul>
            {cart.items.map((i) => (
              <li key={i.dishId}>
                <span><i className={`mark ${i.vegType}`} title={i.vegType} /> {i.name}</span>
                <span className="qty">
                  <button aria-label={`One less ${i.name}`} onClick={() => setQuantity(i.dishId, i.quantity - 1)}>−</button>
                  {i.quantity}
                  <button aria-label={`One more ${i.name}`} onClick={() => setQuantity(i.dishId, i.quantity + 1)}>+</button>
                  <span>₹{i.lineTotal}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="total"><span>Item total</span><span>₹{cart.itemTotal}</span></p>
          {cart.etaMinutes && <p>About {cart.etaMinutes} minutes to deliver.</p>}
          {cart.overBudget && <p className="error">Above your usual budget of ₹{cart.budget}.</p>}
          {cart.warnings.map((w) => <p key={w} className="error">{w}</p>)}
          {cart.allergenNotice && <p>{cart.allergenNotice}</p>}
        </>
      )}
      {order && (
        <section>
          <h3>Latest order</h3>
          <p>{order.restaurantName}, ₹{order.itemTotal}</p>
          <p role="status"><strong>{order.status.replaceAll('_', ' ').toLowerCase()}</strong></p>
          {order.cancellable && <button onClick={() => change(`/orders/${order.orderId}/cancel`)}>Cancel order</button>}
        </section>
      )}
    </aside>
  );
}
