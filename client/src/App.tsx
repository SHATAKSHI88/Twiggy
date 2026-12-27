import { useState } from 'react';
import { api, token } from './api';
import { Auth } from './Auth';
import { ProfilePage } from './ProfilePage';

export function App() {
  const [signedIn, setSignedIn] = useState(() => !!token.get());
  const [tab, setTab] = useState<'chat' | 'profile'>('profile');

  if (!signedIn) return <Auth onDone={() => setSignedIn(true)} />;

  async function signOut() {
    await api('/auth/logout', 'POST').catch(() => {});
    token.clear();
    setSignedIn(false);
  }

  return (
    <>
      <header>
        <strong>Twiggy Genie</strong>
        <nav>
          <button aria-pressed={tab === 'profile'} onClick={() => setTab('profile')}>Profile</button>
          <button onClick={signOut}>Sign out</button>
        </nav>
      </header>
      {tab === 'profile' && <ProfilePage />}
    </>
  );
}
