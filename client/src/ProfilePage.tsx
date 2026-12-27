import { type FormEvent, useEffect, useState } from 'react';
import { api, type Profile } from './api';
import { type Fields, ProfileFields, toProfile } from './ProfileFields';

const toFields = (p: Profile): Fields => ({
  name: p.name ?? '',
  diet: p.diet,
  city: p.city,
  allergens: p.allergens,
  budget: p.budget ? String(p.budget) : '',
  address: p.address.line,
});

export function ProfilePage() {
  const [saved, setSaved] = useState<Profile>();
  const [fields, setFields] = useState<Fields>();
  const [message, setMessage] = useState('');

  useEffect(() => {
    api<Profile>('/profile')
      .then((p) => { setSaved(p); setFields(toFields(p)); })
      .catch((e: Error) => setMessage(e.message));
  }, []);

  if (!fields || !saved) return <main className="card">{message || 'Loading your profile…'}</main>;

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const line = fields!.address.trim();
      // Sending an address resets its map position, so only send it when edited.
      const address = line && line !== saved!.address.line ? { address: { line } } : {};
      const p = await api<Profile>('/profile', 'PUT', { ...toProfile(fields!), ...address });
      setSaved(p);
      setFields(toFields(p));
      setMessage('Profile saved');
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  return (
    <main className="card">
      <h2>Your profile</h2>
      <form onSubmit={submit}>
        <ProfileFields value={fields} onChange={(f) => { setFields(f); setMessage(''); }} />
        <button>Save profile</button>
        <p role="status">{message}</p>
      </form>
    </main>
  );
}
