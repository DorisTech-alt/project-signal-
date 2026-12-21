import { Capacitor, registerPlugin } from '@capacitor/core';
const NativeFeedback = registerPlugin<{ pulse(options: { kind: string }): Promise<void> }>('SignalFeedback');
let lastPulse = -Infinity;
export function feedback(kind: 'selection' | 'success' | 'error' = 'selection') {
  if (Capacitor.getPlatform() !== 'android') return;
  try { if (localStorage.getItem('signal:haptics') === 'off') return; } catch { /* Feedback must not depend on storage. */ }
  const now = performance.now();
  if (now - lastPulse < 100) return;
  lastPulse = now;
  void NativeFeedback.pulse({ kind }).catch(() => { /* Feedback must never interrupt an action. */ });
}
export function installFeedback() {
  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest('button') : null;
    if (target && !(target as HTMLButtonElement).disabled && target.getAttribute('aria-disabled') !== 'true') feedback();
  };
  document.addEventListener('click', onClick);
  return () => document.removeEventListener('click', onClick);
}
