import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minus, Plus, X } from 'lucide-react';
import { messagingAction } from '../services/messagingApi';
import '../styles/photo-viewer.css';

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const SWIPE_DISMISS_PX = 110;
const clampScale = (value: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));

export default function PrivatePhoto({ id, article = false, social = false, sponsor = false, review = false }: { id: string; article?: boolean; social?: boolean; sponsor?: boolean; review?: boolean }) {
  const [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false), [scale, setScale] = useState(MIN_SCALE), [dragY, setDragY] = useState(0);
  const timer = useRef<number>(), revision = useRef(0);
  const viewerRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; scale: number } | null>(null);
  const dragStart = useRef<{ y: number; distance: number } | null>(null);
  const scaleRef = useRef(MIN_SCALE);
  scaleRef.current = scale;
  const closeViewer = () => {
    setViewerOpen(false); setScale(MIN_SCALE); setDragY(0);
    pointers.current.clear(); pinch.current = null; dragStart.current = null;
  };
  const hide = () => { ++revision.current; window.clearTimeout(timer.current); setUrl(''); setBusy(false); closeViewer(); };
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
  // The viewer is keyboard dismissible and locks page scrolling while open.
  useEffect(() => {
    if (!viewerOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeViewer(); };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    viewerRef.current?.focus({ preventScroll: true });
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previousOverflow; };
  }, [viewerOpen]);
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      pinch.current = { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), scale: scaleRef.current };
      dragStart.current = null; setDragY(0);
    } else if (pointers.current.size === 1 && scaleRef.current === MIN_SCALE) {
      dragStart.current = { y: event.clientY, distance: 0 };
    }
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = Array.from(pointers.current.values());
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      setScale(clampScale(pinch.current.scale * (distance / pinch.current.distance)));
    } else if (dragStart.current && pointers.current.size === 1) {
      const distance = Math.max(0, event.clientY - dragStart.current.y);
      dragStart.current.distance = distance;
      setDragY(distance);
    }
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      // Swipe-down dismissal is only armed at normal size, beyond the movement threshold.
      const dismiss = dragStart.current !== null && scaleRef.current === MIN_SCALE && dragStart.current.distance > SWIPE_DISMISS_PX;
      dragStart.current = null; setDragY(0);
      if (dismiss) closeViewer();
    }
  };
  return <div className="chat-photo">{url ? <><button type="button" className="chat-photo-expand" aria-label="Open shared photo full screen" onClick={() => { setScale(MIN_SCALE); setDragY(0); setViewerOpen(true); }}><img src={url} alt="Shared photo" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => { hide(); setError('Photo could not be displayed. Please try again.'); }}/></button><button type="button" className="text-button" onClick={hide}>Hide photo</button></> : <button type="button" className="outline-button" disabled={busy} onClick={() => void show()}>{busy ? 'Loading photo…' : 'View photo'}</button>}{error && <p role="status">{error}</p>}
    {url && viewerOpen && createPortal(<div className="photo-viewer" role="dialog" aria-modal="true" aria-label="Shared photo full screen" tabIndex={-1} ref={viewerRef}>
      <div className="photo-viewer-bar">
        <div className="photo-viewer-tools" role="group" aria-label="Zoom controls">
          <button type="button" aria-label="Zoom out" disabled={scale <= MIN_SCALE} onClick={() => setScale(value => clampScale(value / 1.25))}><Minus size={18}/></button>
          <button type="button" aria-label="Zoom in" disabled={scale >= MAX_SCALE} onClick={() => setScale(value => clampScale(value * 1.25))}><Plus size={18}/></button>
          <button type="button" aria-label="Reset zoom" disabled={scale === MIN_SCALE} onClick={() => { setScale(MIN_SCALE); setDragY(0); }}><Maximize2 size={16}/></button>
        </div>
        <button type="button" className="photo-viewer-close" onClick={closeViewer}><X size={16}/> Close</button>
      </div>
      <div className="photo-viewer-stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
        <img className="photo-viewer-image" src={url} alt="Shared photo full screen" decoding="async" referrerPolicy="no-referrer" draggable={false} style={{ transform: `translateY(${dragY}px) scale(${scale})` }} onError={() => { hide(); setError('Photo could not be displayed. Please try again.'); }}/>
      </div>
    </div>, document.body)}
  </div>;
}
