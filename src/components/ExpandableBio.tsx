import { useId, useLayoutEffect, useRef, useState } from 'react';

export default function ExpandableBio({
  text,
  moreLabel = 'See more',
  lessLabel = 'Show less',
  className = '',
}: {
  text: string;
  moreLabel?: string;
  lessLabel?: string;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const textId = useId();

  useLayoutEffect(() => { setExpanded(false); }, [text]);

  useLayoutEffect(() => {
    const node = textRef.current;
    if (!node || expanded) return;
    const measure = () => setCanExpand(node.scrollHeight > node.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text, expanded]);

  return <div className={`expandable-bio ${className}`.trim()}>
    <p ref={textRef} id={textId} className={`expandable-bio-text${expanded ? ' is-expanded' : ''}`}>{text}</p>
    {canExpand && <button type="button" className="see-more-button expandable-bio-toggle" aria-expanded={expanded} aria-controls={textId} onClick={() => setExpanded(current => !current)}>{expanded ? lessLabel : moreLabel}</button>}
  </div>;
}
