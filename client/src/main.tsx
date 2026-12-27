import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Join } from './Join';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.pathname.startsWith('/join/') ? <Join code={location.pathname.slice(6)} /> : <App />}
  </StrictMode>,
);
