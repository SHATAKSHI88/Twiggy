import { type FormEvent, useState } from 'react';
import { api, token } from './api';
import { emptyFields, ProfileFields, toProfile } from './ProfileFields';

export function Auth({ onDone }: { onDone: () => void }) {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState(emptyFields);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const address = fields.address.trim();
      const body = signup
        ? { email, password, profile: { ...toProfile(fields), ...(address && { address: { line: address } }) } }
        : { email, password };
      const res = await api<{ token: string }>(signup ? '/auth/signup' : '/auth/login', 'POST', body);
      token.set(res.token);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="card">
      <h1>Twiggy Genie</h1>
      <p>Say what you feel like eating. Genie finds it and asks before ordering.</p>
      <form onSubmit={submit}>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password
          <input type="password" required minLength={signup ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {signup && <ProfileFields value={fields} onChange={setFields} />}
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{signup ? 'Create account' : 'Log in'}</button>
      </form>
      <button className="link" onClick={() => { setSignup(!signup); setError(''); }}>
        {signup ? 'I already have an account' : 'Create a new account'}
      </button>
    </main>
  );
}
