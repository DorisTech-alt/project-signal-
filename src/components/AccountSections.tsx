import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import {
  ArrowLeft, BadgeCheck, Bell, ChevronRight, CreditCard, ExternalLink, Eye,
  FileText, HeartHandshake, Info, KeyRound, LockKeyhole, ScrollText, Search,
  ShieldCheck, Sparkles, UserRound, X,
} from 'lucide-react';
import packageMetadata from '../../package.json';
import { BRAND_AIM, BRAND_MEANING, BRAND_MOTTO, BRAND_NAME } from '../lib/brand';
import { enableDeviceNotifications } from '../lib/deviceNotifications';
import { fetchBillingStatus } from '../services/productApi';
import BillingScreen from './BillingScreen';
import EarlyAccessPanel from './EarlyAccessPanel';
import DeleteAccountAction from './DeleteAccountAction';
import ProfileEditor, { ProfileVisibilityEditor } from './ProfileEditor';
import SettingsToggle from './SettingsToggle';
import type { AccountView } from '../lib/accountRouting';

type View = AccountView;

type NativeNotificationStatus = {
  appEnabled: boolean;
  account: boolean;
  activity: boolean;
  messages: boolean;
  reminders: boolean;
};

type NotificationBridge = {
  getSettings(): Promise<NativeNotificationStatus>;
  openSettings(options: { channelId?: string | null }): Promise<void>;
};

const NativeNotifications = registerPlugin<NotificationBridge>('NotificationSettings');
const notificationCategories = [
  { key: 'account', label: 'Account', detail: 'Security alerts and new sign-ins.', channelId: 'signal_account' },
  { key: 'activity', label: 'Activity', detail: 'Followers, mentions, likes and replies.', channelId: 'signal_activity' },
  { key: 'messages', label: 'Messages', detail: 'Direct message alerts.', channelId: 'signal_messages' },
  { key: 'reminders', label: 'Reminders', detail: 'Scheduled and time-based reminders.', channelId: 'signal_reminders' },
] as const;

const viewTitles: Record<Exclude<View, 'home'>, string> = {
  profile: 'Edit profile',
  visibility: 'Profile visibility',
  password: 'Change password',
  verification: 'Verification',
  billing: 'Plan & Billing',
  earlyAccess: 'Early Access',
  security: 'Security',
  notifications: 'Notifications',
  appearance: 'Appearance & interaction',
  privacy: 'Privacy & controls',
  trust: 'Trust & safety',
  about: 'About Project Goke',
  privacyPolicy: 'Privacy Policy',
};

function externalLink(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

const privacyPolicyUrl = externalLink(import.meta.env.VITE_PRIVACY_POLICY_URL);
const termsUrl = externalLink(import.meta.env.VITE_TERMS_URL);

function SettingsRow({ icon, title, detail, badge, onClick }: { icon: ReactNode; title: string; detail: string; badge?: string; onClick: () => void }) {
  return (
    <button type="button" className="settings-row" onClick={onClick}>
      <span className="settings-row-icon" aria-hidden="true">{icon}</span>
      <span className="settings-row-copy">
        <span className="settings-row-title">
          <strong>{title}</strong>
          {badge && <span className="settings-plan-badge">{badge}</span>}
        </span>
        <small>{detail}</small>
      </span>
      <ChevronRight size={17} aria-hidden="true" />
    </button>
  );
}

// Read-only Settings rows share the interactive row's icon column and copy
// stack so every row in a group starts its text at the same x position.
function SettingsInfoRow({ icon, title, detail, value, href }: { icon: ReactNode; title: string; detail: string; value: ReactNode; href?: string }) {
  const copy = <>
    <span className="settings-row-icon" aria-hidden="true">{icon}</span>
    <span className="settings-row-copy">
      <strong>{title}</strong>
      <small>{detail}</small>
    </span>
  </>;
  if (href) {
    return (
      <a className="settings-readonly-row settings-link-row" href={href} target="_blank" rel="noopener noreferrer">
        {copy}
        <span className="settings-value">Open <ExternalLink size={13} aria-hidden="true" /></span>
      </a>
    );
  }
  return (
    <div className="settings-readonly-row">
      {copy}
      <span className="settings-value">{value}</span>
    </div>
  );
}

function NotificationCategorySettings() {
  const available = Capacitor.getPlatform() === 'android'
    && typeof Capacitor.isPluginAvailable === 'function'
    && Capacitor.isPluginAvailable('NotificationSettings');
  const [status, setStatus] = useState<NativeNotificationStatus | null>(null);
  const [appEnabled, setAppEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const permissionState = async (): Promise<'granted' | 'denied' | 'prompt'> => {
    try {
      const permission = await PushNotifications.checkPermissions();
      const receive = permission?.receive;
      return receive === 'granted' ? 'granted' : receive === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'prompt';
    }
  };

  const refresh = async (quiet = false) => {
    if (!available) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    setError('');
    try {
      const [nativeStatus, permission] = await Promise.all([
        NativeNotifications.getSettings(),
        permissionState(),
      ]);
      if (!nativeStatus || typeof nativeStatus !== 'object') throw new Error('Notification settings unavailable.');
      setStatus(nativeStatus);
      setAppEnabled(Boolean(nativeStatus.appEnabled) && permission !== 'denied');
    } catch {
      setError('Notification settings could not be loaded.');
    } finally { if (!quiet) setLoading(false); }
  };

  useEffect(() => { void refresh(); }, [available]);

  // Re-read OS permission every time the user returns from system settings so the
  // master card and category switches never show stale permission state.
  useEffect(() => {
    if (!available) return;
    const onVisible = () => { if (!document.hidden) void refresh(true); };
    const onFocus = () => void refresh(true);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [available]);

  const openSettings = async (channelId?: string | null) => {
    await NativeNotifications.openSettings({ channelId: channelId ?? null });
  };

  const changeCategory = async (item: typeof notificationCategories[number], enabled: boolean) => {
    if (!available || busy) return;
    setBusy(true); setError(''); setMessage('');
    setStatus(current => current ? { ...current, [item.key]: enabled } : current);
    try {
      if (enabled) {
        let permission = await permissionState();
        if (permission === 'prompt') {
          try {
            const requested = await PushNotifications.requestPermissions();
            permission = requested?.receive === 'granted' ? 'granted' : requested?.receive === 'denied' ? 'denied' : 'prompt';
          } catch { permission = 'denied'; }
        }
        if (permission !== 'granted') {
          setStatus(current => current ? { ...current, [item.key]: false } : current);
          setAppEnabled(false);
          setMessage('Notifications are blocked. Allow them to receive alerts.');
          return;
        }
        setAppEnabled(true);
        try { await enableDeviceNotifications({ requestPermission: false }); } catch { /* Inbox remains available. */ }
      }
      await openSettings(item.channelId);
    } catch {
      setStatus(current => current ? { ...current, [item.key]: !enabled } : current);
      setError('Settings could not be opened. Try again.');
    } finally { setBusy(false); void refresh(true); }
  };

  if (!available) {
    return (
      <div className="settings-notification-controls">
        {notificationCategories.map(item => (
          <div className="preference-row settings-notification-category" key={item.key}>
            <span><b>{item.label}</b><small>{item.detail}</small></span>
            <SettingsToggle checked={false} disabled label={`${item.label} notifications`} onChange={() => {}} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="settings-notification-controls">
      {loading && <p role="status">Loading notification settings…</p>}
      {error && <p className="settings-form-error" role="alert">{error} <button type="button" className="text-button" onClick={() => void refresh()}>Try again</button></p>}
      {!appEnabled && !loading && (
        <div className="settings-permission-card">
          <b>Device notifications are off</b>
          <p>Allow notifications to receive alerts.</p>
          <button type="button" className="outline-button" disabled={busy}
            onClick={() => void openSettings(null).then(() => refresh(true)).catch(() => setError('Settings could not be opened. Try again.'))}>
            Open system settings
          </button>
        </div>
      )}
      {notificationCategories.map(item => {
        const enabled = Boolean(status?.[item.key]);
        return (
          <div className="preference-row settings-notification-category" key={item.key}>
            <span><b>{item.label}</b><small>{item.detail}</small></span>
            <SettingsToggle checked={enabled} disabled={loading || busy || !status} label={`${item.label} notifications`}
              onChange={next => void changeCategory(item, next)} />
          </div>
        );
      })}
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export default function AccountSections({
  email,
  userId,
  fallbackName = '',
  profile,
  changePassword,
  security,
  verification,
  screenshots,
  contacts,
  interactions,
  privacyRequests,
  view,
  onOpenView,
  onDetailBack,
  detailBackLabel,
  onSensitiveRoute,
  onSignOut,
  onAccountDeleted,
  onBackHome,
}: {
  email: string;
  userId: string;
  fallbackName?: string;
  profile?: ReactNode;
  changePassword: ReactNode;
  security: ReactNode;
  verification: ReactNode;
  screenshots: ReactNode;
  contacts: ReactNode;
  interactions: ReactNode;
  privacyRequests?: ReactNode;
  view: View;
  onOpenView: (view: View) => void;
  onDetailBack: () => void;
  detailBackLabel: string;
  onSensitiveRoute: (routeName: string | null) => void | Promise<void>;
  onSignOut: () => Promise<boolean>;
  onAccountDeleted: () => void;
  onBackHome: () => void;
}) {
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [premiumPlan, setPremiumPlan] = useState(false);
  const signOutDialog = useRef<HTMLDialogElement>(null);

  // The plan badge reflects the server entitlement only; it never renders for a
  // free, expired or unknown plan while the status is loading or failing.
  useEffect(() => {
    if (view !== 'home') return;
    let active = true;
    fetchBillingStatus()
      .then((status) => { if (active) setPremiumPlan(status.tier === 'premium' && status.status === 'active'); })
      .catch(() => { if (active) setPremiumPlan(false); });
    return () => { active = false; };
  }, [view]);

  const matchesSearch = (title: string, detail: string) => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return true;
    return `${title} ${detail}`.toLocaleLowerCase().includes(query);
  };

  useLayoutEffect(() => {
    onSensitiveRoute(view === 'verification' ? 'kyc'
      : view === 'security' || view === 'password' ? 'password' : null);
  }, [view, onSensitiveRoute]);

  useLayoutEffect(() => {
    if (view !== 'home') window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('signal:guide-context', { detail: view === 'home' ? 'account' : view }));
  }, [view]);

  useEffect(() => {
    if (signOutOpen && !signOutDialog.current?.open) signOutDialog.current?.showModal();
    if (!signOutOpen && signOutDialog.current?.open) signOutDialog.current.close();
  }, [signOutOpen]);

  const navigate = (next: View) => {
    setMessage('');
    onOpenView(next);
  };

  const confirmSignOut = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const signedOut = await onSignOut();
      if (signedOut) setSignOutOpen(false);
      else setMessage('Sign-out could not be completed. Please retry.');
    } catch {
      setMessage('Sign-out could not be completed. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const legalRows = <>
    <SettingsRow icon={<Sparkles size={17} strokeWidth={1.9} />} title="About Project Goke" detail="Our name, motto and aim." onClick={() => navigate('about')} />
    <SettingsRow icon={<FileText size={17} strokeWidth={1.9} />} title="Privacy Policy" detail="How Project Goke handles your information." onClick={() => navigate('privacyPolicy')} />
    <SettingsInfoRow icon={<Info size={17} strokeWidth={1.9} />} title="Version" detail="App version" value={'v' + packageMetadata.version} />
    <SettingsInfoRow
      icon={<ScrollText size={17} strokeWidth={1.9} />}
      title="Terms"
      detail={termsUrl ? 'Read the rules for using Project Goke.' : 'Not available yet.'}
      value="Not linked yet"
      href={termsUrl || undefined}
    />
  </>;

  if (view !== 'home') {
    return (
      <section className="settings-page settings-detail-page">
        <header className="settings-detail-heading">
          <button type="button" className="settings-back" onClick={onDetailBack} aria-label={detailBackLabel}>
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <h2 id="page-title" tabIndex={-1}>{viewTitles[view]}</h2>
        </header>
        {view === 'profile' && (profile ?? <ProfileEditor userId={userId} fallbackName={fallbackName} />)}
        {view === 'visibility' && <ProfileVisibilityEditor />}
        {view === 'password' && changePassword}
        {view === 'verification' && verification}
        {view === 'billing' && <BillingScreen />}
        {view === 'earlyAccess' && <EarlyAccessPanel />}
        {view === 'security' && security}
        {view === 'notifications' && <NotificationCategorySettings />}
        {view === 'appearance' && (
          <>
            <SettingsInfoRow icon={<Sparkles size={17} strokeWidth={1.9} />} title="Theme" detail="Follows your device appearance." value="System default" />
            {interactions}
          </>
        )}
        {view === 'about' && (
          <div className="settings-detail-card">
            <section>
              <h3>{BRAND_NAME}</h3>
              <p>{BRAND_MOTTO}</p>
            </section>
            <section>
              <h3>Our name</h3>
              <p>{BRAND_MEANING}</p>
            </section>
            <section>
              <h3>Our aim</h3>
              <p>{BRAND_AIM}</p>
            </section>
          </div>
        )}
        {view === 'privacyPolicy' && (
          <>
            <div className="settings-detail-card">
              <section>
                <h3>Project Goke and your privacy</h3>
                <p>{BRAND_MEANING}</p>
                <p>{BRAND_MOTTO}</p>
                <p>This plain-language summary explains how Project Goke handles your information and the choices you have.</p>
              </section>
              <section>
                <h3>Information we use</h3>
                <p>We collect only the information a feature needs. Your profile details, photos, verification documents and private messages are handled separately, and precise location is optional and never shown on your public profile.</p>
              </section>
              <section>
                <h3>Verification and messages</h3>
                <p>Only you and the intended recipient can see your private messages. Verification documents are private and seen only by our review team.</p>
              </section>
              <section>
                <h3>Your choices</h3>
                <p>You can manage screen privacy, contact sharing and privacy requests in Privacy & controls. You can request access, correction or deletion of your data, and we will respond through the review process.</p>
              </section>
            </div>
            {privacyPolicyUrl && (
              <a className="settings-readonly-row settings-link-row" href={privacyPolicyUrl} target="_blank" rel="noopener noreferrer">
                <span className="settings-row-icon" aria-hidden="true"><FileText size={17} strokeWidth={1.9} /></span>
                <span className="settings-row-copy">
                  <strong>Full privacy policy</strong>
                  <small>Read the full policy on the web.</small>
                </span>
                <span className="settings-value">Open <ExternalLink size={13} aria-hidden="true" /></span>
              </a>
            )}
          </>
        )}
        {view === 'trust' && (
          <div className="settings-detail-card">
            <section>
              <h3>Community standards</h3>
              <p>No harassment, impersonation, misleading offers, or requests for passwords or payment codes.</p>
            </section>
            <section>
              <h3>Report concerns</h3>
              <p>Use Report on a listing, group, post, story or campaign so reviewers can identify the original content.</p>
            </section>
            <section>
              <h3>Safety guidance</h3>
              <p>Check service terms and provider details before making arrangements. Keep initial communication in the app, block members who send unwanted messages, and never share passwords, recovery phrases or one-time payment codes.</p>
            </section>
            <section>
              <h3>Reviews and appeals</h3>
              <p>Moderation decisions are recorded with reasons. Eligible campaign decisions can be appealed from your application history.</p>
            </section>
          </div>
        )}
        {view === 'privacy' && <>
          <div className="settings-embedded-control">{screenshots}</div>
          {contacts}
          <section className="panel product-workspace-panel"><h3>Contact sharing</h3><p>Your contact details are only shared after you give explicit, time-limited consent for a specific proposal. Changing your contact details above revokes earlier sharing permissions.</p></section>
          {privacyRequests}
        </>}
      </section>
    );
  }

  const accountRows = [
    { icon: <UserRound size={17} strokeWidth={1.9} />, title: 'Edit profile', detail: 'Photo, name, handle, bio, school and location.', view: 'profile' as View },
    { icon: <KeyRound size={17} strokeWidth={1.9} />, title: 'Change password', detail: 'Choose a new password for your account.', view: 'password' as View },
    { icon: <BadgeCheck size={17} strokeWidth={1.9} />, title: 'Verification', detail: 'View your identity and student verification.', view: 'verification' as View },
    { icon: <LockKeyhole size={17} strokeWidth={1.9} />, title: 'Security', detail: 'Manage two-step verification.', view: 'security' as View },
  ];
  const preferenceRows = [
    { icon: <Bell size={17} strokeWidth={1.9} />, title: 'Notifications', detail: 'Choose which alerts you receive.', view: 'notifications' as View },
    { icon: <Sparkles size={17} strokeWidth={1.9} />, title: 'Appearance & interaction', detail: 'Theme and touch feedback.', view: 'appearance' as View },
  ];
  const audienceRows = [
    { icon: <Eye size={17} strokeWidth={1.9} />, title: 'Profile visibility', detail: 'Choose who sees each profile detail.', view: 'visibility' as View },
  ];
  const informationRows = [
    { icon: <ShieldCheck size={17} strokeWidth={1.9} />, title: 'Privacy & controls', detail: 'Screen privacy, contact details, sharing and privacy requests.', view: 'privacy' as View },
  ];
  const visibleRows = <T extends { title: string; detail: string; view: View }>(rows: T[]) =>
    rows.filter((row) => matchesSearch(row.title, row.detail));
  const visibleAccount = visibleRows(accountRows);
  const visiblePreferences = visibleRows(preferenceRows);
  const visibleAudience = visibleRows(audienceRows);
  const visiblePayments = [
    { icon: <CreditCard size={17} strokeWidth={1.9} />, title: 'Plan & Billing', detail: 'Compare Basic, Plus and Premium.', view: 'billing' as View },
    { icon: <Sparkles size={17} strokeWidth={1.9} />, title: 'Early Access', detail: 'Redeem an invite code and view early-user perks.', view: 'earlyAccess' as View },
  ].filter((row) => matchesSearch(row.title, row.detail));
  const visibleInformation = visibleRows(informationRows);
  const settingsSearchActive = searchQuery.trim().length > 0;
  const noSettingsMatch = settingsSearchActive
    && visibleAccount.length === 0 && visiblePreferences.length === 0 && visibleAudience.length === 0
    && visiblePayments.length === 0 && visibleInformation.length === 0;

  return (
    <section className="settings-page" aria-label="Settings">
      <header className="settings-home-header">
        <button type="button" className="settings-back" onClick={onBackHome} aria-label="Back to Home">
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <h1 id="page-title" tabIndex={-1}>Settings & privacy</h1>
        <button type="button" className="icon-button settings-search-toggle" aria-label={searchOpen ? 'Close settings search' : 'Search settings'}
          aria-expanded={searchOpen} onClick={() => { setSearchOpen(open => !open); if (searchOpen) setSearchQuery(''); }}>
          {searchOpen ? <X size={18} aria-hidden="true" /> : <Search size={18} aria-hidden="true" />}
        </button>
      </header>
      {searchOpen && (
        <div className="settings-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search settings" placeholder="Search settings" value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)} />
        </div>
      )}
      {noSettingsMatch && <p className="settings-empty" role="status">No matching settings.</p>}

      {visibleAccount.length > 0 && (
        <section className="settings-group" aria-labelledby="settings-account-title">
          <header className="settings-group-heading"><h2 id="settings-account-title">Account</h2></header>
          <div className="settings-row-list">
            {visibleAccount.map(row => <SettingsRow key={row.title} icon={row.icon} title={row.title} detail={row.detail} onClick={() => navigate(row.view)} />)}
          </div>
        </section>
      )}

      {visiblePreferences.length > 0 && (
        <section className="settings-group" aria-labelledby="settings-preferences-title">
          <header className="settings-group-heading"><h2 id="settings-preferences-title">Preferences</h2></header>
          <div className="settings-row-list">
            {visiblePreferences.map(row => <SettingsRow key={row.title} icon={row.icon} title={row.title} detail={row.detail} onClick={() => navigate(row.view)} />)}
          </div>
        </section>
      )}

      {visibleAudience.length > 0 && (
        <section className="settings-group" aria-labelledby="settings-audience-title">
          <header className="settings-group-heading"><h2 id="settings-audience-title">Audience & visibility</h2></header>
          <div className="settings-row-list">
            {visibleAudience.map(row => <SettingsRow key={row.title} icon={row.icon} title={row.title} detail={row.detail} onClick={() => navigate(row.view)} />)}
          </div>
        </section>
      )}

      {visiblePayments.length > 0 && (
        <section className="settings-group" aria-labelledby="settings-payments-title">
          <header className="settings-group-heading"><h2 id="settings-payments-title">Payments & rewards</h2></header>
          <div className="settings-row-list">
            {visiblePayments.map(row => (
              <SettingsRow key={row.title} icon={row.icon} title={row.title} detail={row.detail}
                badge={row.view === 'billing' && premiumPlan ? 'Premium' : undefined} onClick={() => navigate(row.view)} />
            ))}
          </div>
        </section>
      )}

      {visibleInformation.length > 0 && (
        <section className="settings-group" aria-labelledby="settings-information-title">
          <header className="settings-group-heading"><h2 id="settings-information-title">Your information</h2></header>
          <div className="settings-row-list">
            {visibleInformation.map(row => <SettingsRow key={row.title} icon={row.icon} title={row.title} detail={row.detail} onClick={() => navigate(row.view)} />)}
          </div>
        </section>
      )}

      <section className="settings-group" aria-labelledby="settings-legal-title">
        <header className="settings-group-heading"><h2 id="settings-legal-title">About & Legal</h2></header>
        {matchesSearch('Community standards', 'Rules for safe, respectful use.') && (
          <div className="settings-row-list">
            <SettingsRow icon={<HeartHandshake size={17} strokeWidth={1.9} />} title="Community standards" detail="Rules for safe, respectful use." onClick={() => navigate('trust')} />
          </div>
        )}
        {legalRows}
      </section>

      <section className="settings-destructive" aria-label="Account actions">
        <h2>Account actions</h2>
        <button type="button" className="settings-destructive-button" onClick={() => { setMessage(''); setSignOutOpen(true); }}>
          Sign out
        </button>
        <DeleteAccountAction email={email} onProtected={onSensitiveRoute} onDeleted={onAccountDeleted} />
      </section>

      <dialog ref={signOutDialog} className="settings-dialog" aria-labelledby="settings-signout-title"
        onCancel={event => { event.preventDefault(); setSignOutOpen(false); }}>
        <h2 id="settings-signout-title">Sign out of Project Goke?</h2>
        <p>Your account will be signed out on this device and other active sessions.</p>
        {message && <p className="settings-dialog-message" role="status">{message}</p>}
        <div className="settings-dialog-actions">
          <button type="button" className="outline-button" disabled={busy} onClick={() => setSignOutOpen(false)}>Cancel</button>
          <button type="button" className="primary-button" disabled={busy} onClick={() => void confirmSignOut()}>
            {busy ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </dialog>

    </section>
  );
}
