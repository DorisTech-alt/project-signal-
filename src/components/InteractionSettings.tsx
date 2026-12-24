import { useState } from 'react';
import SettingsToggle from './SettingsToggle';

export default function InteractionSettings() {
  const [enabled, setEnabled] = useState(() => { try { return localStorage.getItem('signal:haptics') !== 'off'; } catch { return true; } });
  const update = (next: boolean) => {
    setEnabled(next);
    try { localStorage.setItem('signal:haptics', next ? 'on' : 'off'); } catch { /* Apply for this session when persistence is unavailable. */ }
  };
  return <section className="panel product-workspace-panel">
    <h3>Interaction preferences</h3>
    <div className="preference-row">
      <span><b>Touch feedback</b><small>Subtle feedback for controls on supported Android devices.</small></span>
      <SettingsToggle checked={enabled} label="Touch feedback" onChange={update} />
    </div>
    <p>Motion follows your device accessibility settings.</p>
  </section>;
}
