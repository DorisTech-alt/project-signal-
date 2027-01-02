import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { Bell, Check, Clock3, GraduationCap, Repeat2, ShieldCheck, TrendingUp } from 'lucide-react';
import { fetchCryptoInterestStatus, registerCryptoInterest } from '../services/productApi';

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

type Feature = { icon: ReactNode; title: string; body: string };

const features: Record<'wallet' | 'learn' | 'yield', Feature> = {
  wallet: {
    icon: <Repeat2 size={18}/>,
    title: 'Non-custodial Send, Receive and Swap',
    body: 'Planned transfers and swaps where you control your keys. Project Goke will not hold your crypto or ask for your recovery phrase.',
  },
  learn: {
    icon: <GraduationCap size={18}/>,
    title: 'Sponsored Learn-to-Earn lessons',
    body: 'Short sponsored lessons will explain how crypto works, how to spot scams and how to keep your wallet safe.',
  },
  yield: {
    icon: <TrendingUp size={18}/>,
    title: 'Variable third-party Earn yield',
    body: 'Any Earn yield will be variable and provided by third-party protocols. There is no guaranteed APY and Project Goke will not take custody of your assets.',
  },
};

type CryptoTab = 'campaigns' | 'learn' | 'history' | 'wallet';

const cryptoTabs: { id: CryptoTab; label: string }[] = [
  { id: 'campaigns', label: 'Campaigns' },
  { id: 'learn', label: 'Learn & Earn' },
  { id: 'history', label: 'History' },
  { id: 'wallet', label: 'Wallet & Swap' },
];

type InterestStatus = 'loading' | 'ready' | 'registered' | 'error';

const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";
const SAVE_ERROR_MESSAGE = "We couldn't save your request. Check your connection and try again.";
const STATUS_ERROR_MESSAGE = "We couldn't check your request status. Check your connection and try again.";

function FeatureCard({ feature }: { feature: Feature }) {
  return <article className="crypto-coming-feature">
    <span className="crypto-coming-feature-icon">{feature.icon}</span>
    <h3>{feature.title}</h3>
    <p>{feature.body}</p>
  </article>;
}

export default function CryptoComingSoon({ user, onBackToEarn, onAccount }: { user: User | null; onBackToEarn: () => void; onAccount: () => void }) {
  const [status, setStatus] = useState<InterestStatus>(user ? 'loading' : 'ready');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<CryptoTab>('campaigns');
  const requestId = useRef(0);

  const moveTab = (current: CryptoTab, offset: number) => {
    const index = cryptoTabs.findIndex(item => item.id === current);
    const next = cryptoTabs[(index + offset + cryptoTabs.length) % cryptoTabs.length];
    setTab(next.id);
    document.getElementById(`crypto-tab-${next.id}`)?.focus();
  };

  const checkStatus = async () => {
    if (!user) return;
    const id = ++requestId.current;
    setStatus('loading'); setError('');
    try {
      const state = await fetchCryptoInterestStatus();
      if (id !== requestId.current) return;
      setStatus(state.registered ? 'registered' : 'ready');
      if (state.registered) setConfirmed(true);
    } catch {
      if (id !== requestId.current) return;
      setStatus('error');
      setError(typeof navigator !== 'undefined' && navigator.onLine === false ? OFFLINE_MESSAGE : STATUS_ERROR_MESSAGE);
    }
  };
  useEffect(() => { void checkStatus(); return () => { ++requestId.current; }; }, [user?.id]);

  const request = async () => {
    if (!user || saving || status === 'registered') return;
    setSaving(true); setError('');
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const state = await registerCryptoInterest();
      if (state.registered) { setStatus('registered'); setConfirmed(true); }
      else { setStatus('ready'); setError(SAVE_ERROR_MESSAGE); }
    } catch {
      setError(typeof navigator !== 'undefined' && navigator.onLine === false ? OFFLINE_MESSAGE : SAVE_ERROR_MESSAGE);
    } finally { setSaving(false); }
  };

  return <section className="panel product-workspace-panel crypto-coming-soon" aria-labelledby="crypto-coming-title">
    <header className="crypto-coming-header">
      <span className="eyebrow">COMING SOON</span>
      <h2 id="crypto-coming-title">Crypto Earn — Coming soon</h2>
      <p>We are preparing a simple, non-custodial crypto experience with sponsored lessons and variable third-party yield. Nothing here moves or holds funds yet.</p>
    </header>
    <div className="workspace-tabs crypto-tabs" role="tablist" aria-label="Crypto Earn sections">
      {cryptoTabs.map(item => <button key={item.id} id={`crypto-tab-${item.id}`} type="button" role="tab" aria-selected={tab === item.id} aria-controls={`crypto-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)} onKeyDown={event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); moveTab(item.id, 1); }
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); moveTab(item.id, -1); }
      }}>{item.label}</button>)}
    </div>
    {tab === 'campaigns' && <div className="crypto-tab-panel" role="tabpanel" id="crypto-panel-campaigns" aria-labelledby="crypto-tab-campaigns">
      <div className="crypto-tab-intro">
        <h3>Campaigns</h3>
        <p>Sponsored crypto campaigns will appear here when they are ready.</p>
      </div>
      <div className="crypto-empty-state" role="status">
        <span className="crypto-empty-icon"><TrendingUp size={20}/></span>
        <strong>No crypto campaigns yet</strong>
        <p>When campaigns open, you will be able to review requirements and rewards before taking part.</p>
      </div>
      <div className="crypto-coming-features crypto-coming-features-single"><FeatureCard feature={features.yield}/></div>
    </div>}
    {tab === 'learn' && <div className="crypto-tab-panel" role="tabpanel" id="crypto-panel-learn" aria-labelledby="crypto-tab-learn">
      <div className="crypto-tab-intro">
        <h3>Learn & Earn</h3>
        <p>Short sponsored lessons will explain how crypto works, how to spot scams and how to keep your wallet safe.</p>
      </div>
      <div className="crypto-empty-state" role="status">
        <span className="crypto-empty-icon"><GraduationCap size={20}/></span>
        <strong>Lessons are coming soon</strong>
        <p>Sponsored lessons will appear here when Learn & Earn opens.</p>
      </div>
      <div className="crypto-coming-features crypto-coming-features-single"><FeatureCard feature={features.learn}/></div>
    </div>}
    {tab === 'history' && <div className="crypto-tab-panel" role="tabpanel" id="crypto-panel-history" aria-labelledby="crypto-tab-history">
      <div className="crypto-tab-intro">
        <h3>History</h3>
        <p>Your crypto activity and campaign history will appear here.</p>
      </div>
      <div className="crypto-empty-state" role="status">
        <span className="crypto-empty-icon"><Clock3 size={20}/></span>
        <strong>No crypto activity yet</strong>
        <p>Transactions, lessons and campaign activity will show here once Crypto Earn is available.</p>
      </div>
    </div>}
    {tab === 'wallet' && <div className="crypto-tab-panel" role="tabpanel" id="crypto-panel-wallet" aria-labelledby="crypto-tab-wallet">
      <div className="crypto-tab-intro">
        <h3>Wallet & Swap</h3>
        <p>Non-custodial wallet and swaps are coming soon.</p>
      </div>
      <ul className="crypto-preview-assets" aria-label="Preview assets coming soon">
        {previewAssets.map(asset => <li className="crypto-preview-asset" key={asset.symbol}>
          <span className={`crypto-preview-icon crypto-preview-icon-${asset.symbol.toLowerCase()}`}>{asset.icon}</span>
          <strong>{asset.symbol}</strong>
          <small>{asset.name}</small>
          <span>Coming soon</span>
        </li>)}
      </ul>
      <p className="crypto-coming-tokens">Custom tokens are not supported yet. Support for adding custom tokens is coming in a later update.</p>
      <div className="crypto-coming-features crypto-coming-features-single"><FeatureCard feature={features.wallet}/></div>
    </div>}
    <p className="crypto-coming-compliance"><ShieldCheck size={16}/> Crypto value can go down. Yield is variable and provided by third-party protocols. You control your keys.</p>
    {confirmed && status === 'registered' && <p className="crypto-coming-confirmed" role="status">You're on the list. We'll notify you when Crypto Earn is ready.</p>}
    {error && <div className="crypto-coming-error" role="alert"><p>{error}</p><button type="button" className="text-button" disabled={saving} onClick={() => status === 'error' ? void checkStatus() : void request()}>Try again</button></div>}
    <div className="crypto-coming-actions">
      {!user ? <button type="button" className="primary-button" onClick={onAccount}><Bell size={16}/> Sign in to get notified</button>
        : status === 'registered' ? <button type="button" className="primary-button" disabled><Check size={16}/> Request received</button>
        : status === 'loading' ? <button type="button" className="primary-button" disabled aria-busy="true">Checking…</button>
        : <button type="button" className="primary-button" disabled={saving} onClick={() => void request()}><Bell size={16}/> {saving ? 'Saving…' : 'Notify me'}</button>}
      <button type="button" className="outline-button" onClick={onBackToEarn}>Back to Earn</button>
    </div>
  </section>;
}
