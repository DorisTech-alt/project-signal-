import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ArrowLeft, ChevronRight, ExternalLink } from 'lucide-react';
import packageMetadata from '../../package.json';
import { productAction } from '../services/productApi';
import { supabase } from '../lib/supabase';
import { enableDeviceNotifications, isAndroidDevice } from '../lib/deviceNotifications';
import DeleteAccountAction from './DeleteAccountAction';
import SettingsToggle from './SettingsToggle';

type InitialTab = 'profile' | 'security' | 'verification' | 'staff';
type View = 'home' | 'profile' | 'password' | 'verification' | 'security' | 'staff';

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
  security: 'Security',
  staff: 'Staff tools',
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

function SettingsRow({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" className="settings-row" onClick={onClick}>
      <span className="settings-row-copy">
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <ChevronRight size={17} aria-hidden="true" />
    </button>
  );
}

function ProfileEditor({ userId, fallbackName }: { userId: string; fallbackName: string }) {
  const [name, setName] = useState(fallbackName);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOffline(true);
      setError("You're offline. Check your connection.");
      setLoading(false);
      return;
    }
    setOffline(false);
    try {
      if (!supabase) throw new Error('Account services are unavailable.');
      const { data, error: readError } = await supabase.from('profiles')
        .select('display_name').eq('id', userId).maybeSingle();
      if (readError) throw new Error('Your profile could not be loaded.');
      setName(data?.display_name ?? fallbackName);
    } catch (cause) {
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      setOffline(isOffline);
      setError(isOffline ? "You're offline. Check your connection." : cause instanceof Error ? cause.message : 'Your profile could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const updateConnection = () => {
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      setOffline(isOffline);
      if (!isOffline) void load();
    };
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    void load();
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, [userId]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const displayName = name.trim();
    if (offline) { setError("You're offline. Check your connection."); return; }
    if (!supabase || busy || loading || !displayName || displayName.length > 80) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data, error: saveError } = await supabase.from('profiles')
        .update({ display_name: displayName }).eq('id', userId).select('id').maybeSingle();
      if (saveError || !data?.id) throw new Error('Your profile could not be saved. Try again.');
      setName(displayName);
      setMessage('Profile updated.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your profile could not be saved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-detail-card">
      <p>Keep your display name up to date.</p>
      {loading ? <p role="status">Loading profile…</p> : (
        <form className="product-workspace-form" onSubmit={event => void save(event)}>
          <label>
            Display name
            <input type="text" autoComplete="name" maxLength={80} required value={name}
              disabled={busy} onChange={event => setName(event.target.value)} />
          </label>
          <button type="submit" className="primary-button" disabled={busy || offline || !name.trim() || name.trim().length > 80}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      )}
      {error && <p className="settings-form-error" role="alert">{error} <button type="button" className="text-button" onClick={() => void load()}>Retry</button></p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}

function NotificationCategorySettings() {
  const available = Capacitor.getPlatform() === 'android'
    && typeof Capacitor.isPluginAvailable === 'function'
    && Capacitor.isPluginAvailable('NotificationSettings');
  const [status, setStatus] = useState<NativeNotificationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const refresh = async () => {
    if (!available) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setStatus(await NativeNotifications.getSettings());
    } catch {
      setError('Notification settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    const resume = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
    };
  }, [available]);

  const openSettings = async (channelId?: string | null) => {
    await NativeNotifications.openSettings({ channelId: channelId ?? null });
  };

  const changeCategory = async (channelId: string, enabled: boolean, label: string) => {
    if (!available || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (enabled) {
        let permission = await PushNotifications.checkPermissions();
        if (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale') {
          permission = await PushNotifications.requestPermissions();
        }
        if (permission.receive !== 'granted') {
          await openSettings(null);
          setMessage('Notifications are blocked. Enable them in Android settings.');
          return;
        }
        let deviceReady = true;
        try {
          await enableDeviceNotifications({ requestPermission: false });
        } catch {
          deviceReady = false;
        }
        await openSettings(channelId);
        setMessage(deviceReady
          ? `Choose whether to allow ${label.toLowerCase()} notifications in Android settings.`
          : 'Device alerts are not available yet. Your in-app inbox is still available.');
        return;
      }
      await openSettings(channelId);
      setMessage(`Choose whether to allow ${label.toLowerCase()} notifications in Android settings.`);
    } catch {
      setError('Android notification settings could not be opened. Try again.');
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  if (!available) {
    return (
      <div className="settings-notification-controls">
        <p className="settings-capability-copy">Category controls are available in the Android app.</p>
        {notificationCategories.map(item => (
          <div className="preference-row" key={item.key}>
            <span><b>{item.label}</b><small>{item.detail}</small></span>
            <SettingsToggle checked={false} disabled label={`${item.label} notifications on Android`} onChange={() => {}} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="settings-notification-controls">
      {loading && <p role="status">Loading notification settings…</p>}
      {error && !status && <div className="settings-capability-error" role="alert">
        <p>{error}</p><button type="button" className="outline-button" onClick={() => void refresh()}>Retry</button>
      </div>}
      {status && notificationCategories.map(item => {
        const enabled = Boolean(status[item.key]);
        return (
          <div className="settings-notification-category" key={item.key}>
            <div className="preference-row">
              <span><b>{item.label}</b><small>{item.detail}</small></span>
              <SettingsToggle checked={enabled} disabled={loading || busy} label={`${item.label} notifications`}
                onChange={next => void changeCategory(item.channelId, next, item.label)} />
            </div>
            {!enabled && (
              <button type="button" className="settings-system-settings" disabled={busy}
                onClick={() => void openSettings(item.channelId).catch(() => setError('Android notification settings could not be opened. Try again.'))}>
                Open system settings
              </button>
            )}
          </div>
        );
      })}
      {status && !status.appEnabled && (
        <div className="settings-system-settings-row">
          <p>Notifications are off for this app.</p>
          <button type="button" className="settings-system-settings" disabled={busy}
            onClick={() => void openSettings(null).catch(() => setError('Android notification settings could not be opened. Try again.'))}>
            Open system settings
          </button>
        </div>
      )}
      {error && <p className="settings-form-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <p className="settings-capability-copy">You can still read updates in the in-app notification centre.</p>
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

  if (view !== 'home') {
    return (
      <section className="settings-page settings-detail-page">
        <button type="button" className="settings-back" onClick={() => navigate('home')}>
          <ArrowLeft size={16} /> Back to Settings
        </button>
        <header className="settings-detail-heading"><h2>{viewTitles[view]}</h2></header>
        {view === 'profile' && (profile ?? <ProfileEditor userId={userId} fallbackName={fallbackName} />)}
        {view === 'password' && changePassword}
        {view === 'verification' && verification}
        {view === 'security' && (
          <>
            {security}
            <section className="settings-capability-note">
              <h3>Trusted devices</h3>
              <p>Device names and sign-out controls aren't available yet.</p>
            </section>
          </>
        )}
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
          <SettingsRow title="Edit profile" detail="Update your display name." onClick={() => navigate('profile')} />
          <SettingsRow title="Change password" detail="Choose a new password for your account." onClick={() => navigate('password')} />
          <SettingsRow title="Verification" detail="View your identity and student verification." onClick={() => navigate('verification')} />
          <SettingsRow title="Security" detail="Manage two-step verification and device access." onClick={() => navigate('security')} />
          {webStaffTools && canStaff && <SettingsRow title="Staff tools" detail="Open the staff review area." onClick={() => navigate('staff')} />}
        </div>
      </section>

      <section className="settings-group" aria-labelledby="settings-notifications-title">
        <header className="settings-group-heading">
          <h2 id="settings-notifications-title">Notifications</h2>
          <p>Choose which updates can reach your Android notification tray.</p>
        </header>
        <NotificationCategorySettings />
      </section>

      <section className="settings-group" aria-labelledby="settings-appearance-title">
        <header className="settings-group-heading"><h2 id="settings-appearance-title">Appearance</h2></header>
        <div className="settings-readonly-row">
          <span><strong>Theme</strong><small>Follows your device appearance. Light and Dark choices are coming later.</small></span>
          <span className="settings-value">System default</span>
        </div>
      </section>

      <section className="settings-group" aria-labelledby="settings-privacy-title">
        <header className="settings-group-heading">
          <h2 id="settings-privacy-title">Privacy</h2>
          <p>Control screen privacy and the information you share.</p>
        </header>
        <div className="settings-embedded-control">{screenshots}</div>
        {contacts}
        {interactions}
      </section>

      <section className="settings-group" aria-labelledby="settings-about-title">
        <header className="settings-group-heading"><h2 id="settings-about-title">About / Storage</h2></header>
        <div className="settings-readonly-row">
          <span><strong>Version</strong><small>Installed app version</small></span>
          <span className="settings-value">v{packageMetadata.version}</span>
        </div>
        <div className="settings-readonly-row">
          <span><strong>Storage</strong><small>App data stays on this device. Space controls are not included yet.</small></span>
          <span className="settings-value">On device</span>
        </div>
        {privacyPolicyUrl ? (
          <a className="settings-readonly-row settings-link-row" href={privacyPolicyUrl} target="_blank" rel="noopener noreferrer">
            <span><strong>Privacy policy</strong><small>Read how your information is handled.</small></span>
            <span className="settings-value">Open <ExternalLink size={13} aria-hidden="true" /></span>
          </a>
        ) : (
          <div className="settings-readonly-row">
            <span><strong>Privacy policy</strong><small>A hosted privacy policy link has not been added yet.</small></span>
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
            <span><strong>Terms</strong><small>A hosted terms link has not been added yet.</small></span>
            <span className="settings-value">Not linked yet</span>
          </div>
        )}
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
