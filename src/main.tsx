import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './styles/ux-polish.css';

function dismissSplash() {
  document.getElementById('root')?.removeAttribute('inert');
  document.getElementById('boot-splash')?.remove();
}
window.addEventListener('signal:ready', dismissSplash, { once: true });

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

