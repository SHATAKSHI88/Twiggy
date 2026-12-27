import { useState } from 'react';
import { api } from './api';

interface Menu {
  restaurantName: string;
  dishes: { dishId: string; name: string; price: number }[];
}
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'egg', 'soy', 'fish', 'shellfish'];

/** The page a friend sees from a shared group order link. */
export function Join({ code }: { code: string }) {
  const [diet, setDiet] = useState('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [menu, setMenu] = useState<Menu>();
  const [message, setMessage] = useState('');

  async function run(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  const load = () => run(async () => {
    setMenu(await api<Menu>(`/group/${code}/menu`, 'POST', { diet, allergens }));
    setMessage('');
  });
  const add = (dishId: string) => run(async () => {
    const r = await api<{ added: string }>(`/group/${code}/items`, 'POST', { diet, allergens, dishId, quantity: 1 });
    setMessage(`Added ${r.added}`);
  });
  const toggle = (a: string) => {
    setMenu(undefined);
    setAllergens((all) => (all.includes(a) ? all.filter((x) => x !== a) : [...all, a]));
  };

  return (
    <main className="card">
      <h2>Join the group order</h2>
      <label>Your diet
        <select value={diet} onChange={(e) => { setDiet(e.target.value); setMenu(undefined); }}>
          {['veg', 'jain', 'eggetarian', 'nonveg'].map((d) => <option key={d}>{d}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>Your allergies</legend>
        {ALLERGENS.map((a) => (
          <label key={a} className="check">
            <input type="checkbox" checked={allergens.includes(a)} onChange={() => toggle(a)} /> {a.replace('_', ' ')}
          </label>
        ))}
      </fieldset>
      <button className="primary" onClick={load}>Show dishes</button>
      {message && <p role="status">{message}</p>}
      {menu && (
        <>
          <h3>{menu.restaurantName}</h3>
          {!menu.dishes.length && <p>No dish here fits everyone’s limits.</p>}
          <ul>
            {menu.dishes.map((d) => (
              <li key={d.dishId}>{d.name}, ₹{d.price} <button onClick={() => add(d.dishId)}>Add</button></li>
            ))}
          </ul>
          <p>Allergen data may be incomplete. The host places and pays for the order.</p>
        </>
      )}
    </main>
  );
}
