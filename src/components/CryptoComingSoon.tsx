import type { ReactNode } from 'react';
import { Bell, GraduationCap, Repeat2, ShieldCheck, TrendingUp } from 'lucide-react';

type PreviewAsset = { symbol: string; name: string; icon: ReactNode };

const previewAssets: PreviewAsset[] = [
  {
    symbol: 'ETH',
    name: 'Ethereum',
    icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 5.2 12.1 12 16l6.8-3.9L12 2Zm0 15.8-6.8-3.9L12 22l6.8-8.1-6.8 3.9Z" fill="currentColor"/></svg>,
  },
  {
    symbol: 'BNB',
    name: 'BNB Chain',
    icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 2.8 2.8L12 7.6 9.2 4.8 12 2Zm-5.4 5.4L9.4 10.2 6.6 13 3.8 10.2l2.8-2.8Zm10.8 0 2.8 2.8-2.8 2.8-2.8-2.8 2.8-2.8ZM12 9.2l2.8 2.8-2.8 2.8L9.2 12 12 9.2Zm-5.4 5.4 2.8 2.8-2.8 2.8-2.8-2.8 2.8-2.8Zm10.8 0 2.8 2.8-2.8 2.8-2.8-2.8 2.8-2.8ZM12 16.4l2.8 2.8L12 22l-2.8-2.8 2.8-2.8Z" fill="currentColor"/></svg>,
  },
  {
    symbol: 'USDT',
    name: 'Tether',
    icon: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M7 8.2h10M12 8.2v9M8.8 11.2c.9.8 2 1.2 3.2 1.2s2.3-.4 3.2-1.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>,
  },
  {
    symbol: 'SOL',
    name: 'Solana',
    icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h13l-2.5 2.5H4.5L7 5Zm-2.5 5.75h13L15 13.25H2l2.5-2.5ZM7 16.5h13l-2.5 2.5H4.5L7 16.5Z" fill="currentColor"/></svg>,
  },
  {
    symbol: 'BASE',
    name: 'Base',
    icon: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M3.2 12h17.6M8.2 6.3a7.6 7.6 0 0 0 0 11.4M15.8 6.3a7.6 7.6 0 0 1 0 11.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>,
  },
];

const features = [
  {
    icon: <Repeat2 size={18}/>,
    title: 'Non-custodial Send, Receive and Swap',
    body: 'Planned transfers and swaps where you control your keys. Project Signal will not hold your crypto or ask for your recovery phrase.',
  },
  {
    icon: <GraduationCap size={18}/>,
    title: 'Sponsored Learn-to-Earn lessons',
    body: 'Short sponsored lessons will explain how crypto works, how to spot scams and how to keep your wallet safe.',
  },
  {
    icon: <TrendingUp size={18}/>,
    title: 'Variable third-party Earn yield',
    body: 'Any Earn yield will be variable and provided by third-party protocols. There is no guaranteed APY and Project Signal will not take custody of your assets.',
  },
];

export default function CryptoComingSoon({ onNotify, onBackToEarn }: { onNotify: () => void; onBackToEarn: () => void }) {
  return <section className="panel product-workspace-panel crypto-coming-soon" aria-labelledby="crypto-coming-title">
    <header className="crypto-coming-header">
      <span className="eyebrow">COMING SOON</span>
      <h2 id="crypto-coming-title">Crypto Earn — Coming soon</h2>
      <p>We are preparing a simple, non-custodial crypto experience with sponsored lessons and variable third-party yield. Nothing here moves or holds funds yet.</p>
    </header>
    <ul className="crypto-preview-assets" aria-label="Preview assets coming soon">
      {previewAssets.map(asset => <li className="crypto-preview-asset" key={asset.symbol}>
        <span className={`crypto-preview-icon crypto-preview-icon-${asset.symbol.toLowerCase()}`}>{asset.icon}</span>
        <strong>{asset.symbol}</strong>
        <small>{asset.name}</small>
        <span>Coming soon</span>
      </li>)}
    </ul>
    <p className="crypto-coming-tokens">Custom tokens are not supported yet. Support for adding custom tokens is coming in a later update.</p>
    <div className="crypto-coming-features">
      {features.map(feature => <article className="crypto-coming-feature" key={feature.title}>
        <span className="crypto-coming-feature-icon">{feature.icon}</span>
        <h3>{feature.title}</h3>
        <p>{feature.body}</p>
      </article>)}
    </div>
    <p className="crypto-coming-compliance"><ShieldCheck size={16}/> Crypto value can go down. Yield is variable and provided by third-party protocols. You control your keys.</p>
    <div className="crypto-coming-actions">
      <button type="button" className="primary-button" onClick={onNotify}><Bell size={16}/> Notify me</button>
      <button type="button" className="outline-button" onClick={onBackToEarn}>Back to Earn</button>
    </div>
  </section>;
}
