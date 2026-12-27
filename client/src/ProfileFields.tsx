export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const DIETS = { veg: 'Vegetarian', jain: 'Jain', eggetarian: 'Eggetarian', nonveg: 'Non-vegetarian' };
const ALLERGENS = ['dairy', 'gluten', 'soy', 'peanut', 'tree_nut', 'egg', 'shellfish', 'fish'];

export interface Fields {
  name: string;
  diet: string;
  city: string;
  allergens: string[];
  budget: string;
  address: string;
}
export const emptyFields: Fields = { name: '', diet: 'veg', city: 'Bengaluru', allergens: [], budget: '500', address: '' };

export const toProfile = (f: Fields) => ({
  diet: f.diet,
  city: f.city,
  allergens: f.allergens,
  ...(f.name.trim() && { name: f.name.trim() }),
  ...(Number(f.budget) > 0 && { budget: Number(f.budget) }),
});

export function ProfileFields({ value: f, onChange }: { value: Fields; onChange: (f: Fields) => void }) {
  const set = (patch: Partial<Fields>) => onChange({ ...f, ...patch });
  return (
    <>
      <label>Name<input value={f.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} /></label>
      <label>Diet
        <select value={f.diet} onChange={(e) => set({ diet: e.target.value })}>
          {Object.entries(DIETS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label>City
        <select value={f.city} onChange={(e) => set({ city: e.target.value })}>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Delivery address (blank means city centre)
        <input value={f.address} maxLength={200} onChange={(e) => set({ address: e.target.value })} />
      </label>
      <label>Usual budget per order (₹)
        <input type="number" min="1" value={f.budget} onChange={(e) => set({ budget: e.target.value })} />
      </label>
      <fieldset>
        <legend>Allergies</legend>
        {ALLERGENS.map((a) => (
          <label key={a} className="check">
            <input
              type="checkbox"
              checked={f.allergens.includes(a)}
              onChange={(e) => set({ allergens: e.target.checked ? [...f.allergens, a] : f.allergens.filter((x) => x !== a) })}
            />
            {a.replace('_', ' ')}
          </label>
        ))}
      </fieldset>
    </>
  );
}
