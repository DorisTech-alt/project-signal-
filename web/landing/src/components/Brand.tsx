export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg className={`brand-mark ${className}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect className="brand-mark-box" x="1" y="1" width="46" height="46" rx="14" />
      <rect className="brand-mark-bar" x="12" y="25" width="5.5" height="11" rx="2.75" />
      <rect className="brand-mark-bar" x="21" y="18" width="5.5" height="18" rx="2.75" />
      <rect className="brand-mark-bar" x="30" y="11" width="5.5" height="25" rx="2.75" />
      <circle className="brand-mark-dot" cx="39" cy="11" r="4.2" />
    </svg>
  );
}

export function BrandLockup({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  return (
    <span className={`brand-lockup brand-lockup--${tone}`}>
      <BrandMark />
      <span className="brand-wordmark">Project <strong>Signal</strong></span>
    </span>
  );
}
