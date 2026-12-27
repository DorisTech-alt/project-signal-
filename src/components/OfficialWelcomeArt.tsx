import { BadgeCheck, GraduationCap, HandCoins, Newspaper, Store, UsersRound } from 'lucide-react';
import '../styles/official-welcome.css';

// Token-driven branded fallback for the official welcome post. It renders no
// image element and no alternative text, so it can never show a broken image;
// the icons and colors come from shared design tokens only.
const tiles = [Store, UsersRound, Newspaper, GraduationCap, HandCoins, BadgeCheck] as const;

export default function OfficialWelcomeArt({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'official-welcome-art official-welcome-art-compact' : 'official-welcome-art'} aria-hidden="true">
      {tiles.map((Icon, index) => (
        <span className="official-welcome-tile" key={index}><Icon size={compact ? 16 : 20} strokeWidth={1.8} /></span>
      ))}
    </div>
  );
}