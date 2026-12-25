import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ArrowLeft, ChevronRight, ExternalLink } from 'lucide-react';
import packageMetadata from '../../package.json';
import { productAction } from '../services/productApi';
import { enableDeviceNotifications, isAndroidDevice } from '../lib/deviceNotifications';
import BillingScreen from './BillingScreen';
import DeleteAccountAction from './DeleteAccountAction';
import ProfileEditor from './ProfileEditor';
import SettingsToggle from './SettingsToggle';

type InitialTab = 'profile' | 'security' | 'verification' | 'staff';
type View = 'home' | 'profile' | 'password' | 'verification' | 'billing' | 'security' | 'staff' | 'notifications' | 'appearance' | 'privacy' | 'about';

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
  password: 'Change password',
  verification: 'Verification',
  billing: 'Plan & Billing',
  security: 'Security',
  staff: 'Staff tools',
  notifications: 'Notifications',
  appearance: 'Appearance & interaction',
  privacy: 'Privacy & account controls',
  about: 'About & Legal',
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

function SettingsRow({ title, detail, badge, onClick }: { title: string; detail: string; badge?: string; onClick: () => void }) {
  return (
    <button type="button" className="settings-row" onClick={onClick}>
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
  staff,
  screenshots,
  contacts,
  interactions,
  initialTab = 'profile',
  onSensitiveRoute,
  onSignOut,
  onAccountDeleted,
  onDetailChange,
}: {
  email: string;
  userId: string;
  fallbackName?: string;
  profile?: ReactNode;
  changePassword: ReactNode;
  security: ReactNode;
  verification: ReactNode;
  staff: ReactNode;
  screenshots: ReactNode;
  contacts: ReactNode;
  interactions: ReactNode;
  initialTab?: InitialTab;
  onSensitiveRoute: (routeName: string | null) => void | Promise<void>;
  onSignOut: () => Promise<boolean>;
  onAccountDeleted: () => void;
  onDetailChange?: (detail: boolean) => void;
}) {
  const [view, setView] = useState<View>(() =>
    initialTab === 'verification' || initialTab === 'security' || initialTab === 'staff' ? initialTab : 'home');
  const [canStaff, setCanStaff] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const signOutDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setView(initialTab === 'verification' || initialTab === 'security' || initialTab === 'staff' ? initialTab : 'home');
  }, [initialTab]);

  const detailOpen = view !== 'home';

  useEffect(() => {
    onDetailChange?.(detailOpen);
    return () => { if (detailOpen) onDetailChange?.(false); };
  }, [detailOpen, onDetailChange]);

  useLayoutEffect(() => {
    onSensitiveRoute(view === 'verification' || view === 'staff' ? 'kyc'
      : view === 'security' || view === 'password' ? 'password' : null);
  }, [view, onSensitiveRoute]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('signal:guide-context', { detail: view === 'home' ? 'account' : view }));
  }, [view]);

  const webStaffTools = !isAndroidDevice();

  useEffect(() => {
    if (!webStaffTools) { setCanStaff(false); return; }
    let active = true;
    void productAction<{data:{roles:string[]}}>({ action: 'get_account_access' }).then(result => {
      if (active) setCanStaff(Array.isArray(result.data?.roles) && result.data.roles.some(role =>
        ['admin','moderator','support','editor','community_moderator','campaign_reviewer','finance_reviewer'].includes(role)));
    }).catch(() => { if (active) setCanStaff(false); });
    return () => { active = false; };
  }, [webStaffTools]);

  useEffect(() => {
    if (signOutOpen && !signOutDialog.current?.open) signOutDialog.current?.showModal();
    if (!signOutOpen && signOutDialog.current?.open) signOutDialog.current.close();
  }, [signOutOpen]);

  const navigate = (next: View) => {
    setMessage('');
    setView(next);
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
    <div className="settings-readonly-row">
      <span><strong>Version</strong><small>App version</small></span>
      <span className="settings-value">v{packageMetadata.version}</span>
    </div>
    {privacyPolicyUrl ? (
      <a className="settings-readonly-row settings-link-row" href={privacyPolicyUrl} target="_blank" rel="noopener noreferrer">
        <span><strong>Privacy policy</strong><small>Read how your information is handled.</small></span>
        <span className="settings-value">Open <ExternalLink size={13} aria-hidden="true" /></span>
      </a>
    ) : (
      <div className="settings-readonly-row">
        <span><strong>Privacy policy</strong><small>Not available yet.</small></span>
        <span className="settings-value">Not linked yet</span>
      </div>
    )}
    {termsUrl ? (
      <a className="settings-readonly-row settings-link-row" href={termsUrl} target="_blank" rel="noopener noreferrer">
        <span><strong>Terms</strong><small>Read the rules for using Project Signal.</small></span>
        <span className="settings-value">Open <ExternalLink size={13} aria-hidden="true" /></span>
      </a>
    ) : (
      <div className="settings-readonly-row">
        <span><strong>Terms</strong><small>Not available yet.</small></span>
        <span className="settings-value">Not linked yet</span>
      </div>
    )}
  </>;

  if (view !== 'home') {
    return (
      <section className="settings-page settings-detail-page">
        <header className="settings-detail-heading">
          <button type="button" className="settings-back" onClick={() => navigate('home')} aria-label="Back to Settings">
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <h2 id="page-title" tabIndex={-1}>{viewTitles[view]}</h2>
        </header>
        {view === 'profile' && (profile ?? <ProfileEditor userId={userId} fallbackName={fallbackName} />)}
        {view === 'password' && changePassword}
        {view === 'verification' && verification}
        {view === 'billing' && <BillingScreen />}
        {view === 'security' && security}
        {view === 'notifications' && <NotificationCategorySettings />}
        {view === 'appearance' && (
          <>
            <div className="settings-readonly-row">
              <span><strong>Theme</strong><small>Follows your device appearance.</small></span>
              <span className="settings-value">System default</span>
            </div>
            {interactions}
          </>
        )}
        {view === 'privacy' && <><div className="settings-embedded-control">{screenshots}</div>{contacts}</>}
        {view === 'about' && legalRows}
        {view === 'staff' && canStaff && staff}
      </section>
    );
  }

  return (
    <section className="settings-page" aria-label="Settings">
      <section className="settings-group" aria-labelledby="settings-account-title">
        <header className="settings-group-heading">
          <h2 id="settings-account-title">Account / Profile</h2>
          <p>{email ? `Signed in as ${email}` : 'Manage your account details and access.'}</p>
        </header>
        <div className="settings-row-list">
          <SettingsRow title="Edit profile" detail="Photo, username, about and visibility." onClick={() => navigate('profile')} />
          <SettingsRow title="Change password" detail="Choose a new password for your account." onClick={() => navigate('password')} />
          <SettingsRow title="Verification" detail="View your identity and student verification." onClick={() => navigate('verification')} />
          <SettingsRow title="Plan & Billing" detail="Compare Basic, Plus and Premium." badge="Premium" onClick={() => navigate('billing')} />
          <SettingsRow title="Security" detail="Manage two-step verification." onClick={() => navigate('security')} />
          {webStaffTools && canStaff && <SettingsRow title="Staff tools" detail="Open the staff review area." onClick={() => navigate('staff')} />}
        </div>
      </section>

      <section className="settings-group" aria-labelledby="settings-notifications-title">
        <header className="settings-group-heading"><h2 id="settings-notifications-title">Notifications</h2></header>
        <div className="settings-row-list">
          <SettingsRow title="Notifications" detail="Choose which alerts you receive." onClick={() => navigate('notifications')} />
        </div>
      </section>

      <section className="settings-group" aria-labelledby="settings-appearance-title">
        <header className="settings-group-heading"><h2 id="settings-appearance-title">Appearance & interaction</h2></header>
        <div className="settings-row-list">
          <SettingsRow title="Appearance & interaction" detail="Theme and touch feedback." onClick={() => navigate('appearance')} />
        </div>
      </section>

      <section className="settings-group" aria-labelledby="settings-privacy-title">
        <header className="settings-group-heading"><h2 id="settings-privacy-title">Privacy & account controls</h2></header>
        <div className="settings-row-list">
          <SettingsRow title="Privacy & account controls" detail="Screen privacy and contact sharing." onClick={() => navigate('privacy')} />
        </div>
      </section>

      <section className="settings-group" aria-labelledby="settings-about-title">
        <header className="settings-group-heading"><h2 id="settings-about-title">About & Legal</h2></header>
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
        <h2 id="settings-signout-title">Sign out of Project Signal?</h2>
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
