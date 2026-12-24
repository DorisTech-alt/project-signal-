import { useEffect, useRef, useState } from 'react';
import { messagingAction } from '../services/messagingApi';
export default function PrivatePhoto({ id, article = false, social = false, sponsor = false, review = false }: { id: string; article?: boolean; social?: boolean; sponsor?: boolean; review?: boolean }) {
  const [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const timer = useRef<number>(), revision = useRef(0);
  const hide = () => { ++revision.current; window.clearTimeout(timer.current); setUrl(''); setBusy(false); };
  useEffect(() => {
    hide(); setError('');
    const onVisibility = () => { if (document.hidden) hide(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { ++revision.current; window.clearTimeout(timer.current); document.removeEventListener('visibilitychange', onVisibility); };
  }, [id, article, social, sponsor, review]);
  const show = async () => {
    if (busy) return;
    const stamp = ++revision.current;
    setBusy(true); setError('');
    try {
      const result = sponsor
        ? await messagingAction<{ url: string }>({ action: 'read_sponsor_media', id, ...(review ? { review: true } : {}) })
        : await messagingAction<{ url: string }>({ action: article ? 'news_photo' : social ? 'read_social_media' : 'read_media', id });
      if (stamp !== revision.current || document.hidden) return;
      if (typeof result?.url !== 'string' || !result.url) throw new Error('Photo unavailable. Please try again.');
      setUrl(result.url); window.clearTimeout(timer.current);
      timer.current = window.setTimeout(hide, 110000);
    } catch (cause) { if (stamp === revision.current) setError(cause instanceof Error ? cause.message : 'Photo unavailable.'); }
    finally { if (stamp === revision.current) setBusy(false); }
  };
  return <div className="chat-photo">{url ? <><img src={url} alt="Shared photo" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => { hide(); setError('Photo could not be displayed. Please try again.'); }}/><button type="button" className="text-button" onClick={hide}>Hide photo</button></> : <button type="button" className="outline-button" disabled={busy} onClick={() => void show()}>{busy ? 'Loading photo…' : 'View photo'}</button>}{error && <p role="status">{error}</p>}</div>;
}
