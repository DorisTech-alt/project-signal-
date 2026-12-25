import { BadgeCheck } from 'lucide-react';
import '../styles/early-access.css';

export default function EarlySupporterBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`early-supporter-badge${compact ? ' is-compact' : ''}`} data-early-supporter-badge>
      <BadgeCheck size={compact ? 13 : 15} aria-hidden="true" />
      <span>Early Supporter</span>
    </span>
  );
}
