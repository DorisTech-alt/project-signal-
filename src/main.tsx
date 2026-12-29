import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './styles/ux-polish.css';

const SPLASH_FADE_MS = 200;
const SPLASH_FALLBACK_MS = 4000;
let splashDismissed = false;
let splashFallback: number | undefined;

function removeSplash() {
  document.getElementById('boot-splash')?.remove();
  // The boot lock class mirrors the #boot-splash :has() selectors above so the
  // viewport stays frozen even on WebViews without :has() support.
  document.documentElement.classList.remove('signal-boot');
}

function dismissSplash() {
  if (splashDismissed) return;
  splashDismissed = true;
  window.clearTimeout(splashFallback);
  document.getElementById('root')?.removeAttribute('inert');
  const splash = document.getElementById('boot-splash');
  if (!splash) {
    removeSplash();
    return;
  }
  const reducedMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    removeSplash();
    return;
  }
  splash.classList.add('is-dismissing');
  window.setTimeout(removeSplash, SPLASH_FADE_MS);
}

splashFallback = window.setTimeout(dismissSplash, SPLASH_FALLBACK_MS);
window.addEventListener('signal:ready', dismissSplash, { once: true });

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
