import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './styles/ux-polish.css';

const splashStarted = performance.now();
let dismissed = false;
const dismissSplash = () => {
  if (dismissed) return;
  dismissed = true;
  window.clearTimeout(safetyTimer);
  window.removeEventListener('signal:ready', dismissSplash);
  window.setTimeout(() => {
    const splash = document.getElementById('boot-splash');
    document.getElementById('root')?.removeAttribute('inert');
    splash?.classList.add('boot-exit');
    window.setTimeout(() => splash?.remove(), 240);
  }, Math.max(0, 420 - (performance.now() - splashStarted)));
};
const safetyTimer = window.setTimeout(dismissSplash, 5000);
window.addEventListener('signal:ready', dismissSplash);

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

