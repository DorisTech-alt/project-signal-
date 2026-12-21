import { useState } from 'react';
export default function InteractionSettings() {
  const [enabled, setEnabled] = useState(() => { try { return localStorage.getItem('signal:haptics') !== 'off'; } catch { return true; } });
  return <section className="panel product-workspace-panel"><h3>Interaction preferences</h3><label className="preference-row"><span><b>Touch feedback</b><small>Subtle feedback for controls on supported Android devices.</small></span><input type="checkbox" role="switch" checked={enabled} onChange={event => { setEnabled(event.target.checked); try { localStorage.setItem('signal:haptics', event.target.checked ? 'on' : 'off'); } catch { /* Apply for this session when persistence is unavailable. */ } }} /></label><p>Motion follows your device accessibility settings.</p></section>;
}
