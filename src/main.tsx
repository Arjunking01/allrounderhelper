import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import './index.css';
import App from './App.tsx';
import { registerPwaLaunchConsumer } from './features/document/logic/pwaLaunch';

// Gracefully recover when a new Vercel deployment replaces lazy-loaded JS chunks
// while a user still has an older cached PWA tab open (loop-guarded via sessionStorage).
const CHUNK_RELOAD_KEY = 'ar-chunk-reload-ts';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? '0');
    if (Date.now() - lastReload > 15_000) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

registerPwaLaunchConsumer();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Application mount element #root is missing from index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </StrictMode>
);

requestAnimationFrame(() => {
  const splash = document.getElementById('splash');
  if (!splash) return;
  splash.classList.add('splash-hide');
  window.setTimeout(() => splash.remove(), 260);
});
