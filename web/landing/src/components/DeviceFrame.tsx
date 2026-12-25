import type { ReactNode } from 'react';

export default function DeviceFrame({ name, label, children, size = 'default' }: { name: string; label: string; children: ReactNode; size?: 'hero' | 'default' | 'rail' }) {
  return (
    <figure className={`device device--${size}`} data-mockup={name}>
      <div className="device-frame">
        <span className="device-speaker" aria-hidden="true" />
        <div className="device-screen" aria-hidden="true">{children}</div>
      </div>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  );
}
