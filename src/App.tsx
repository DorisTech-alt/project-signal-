import SessionGuard, { forgetSessionLock } from './components/SessionGuard';
import AccountSections from './components/AccountSections';
import Onboarding, { hasSeenIntroduction, rememberIntroduction } from './components/Onboarding';
import { fetchServices, fetchNews, fetchOfficialWelcomePosts, type ServiceListing, type NewsArticle, type ProductArea, type SocialPost } from './services/productApi';
import OfficialWelcomeArt from './components/OfficialWelcomeArt';
import { isOfficialWelcomePost } from './lib/officialWelcome';
import MessagingPanel from './components/MessagingPanel';
import NotificationInbox from './components/NotificationInbox';
import type { AppNotice } from './services/messagingApi';
import {disableDeviceNotifications,enableDeviceNotifications,isAndroidDevice} from './lib/deviceNotifications';
import { PushNotifications } from '@capacitor/push-notifications';
import {resetMessagingCooldown} from './services/messagingApi';
import { clearAllOfflineCache, clearUserCache } from './lib/offlineCache';
import KycEntryScreen from './components/KycEntryScreen';
import StudentVerificationPanel from './components/StudentVerificationPanel';
import ContactSettings from './components/ContactSettings';
import NeedCreateFlow from './components/NeedCreateFlow';
import ChangePassword from './components/ChangePassword';
import VerificationOverview from './components/VerificationOverview';
import AuthAccess from './components/AuthAccess';
import HelpDialog from './components/HelpDialog';
import InteractionSettings from './components/InteractionSettings';
import ScreenshotSettings from './components/ScreenshotSettings';
import { setProtectedForRoute } from './lib/screenshotProtection';
import { installFeedback } from './lib/feedback';
import AccountSecurity from './components/AccountSecurity';
import ProductAreaScreen from './components/ProductWorkspace';
import SocialFeedScreen from './components/SocialFeedScreen';
import SponsorPortalScreen from './components/SponsorPortalScreen';
import {
  HOME_ACCOUNT_ROUTE, accountBackLabel, accountRouteFromState,
  type AccountOrigin, type AccountRoute, type AccountView, type VerificationIntent,
} from './lib/accountRouting';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase, supabaseProjectUrl } from './lib/supabase';
import { deviceAccess } from './lib/deviceAccess';
import { fetchPublicNeedSummaries, fetchPublicProposals, type PublicNeedSummary, type PublicProposal } from './services/publicFeed';
import { setProposalInterest } from './services/proposalApi';
import { INVITE_SUCCESS_MESSAGE, applyEarlyAccessForCurrentUser } from './services/earlyAccessApi';
import { fetchProfilePhoto } from './services/profileApi';
import { getContactConsentStatus, readPrivateContactDetails, savePrivateContactDetails, setContactConsent, type ContactConsentStatus, type ContactScope, type PrivateContactDetails } from './services/contactApi';
import { submitReport, type ReportReasonCode } from './services/reportApi';
import { fetchOwnedProviderProposals, getConsentedContact, type ConsentedContact, type OwnedProviderProposal } from './services/providerApi';
import type { PrivacyRequestType } from './services/privacyApi';
import PrivacyRequestsPanel from './components/PrivacyRequestsPanel';
import {
  Bell, MessageCircle, Activity, ArrowLeft, ArrowRight, BadgeCheck, Flag,
  BriefcaseBusiness, ChevronDown, CircleHelp, ClipboardCheck,
  Clock3, Compass, FileText, Home, Info, LockKeyhole,
  MapPin, Menu, Plus, Search, ShieldCheck, Settings, UserRound, Users, X, Store, UsersRound, Newspaper, HandCoins, Link2, GraduationCap,
} from 'lucide-react';

type Screen = 'home' | 'create' | 'explore' | 'proposal' | 'contact' | 'provider' | 'trust' | 'privacy' | 'account' | 'services' | 'communities' | 'news' | 'earn' | 'crypto' | 'messages' | 'notifications' | 'social' | 'sponsor';

// Only screens whose state is safe to restore from a URL are deep-linkable.
// Draft/review/confirmation screens intentionally return to Home because their
// in-memory form data is not persisted across reloads.
const restorableScreens = new Set<Screen>([
  'home', 'create', 'explore', 'provider', 'trust', 'privacy', 'account',
  'services', 'communities', 'news', 'earn', 'crypto', 'messages', 'notifications', 'social', 'sponsor',
]);

function readInitialScreen(): Screen {
  const requested = window.location.hash.slice(1) as Screen;
  return restorableScreens.has(requested) ? requested : 'home';
}
const navItems: { key: Screen; label: string; icon: typeof Home }[] = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'social', label: 'Social', icon: Users },
  { key: 'explore', label: 'Explore', icon: Compass },
  { key: 'create', label: 'Describe a need', icon: Plus },
  { key: 'provider', label: 'For providers', icon: BriefcaseBusiness },
  { key: 'services', label: 'Services', icon: Store },
  { key: 'communities', label: 'Communities', icon: UsersRound },
  { key: 'news', label: 'News', icon: Newspaper },
  { key: 'earn', label: 'Earn', icon: HandCoins },
  { key: 'crypto', label: 'Crypto Earn', icon: Link2 },
  { key: 'sponsor', label: 'Sponsor Portal', icon: GraduationCap },
  { key: 'messages', label: 'Messages', icon: MessageCircle },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'trust', label: 'Trust & safety', icon: ShieldCheck },
  { key: 'privacy', label: 'Privacy & controls', icon: LockKeyhole },
  { key: 'account', label: 'Settings', icon: Settings },
];
const navGroups: { label: string; keys: Screen[]; help?: boolean }[] = [
  { label: 'Primary', keys: ['home', 'social', 'services', 'communities'] },
  { label: 'Create & explore', keys: ['explore', 'create', 'provider', 'sponsor'] },
  { label: 'Work & content', keys: ['news', 'messages', 'notifications'] },
  { label: 'Account', keys: ['earn', 'crypto', 'account', 'trust', 'privacy'], help: true },
];

function App() {
  const [screen, setScreen] = useState<Screen>(readInitialScreen);
  const [accountRoute, setAccountRoute] = useState<AccountRoute>(HOME_ACCOUNT_ROUTE);
  const [communityFocusId, setCommunityFocusId] = useState<string | null>(null);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [privacyRequestType, setPrivacyRequestType] = useState<PrivacyRequestType>('access');
  const [introductionOpen, setIntroductionOpen] = useState(() => !hasSeenIntroduction());
  const [replayingIntroduction, setReplayingIntroduction] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [showTips, setShowTips] = useState(false);
  const [interest, setInterest] = useState<'curious' | 'likely' | 'review' | ''>('');
  const [selectedProposal, setSelectedProposal] = useState<PublicProposal | null>(null);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<number>();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuOpenRef = useRef(false);
  const menuHistoryOpenRef = useRef(false);
  const closingDrawerRef = useRef(false);
  const menuNavigatingRef = useRef(false);
  const menuScrollY = useRef(0);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const wasMenuOpen = useRef(false);
  const [exploreSearch, setExploreSearch] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const previousOfflineUserId = useRef<string | null>(null);
  const [socialTarget, setSocialTarget] = useState<{type:'profile'|'post';id:string}|null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  // The top-bar avatar prefers the uploaded profile photo and falls back to
  // initials only when no photo exists or the signed photo fails to load.
  useEffect(() => {
    if (!currentUser) { setProfilePhotoUrl(''); return; }
    let active = true;
    const loadPhoto = () => {
      fetchProfilePhoto()
        .then((url) => { if (active) setProfilePhotoUrl(url ?? ''); })
        .catch(() => { if (active) setProfilePhotoUrl(''); });
    };
    loadPhoto();
    window.addEventListener('signal:profile-photo-updated', loadPhoto);
    return () => { active = false; window.removeEventListener('signal:profile-photo-updated', loadPhoto); };
  }, [currentUser?.id]);
  useEffect(() => {
    const previous = previousOfflineUserId.current;
    const next = currentUser?.id ?? null;
    if (previous && previous !== next) {
      void clearUserCache(previous);
      if (next) void clearUserCache(next);
    }
    previousOfflineUserId.current = next;
  }, [currentUser?.id]);
  const [helpOpen,setHelpOpen]=useState(false);
  const [helpTopic,setHelpTopic]=useState<string|undefined>();
  const updateMobileMenu = (open: boolean) => {
    mobileMenuOpenRef.current = open;
    setMobileMenuOpen(open);
  };
  const openMobileMenu = () => {
    if (mobileMenuOpenRef.current) return;
    menuNavigatingRef.current = false;
    // Keep the drawer on its own history entry so Android/system Back closes it.
    // The current query (for example a shared ?post= target) must survive.
    const state = {
      screen,
      mobileMenu: true,
      ...(screen === 'account' ? { accountRoute } : {}),
      ...(screen === 'communities' && communityFocusId ? { communityFocusId } : {}),
    };
    window.history.pushState(state, '', `${window.location.search}#${screen}`);
    menuHistoryOpenRef.current = true;
    updateMobileMenu(true);
  };
  const closeMobileMenu = () => {
    if (!mobileMenuOpenRef.current) return;
    if (menuHistoryOpenRef.current) {
      menuHistoryOpenRef.current = false;
      closingDrawerRef.current = true;
      window.history.back();
    }
    updateMobileMenu(false);
  };
  const toggleMobileMenu = () => {
    if (mobileMenuOpenRef.current) closeMobileMenu();
    else openMobileMenu();
  };
  useLayoutEffect(() => {
    if (!mobileMenuOpen) {
      if (wasMenuOpen.current) menuButtonRef.current?.focus({ preventScroll: true });
      wasMenuOpen.current = false;
      return;
    }
    wasMenuOpen.current = true;
    menuScrollY.current = window.scrollY;
    const body = document.body;
    const previous = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };
    body.classList.add('mobile-menu-lock');
    body.style.position = 'fixed';
    body.style.top = `-${menuScrollY.current}px`;
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    navigationRef.current?.querySelector<HTMLButtonElement>('.side-nav-item')?.focus({ preventScroll: true });
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') closeMobileMenu(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      body.classList.remove('mobile-menu-lock');
      Object.assign(body.style, previous);
      if (menuNavigatingRef.current) {
        menuNavigatingRef.current = false;
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else {
        window.scrollTo({ top: menuScrollY.current, behavior: 'instant' });
      }
    };
  }, [mobileMenuOpen]);
  useEffect(()=>setHelpTopic(undefined),[screen]);
  useEffect(()=>{const open=(event:Event)=>{setHelpTopic((event as CustomEvent<string>).detail);setHelpOpen(true);};const context=(event:Event)=>setHelpTopic((event as CustomEvent<string>).detail);window.addEventListener('signal:help-topic',open);window.addEventListener('signal:guide-context',context);return()=>{window.removeEventListener('signal:help-topic',open);window.removeEventListener('signal:guide-context',context);};},[]);
  useEffect(installFeedback, []);
  useEffect(()=>{const open=()=>navTo('notifications');window.addEventListener('signal:open-notifications',open);return()=>window.removeEventListener('signal:open-notifications',open);},[]);
  useEffect(()=>{resetMessagingCooldown();if(currentUser&&isAndroidDevice()&&localStorage.getItem('signal:push-enabled')==='on')void enableDeviceNotifications({requestPermission:false}).catch(()=>{});},[currentUser?.id]);
  useEffect(() => {
    if (!authLoading) { window.dispatchEvent(new Event('signal:ready')); return; }
    // Leave a slow or offline session signed out until verification completes.
    const browse = () => setAuthLoading(false);
    if (!navigator.onLine) { browse(); return; }
    const deadline = window.setTimeout(browse, 1500);
    window.addEventListener('offline', browse);
    return () => { window.clearTimeout(deadline); window.removeEventListener('offline', browse); };
  }, [authLoading]);

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return; }
    let active = true, revision = 0;
    const accept = async (session: Session | null, stamp: number) => {
      let verified = false;
      try { verified = Boolean(session && await deviceAccess(session, { action: 'status' })); } catch { /* Fail closed when the device service is unavailable. */ }
      if (active && stamp === revision) {
        setCurrentUser(verified ? session!.user : null);
        setAuthLoading(false);
        if (verified && session) {
          // Matching email grants are applied by the server after sign-in. This is
          // best-effort and must never block or fail account access.
          void applyEarlyAccessForCurrentUser()
            .then((result) => {
              if (!active || stamp !== revision || result.applied <= 0) return;
              window.dispatchEvent(new Event('signal:early-access-updated'));
              window.dispatchEvent(new CustomEvent('signal:toast', { detail: INVITE_SUCCESS_MESSAGE }));
            })
            .catch(() => {});
        }
      }
    };
    void supabase.auth.getSession().then(({ data }) => { if (revision === 0) void accept(data.session, revision); })
      .catch(() => { if (active && revision === 0) { setCurrentUser(null); setAuthLoading(false); } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const stamp = ++revision;
      // Leave the Auth lock before invoking another Supabase API.
      window.setTimeout(() => { if (active && stamp === revision) void accept(session, stamp); }, 0);
      if (_event === 'SIGNED_OUT') {
        forgetSessionLock(); void setProtectedForRoute(null).catch(() => {}); setCurrentUser(null); setSelectedProposal(null);
        setInterest('');
        previousOfflineUserId.current = null;
        void clearAllOfflineCache();
      }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    // Preserve a valid incoming deep link (for example /#account) and any shared
    // query parameters (for example ?post=…#social) on first load.
    window.history.replaceState(
      { screen, ...(screen === 'account' ? { accountRoute } : {}), ...(screen === 'communities' && communityFocusId ? { communityFocusId } : {}) },
      '',
      `${window.location.pathname}${window.location.search}#${screen}`,
    );
    const onBack = (event: PopStateEvent) => {
      // Back/close performed by our own drawer close helper: consume it.
      if (closingDrawerRef.current) {
        closingDrawerRef.current = false;
        updateMobileMenu(false);
        return;
      }
      // System Back while the drawer is open closes the drawer and stays on screen.
      if (menuHistoryOpenRef.current) {
        menuHistoryOpenRef.current = false;
        updateMobileMenu(false);
        return;
      }
      const next = (event.state?.screen as Screen) ?? 'home';
      void setProtectedForRoute(next).catch(() => {});
      setScreen(next);
      setAccountRoute(next === 'account' ? accountRouteFromState(event.state) : HOME_ACCOUNT_ROUTE);
      setCommunityFocusId(next === 'communities' && typeof event.state?.communityFocusId === 'string' ? event.state.communityFocusId : null);
      // Returning to Social restores a shared ?post= target so the deep link
      // keeps pointing at the same post after a Back navigation.
      const sharedPost = new URLSearchParams(window.location.search).get('post');
      setSocialTarget(next === 'social' && sharedPost ? { type: 'post', id: sharedPost } : null);
      const drawerOpen = mobileMenuOpenRef.current;
      if (drawerOpen) menuNavigatingRef.current = true;
      updateMobileMenu(false); setNotice('');
      if (!drawerOpen) window.scrollTo({top:0,behavior:'instant'});
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  // Route changes may carry a Social post target (?post=<id>#social) so shared
  // links and the Home welcome card survive navigation and Back.
  const routeUrl = (next: Screen, postId?: string) => `${window.location.pathname}${next === 'social' && postId ? `?post=${encodeURIComponent(postId)}` : ''}#${next}`;
  const historyStateFor = (next: Screen, nextAccountRoute: AccountRoute, nextCommunityFocusId: string | null) => ({
    screen: next,
    ...(next === 'account' ? { accountRoute: nextAccountRoute } : {}),
    ...(next === 'communities' && nextCommunityFocusId ? { communityFocusId: nextCommunityFocusId } : {}),
  });
  const setRoute = (next: Screen, options?: { postId?: string; accountRoute?: AccountRoute; communityFocusId?: string | null }) => {
    const drawerOpen = mobileMenuOpenRef.current;
    const routeChanged = next !== screen;
    const nextAccountRoute = next === 'account' ? (options?.accountRoute ?? HOME_ACCOUNT_ROUTE) : HOME_ACCOUNT_ROUTE;
    const nextCommunityFocusId = next === 'communities' ? (options?.communityFocusId ?? null) : null;
    const nextHistoryState = historyStateFor(next, nextAccountRoute, nextCommunityFocusId);
    void setProtectedForRoute(next).catch(() => {});
    if (routeChanged) {
      if (drawerOpen && menuHistoryOpenRef.current) {
        // Replace the drawer entry so Back from the new screen returns to the previous screen.
        window.history.replaceState(nextHistoryState, '', routeUrl(next, options?.postId));
        menuHistoryOpenRef.current = false;
      } else {
        window.history.pushState(nextHistoryState, '', routeUrl(next, options?.postId));
      }
    } else if (next === 'account' || next === 'communities') {
      window.history.replaceState(nextHistoryState, '', routeUrl(next, options?.postId));
    }
    setAccountRoute(nextAccountRoute);
    setCommunityFocusId(nextCommunityFocusId);
    setScreen(next);
    setNotice('');
    if (drawerOpen) {
      menuNavigatingRef.current = true;
      if (routeChanged) updateMobileMenu(false);
      else closeMobileMenu();
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };
  const openAccountView = (
    view: AccountView,
    options?: { origin?: AccountOrigin; intent?: VerificationIntent | null; communityFocusId?: string | null },
  ) => {
    const origin = options?.origin ?? 'settings';
    const intent = options?.intent ?? null;
    const nextRoute: AccountRoute = { view, origin, intent };
    const focusId = options?.communityFocusId ?? intent?.communityId ?? null;
    if (screen === 'communities') {
      // Keep the originating Communities entry pointing at the card that opened
      // verification so Back restores the same group in context.
      window.history.replaceState(historyStateFor('communities', HOME_ACCOUNT_ROUTE, focusId), '', routeUrl('communities'));
      setCommunityFocusId(focusId);
    }
    const nextHistoryState = historyStateFor('account', nextRoute, null);
    const drawerOpen = mobileMenuOpenRef.current;
    if (drawerOpen && menuHistoryOpenRef.current) {
      window.history.replaceState(nextHistoryState, '', routeUrl('account'));
      menuHistoryOpenRef.current = false;
    } else {
      window.history.pushState(nextHistoryState, '', routeUrl('account'));
    }
    void setProtectedForRoute('account').catch(() => {});
    setAccountRoute(nextRoute);
    setScreen('account');
    setNotice('');
    if (drawerOpen) {
      menuNavigatingRef.current = true;
      updateMobileMenu(false);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };
  const toast = (message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 4200);
  };
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);
  useEffect(() => {
    const showToast = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === 'string' && detail.trim()) toast(detail.trim());
    };
    window.addEventListener('signal:toast', showToast);
    return () => window.removeEventListener('signal:toast', showToast);
  }, []);

  const title = useMemo(() => ({
    home: 'Home', create: 'Describe a need',
    explore: 'Explore needs', proposal: 'Proposal details', contact: 'Contact-sharing choice', provider: 'My services', trust: 'Trust & safety', privacy: 'Privacy & controls', account: 'Settings', services: 'Local services', communities: 'Communities', news: 'News and updates', earn: 'Paid surveys and testing', crypto: 'Crypto Earn', messages: 'Messages', notifications: 'Notifications', social: 'Social', sponsor: 'Sponsor Portal',
  } satisfies Record<Screen, string>)[screen], [screen]);

  useLayoutEffect(() => {
    // Account sub-flows set their own sensitive route (OTP, password, or KYC).
    if (screen !== 'account') void setProtectedForRoute(screen).catch(() => {});
  }, [screen]);

  useEffect(() => { document.getElementById('page-title')?.focus({ preventScroll: true }); }, [screen]);

  const handleAccountDeleted = async () => {
    try { await disableDeviceNotifications(); } catch { /* Continue with local cleanup. */ }
    try { await PushNotifications.removeAllDeliveredNotifications(); } catch { /* Device tray cleanup is best-effort. */ }
    try { await supabase?.auth.signOut({ scope: 'local' }); } catch { /* The server has already removed this account. */ }
    await clearAllOfflineCache();
    previousOfflineUserId.current = null;
    const projectRef = supabaseProjectUrl ? new URL(supabaseProjectUrl).hostname.split('.')[0] : '';
    if (projectRef) localStorage.removeItem(`sb-${projectRef}-auth-token`);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('signal:') && key !== 'signal:introduction:v1') localStorage.removeItem(key);
      if (key.startsWith('signal-')) localStorage.removeItem(key);
    }
    sessionStorage.clear();
    forgetSessionLock();
    void setProtectedForRoute(null).catch(() => {});
    setCurrentUser(null);
    setSelectedProposal(null);
    setInterest('');
    setSocialTarget(null);
    setAccountRoute(HOME_ACCOUNT_ROUTE);
    setCommunityFocusId(null);
    setPrivacyRequestType('access');
    closeMobileMenu();
    setHelpOpen(false);
    setReplayingIntroduction(false);
    setAuthMode('login');
    setRoute('account');
    toast('Your account was deleted.');
  };

  const handleSignOut = async (): Promise<boolean> => {
    if (!supabase) return false;
    try {
      try { await disableDeviceNotifications(); } catch { /* Continue with session revocation if device cleanup is unavailable. */ }
      const { error } = await supabase.auth.signOut({ scope: 'global' });
      if (error) return false;
      await clearAllOfflineCache();
      previousOfflineUserId.current = null;
      return true;
    } catch {
      return false;
    }
  };


  const navTo = (next: Screen, options?: { postId?: string; communityFocusId?: string | null }) => {
    if (next === 'privacy') setPrivacyRequestType('access');
    setRoute(next, options);
  };
  const openNotificationDestination = (item: AppNotice) => {
    const content = `${item.title} ${item.body}`.toLocaleLowerCase();
    const kind = item.kind.toLocaleLowerCase();
    if (kind === 'chat' || content.includes('private message') || content.includes('conversation')) { navTo('messages'); return; }
    if (content.includes('sponsor portal') || content.includes('sponsored contribution')) { navTo('sponsor'); return; }
    if (content.includes('reporter application') || content.includes('news reporter status')) { navTo('news'); return; }
    if (content.includes('verification') || content.includes('identity check')) { openAccountView('verification', { origin: 'notifications' }); return; }
    if (content.includes('withdrawal') || content.includes('payout') || content.includes('reward')) { navTo('earn'); return; }
    if (content.includes('service listing') || content.includes('service approval')) { navTo('services'); return; }
    if (kind === 'social') { setSocialTarget(item.target_type && item.target_id ? {type:item.target_type,id:item.target_id} : null); navTo('social'); return; }
    if (['like', 'follow'].includes(kind) || /\b(liked|following|followed)\b/.test(content)) { setSocialTarget(item.target_type && item.target_id ? {type:item.target_type,id:item.target_id} : null); navTo('social'); return; }
    if (content.includes('news') || content.includes('story')) { navTo('news'); return; }
    if (content.includes('community') || content.includes('group access')) { navTo('communities'); return; }
    navTo('account');
  };

  const openIntroduction = () => { setHelpOpen(false); setReplayingIntroduction(true); };
  if (!authLoading && introductionOpen && !currentUser) {
    return <Onboarding onComplete={choice => {
      rememberIntroduction(); setIntroductionOpen(false);
      setAuthMode(choice === 'signup' ? 'signup' : 'login');
      setRoute(choice === 'browse' ? 'home' : 'account');
    }}/>;
  }

  // Unauthenticated account screens keep a clean top bar: the notification,
  // account and navigation controls belong to a signed-in session only.
  const signedOutAccount = screen === 'account' && !currentUser;
  const content = (
    <div className={`site-shell ${signedOutAccount?'auth-mode':''}`}>
      <HelpDialog topic={helpTopic ?? (['create','explore','proposal'].includes(screen)?'requests':screen==='contact'?'privacy':screen)} open={helpOpen} onClose={()=>setHelpOpen(false)} onIntroduction={openIntroduction}/>
      {replayingIntroduction && <div className="intro-overlay" role="dialog" aria-modal="true" aria-label="Introduction"><Onboarding replay onClose={() => setReplayingIntroduction(false)} onComplete={() => setReplayingIntroduction(false)}/></div>}
      {!isSupabaseConfigured && <div className="prototype-banner" role="status"><span className="banner-dot"/><strong>SERVICE UNAVAILABLE</strong><span>Online services are unavailable. Please try again later.</span></div>}
      <div className="app-frame">
        <header className="topbar">
          <button type="button" className="brand" onClick={() => navTo('home')} aria-label="Project Goke home">
            <span className="brandmark"><img src="/signal.svg" alt="" /></span>
            <span className="brandtext">Project <b>Goke</b></span>
          </button>
          {!signedOutAccount && (
            <div className="topbar-actions">
              <button type="button" className="icon-button" onClick={()=>navTo('notifications')} aria-label="Open notifications"><Bell size={18}/></button>
              <button type="button" className="profile-button" onClick={() => navTo('account')} aria-label="Open account and sign-in">{profilePhotoUrl ? <img className="profile-avatar-img" src={profilePhotoUrl} alt="" onError={() => setProfilePhotoUrl('')} /> : currentUser?.email ? <span>{currentUser.email.slice(0, 2).toUpperCase()}</span> : <UserRound size={18} aria-hidden="true" />}<ChevronDown className="profile-chevron" size={13} aria-hidden="true" /></button>
              <button ref={menuButtonRef} type="button" className="icon-button menu-button" onClick={toggleMobileMenu} aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileMenuOpen} aria-controls="primary-navigation">{mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}</button>
            </div>
          )}
        </header>

        <div className="layout">
          <aside ref={navigationRef} id="primary-navigation" className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`} aria-label="Primary navigation" role={mobileMenuOpen ? 'dialog' : undefined} aria-modal={mobileMenuOpen || undefined}>
            <nav className="side-nav">
              {navGroups.map((group) => (
                <div className="side-nav-group" key={group.label}>
                  <div className="side-nav-label">{group.label}</div>
                  {group.keys.map((key) => {
                    const item = navItems.find((entry) => entry.key === key);
                    if (!item) return null;
                    const Icon = item.icon;
                    const active = screen === item.key || (screen === 'proposal' && item.key === 'explore') || (screen === 'contact' && item.key === 'explore');
                    return <button type="button" key={item.key} className={`side-nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => navTo(item.key)}><Icon size={18} strokeWidth={1.9} aria-hidden="true" /><span>{item.label}</span></button>;
                  })}
                  {group.help && <button type="button" className="side-nav-item" onClick={() => { closeMobileMenu(); setHelpOpen(true); }}><CircleHelp size={18} strokeWidth={1.9} aria-hidden="true"/><span>Help</span></button>}
                </div>
              ))}
            </nav>
          </aside>
          {mobileMenuOpen && <button type="button" className="mobile-menu-backdrop" aria-label="Close navigation" onClick={closeMobileMenu} />}

          <main className="main-content" key={`${screen}:${currentUser?.id ?? 'guest'}`} aria-labelledby="page-title">
            {!((screen === 'account' && currentUser) || screen === 'home' || screen === 'notifications') && <div className="page-heading">
              <div>
                <div className="breadcrumb"><span>Home</span><span className="crumb-slash">/</span><b>{screen === 'create' ? 'Describe a need' : title}</b></div>
                <h1 id="page-title" tabIndex={-1}>{title}</h1>
              </div>
              {['explore','provider'].includes(screen)&&<button type="button" className="outline-button heading-action" onClick={() => navTo('create')}><Plus size={16} /> Describe a need</button>}
            </div>}

            {screen === 'messages' && <MessagingPanel key={currentUser?.id ?? 'guest'} user={currentUser} onAccount={()=>navTo('account')} onOpenProfile={userId => { setSocialTarget({ type: 'profile', id: userId }); navTo('social'); }} onOpenCommunity={communityId => navTo('communities', { communityFocusId: communityId })}/>}
            {screen === 'notifications' && <NotificationInbox key={currentUser?.id ?? 'guest'} user={currentUser} onAccount={()=>navTo('account')} onOpenNotice={openNotificationDestination}/>}
            {screen === 'social' && <SocialFeedScreen key={currentUser?.id ?? 'guest'} user={currentUser} noticeTarget={socialTarget} onAccount={()=>navTo('account')} onOpenProfile={userId => { setSocialTarget({ type: 'profile', id: userId }); navTo('social'); }} onOpenCommunity={communityId => navTo('communities', { communityFocusId: communityId })}/>}
            {screen === 'sponsor' && <SponsorPortalScreen/>}
            {screen === 'home' && <HomeScreen onHelp={() => setHelpOpen(true)} onArea={navTo} onSponsor={() => navTo('sponsor')} onCreate={() => navTo('create')} onExplore={() => navTo('explore')} onProvider={() => navTo('provider')} onTrust={() => navTo('trust')} onOpenWelcome={postId => navTo('social', postId ? { postId } : undefined)} />}
            {screen === 'create' && <NeedCreateFlow signedIn={Boolean(currentUser)} onBack={() => navTo('home')} onRequireSignIn={() => navTo('account')} onSaveDraft={() => { toast('Draft saved.'); navTo('home'); }} />}
            {screen === 'explore' && <ExploreScreen search={exploreSearch} setSearch={setExploreSearch} onProposal={(proposal) => { setSelectedProposal(proposal ?? null); setInterest(''); navTo('proposal'); }} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in before reporting a concern.'), 0); }} />}
            {screen === 'proposal' && <ProposalScreen interest={interest} setInterest={setInterest} onContinue={() => navTo('contact')} onBack={() => navTo('explore')} proposal={selectedProposal} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in before saving proposal interest.'), 0); }} />}
            {screen === 'contact' && <ContactScreen onBack={() => navTo('proposal')} proposal={selectedProposal} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in to manage proposal contact consent.'), 0); }} />}
            {screen === 'provider' && <ProviderScreen onViewRules={() => navTo('privacy')} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in to access an approved provider account.'), 0); }} />}
            {screen === 'trust' && <TrustScreen onShowTips={() => setShowTips((value) => !value)} showTips={showTips} />}
            {screen === 'privacy' && <PrivacyScreen key={`privacy-${privacyRequestType}`} initialRequestType={privacyRequestType} onBack={() => navTo('home')} backendConfigured={isSupabaseConfigured} hasAccount={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in to submit or review your privacy requests.'), 0); }} />}
            {screen === 'account' && <>{authLoading?<div className="auth-loading" role="status">Opening your account…</div>:currentUser?<AccountSections email={currentUser.email ?? ''} userId={currentUser.id} fallbackName={String(currentUser.user_metadata?.display_name ?? '')} view={accountRoute.view} onOpenView={(view) => openAccountView(view, { origin: accountRoute.origin })} onDetailBack={() => window.history.back()} detailBackLabel={accountBackLabel(accountRoute)} onSensitiveRoute={setProtectedForRoute} onSignOut={handleSignOut} onAccountDeleted={handleAccountDeleted} onBackHome={()=>navTo('home')} changePassword={<ChangePassword/>} security={<AccountSecurity/>} verification={<><VerificationOverview/><StudentVerificationPanel/><KycEntryScreen verificationIntent={accountRoute.intent}/></>} screenshots={<ScreenshotSettings/>} contacts={<ContactSettings/>} interactions={<InteractionSettings/>} privacyRequests={<PrivacyRequestsPanel backendConfigured={isSupabaseConfigured} hasAccount={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in to submit or review your privacy requests.'), 0); }}/>} />:<AuthAccess initialMode={authMode} onSensitiveRoute={setProtectedForRoute} onAuthenticated={()=>setRoute('home')} onHelp={()=>setHelpOpen(true)} onBrowse={()=>navTo('home')}/>}</>}
            {(['services', 'communities', 'news', 'earn', 'crypto'] as const).includes(screen as 'services' | 'communities' | 'news' | 'earn' | 'crypto') && <ProductAreaScreen key={`${screen}:${currentUser?.id ?? 'guest'}`} area={screen as 'services' | 'communities' | 'news' | 'earn' | 'crypto'} user={currentUser} communityFocusId={communityFocusId} onVerification={(intent, options) => openAccountView('verification', { origin: options?.origin ?? 'communities', intent, communityFocusId: options?.communityFocusId ?? intent.communityId ?? null })} onAccount={() => navTo('account')} onArea={navTo} onSensitiveRoute={setProtectedForRoute} />}


          </main>
        </div>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {navItems.filter((item) => ['home', 'social', 'services', 'communities'].includes(item.key)).map((item) => {
            const Icon = item.icon;
            const active = screen === item.key || (screen === 'crypto' && item.key === 'earn');
            return <button type="button" key={item.key} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} onClick={() => navTo(item.key)}><Icon size={19} /><span>{item.label}</span></button>;
          })}
          <button type="button" className={mobileMenuOpen || !['home', 'social', 'services', 'communities'].includes(screen) ? 'active' : ''} onClick={toggleMobileMenu} aria-expanded={mobileMenuOpen} aria-controls="primary-navigation" aria-label="More navigation options"><Menu size={19} /><span>More</span></button>
        </nav>
      </div>
      {notice && <div className="toast" role="status"><Info size={17} /><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15} /></button></div>}
    </div>
  );
  return currentUser ? <SessionGuard key={currentUser.id} userId={currentUser.id}>{content}</SessionGuard> : content;
}

function HomeScreen({ onCreate, onExplore, onProvider, onTrust, onHelp, onArea, onSponsor, onOpenWelcome }: { onCreate: () => void; onExplore: () => void; onProvider: () => void; onTrust: () => void; onHelp: () => void; onArea: (area: ProductArea) => void; onSponsor: () => void; onOpenWelcome: (postId?: string) => void }) {
  const [services, setServices] = useState<ServiceListing[] | null>(null);
  const [news, setNews] = useState<NewsArticle[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // The official welcome post is public-safe and loads for guests and members
  // alike; it never blocks the rest of Home and hides itself when absent.
  const [welcome, setWelcome] = useState<SocialPost | null>(null);
  const [welcomeState, setWelcomeState] = useState<'loading' | 'ready' | 'error'>('loading');
  const welcomeRequestId = useRef(0);
  const loadWelcome = async () => {
    const id = ++welcomeRequestId.current; setWelcomeState('loading');
    try {
      const rows = await fetchOfficialWelcomePosts();
      if (id !== welcomeRequestId.current) return;
      setWelcome(rows.find(isOfficialWelcomePost) ?? null); setWelcomeState('ready');
    } catch { if (id === welcomeRequestId.current) setWelcomeState('error'); }
  };
  const requestId = useRef(0);
  const load = async () => {
    const id = ++requestId.current; setLoading(true); setError('');
    const results = await Promise.allSettled([fetchServices(), fetchNews()]);
    if (id !== requestId.current) return;
    setServices(results[0].status === 'fulfilled' ? results[0].value : null);
    setNews(results[1].status === 'fulfilled' ? results[1].value : null);
    if (results.some(result => result.status === 'rejected')) setError('Some updates could not be loaded. Check your connection and try again.');
    setLoading(false);
  };
  useEffect(() => { void load(); void loadWelcome(); return () => { ++requestId.current; ++welcomeRequestId.current; }; }, []);
  const shortcuts = [
    { area: 'services', label: 'Services', text: 'Find local providers', icon: Store },
    { area: 'communities', label: 'Communities', text: 'Learn and connect', icon: UsersRound },
    { area: 'news', label: 'News', text: 'Read reviewed stories', icon: Newspaper },
    { area: 'earn', label: 'Earn', text: 'Surveys and testing', icon: HandCoins },
  ] as const;
  return <div className="product-area-layout home-dashboard">
    <header className="home-header">
      <div className="home-header-copy">
        <span className="eyebrow">LOCAL SERVICES · COMMUNITIES · OPPORTUNITIES</span>
        <h1 id="page-title" tabIndex={-1}>Home</h1>
        <p>Find local services, communities and opportunities.</p>
      </div>
      <div className="home-header-actions">
        <button type="button" className="primary-button" onClick={onExplore}>Explore <ArrowRight size={16}/></button>
        <button type="button" className="outline-button" onClick={onCreate}><Plus size={16}/> Describe a need</button>
      </div>
    </header>
    {welcomeState === 'loading' ? <div className="official-welcome-skeleton" role="status" aria-label="Loading the official welcome post"><span /><span /><span /></div>
      : welcomeState === 'error' ? <div className="product-status-message error" role="alert">Welcome post could not be loaded.<button type="button" className="outline-button" onClick={() => void loadWelcome()}>Retry</button></div>
      : welcome ? <section className="official-welcome-card home-welcome-card" aria-label="Official welcome">
        <div className="official-welcome-head">
          <span className="official-welcome-avatar" aria-hidden="true"><BadgeCheck size={18} /></span>
          <div><strong>{welcome.author_name || 'Project Goke Official'}</strong><small>{new Date(welcome.created_at).toLocaleDateString()}</small></div>
          <span className="official-welcome-badge">Official</span>
        </div>
        <OfficialWelcomeArt />
        <p className="official-welcome-body">{welcome.body.slice(0, 280)}{welcome.body.length > 280 ? '…' : ''}</p>
        <div className="official-welcome-actions">
          <button type="button" className="primary-button" onClick={() => onOpenWelcome(welcome.id)}>Open in Social <ArrowRight size={15} /></button>
        </div>
      </section> : null}
    <section className="home-shortcuts" aria-label="Explore Project Goke">
      {shortcuts.map(item => { const Icon = item.icon; return <button type="button" className="panel home-shortcut" key={item.area} onClick={() => onArea(item.area)}><span className="home-shortcut-icon"><Icon size={19}/></span><span className="home-shortcut-copy"><strong>{item.label}</strong><span>{item.text}</span></span><ArrowRight className="home-shortcut-arrow" size={15}/></button>; })}
    </section>
    {error && <div className="product-status-message error" role="alert">{error}<button type="button" className="outline-button" onClick={() => void load()} disabled={loading}>Retry</button></div>}
    {loading ? <div className="home-loading" role="status"><span/><span/></div> : <div className="home-feed-grid">
      {services !== null && <section className="panel product-workspace-panel home-feed-panel"><div className="section-title-line"><div><span className="eyebrow">DISCOVER NEAR YOU</span><h2>Recent services</h2></div><button type="button" className="text-button" onClick={() => onArea('services')}>See all <ArrowRight size={15}/></button></div>{services.length ? services.slice(0,3).map(item => <button type="button" className="home-feed-item" key={item.id} onClick={() => onArea('services')}><strong>{item.business_name}</strong><span>{item.category_key} · {item.broad_area}</span></button>) : <div className="empty-state compact-empty home-feed-empty" role="status"><div className="empty-illustration"><Store size={21}/></div><h3>No approved services yet</h3><p>Provider listings will appear after review. Explore services to see what is available.</p><button type="button" className="text-button" onClick={() => onArea('services')}>Explore services <ArrowRight size={14}/></button></div>}</section>}
      {news !== null && <section className="panel product-workspace-panel home-feed-panel"><div className="section-title-line"><div><span className="eyebrow">EDITORIAL UPDATES</span><h2>Latest news</h2></div><button type="button" className="text-button" onClick={() => onArea('news')}>See all <ArrowRight size={15}/></button></div>{news.length ? news.slice(0,3).map(item => <button type="button" className="home-feed-item" key={item.id} onClick={() => onArea('news')}><strong>{item.title}</strong><span>{new Date(item.published_at).toLocaleDateString()}</span></button>) : <div className="empty-state compact-empty home-feed-empty" role="status"><div className="empty-illustration"><Newspaper size={21}/></div><h3>No reviewed stories yet</h3><p>Published community stories will appear here after editorial review.</p><button type="button" className="text-button" onClick={() => onArea('news')}>Explore news <ArrowRight size={14}/></button></div>}</section>}
    </div>}
    <section className="home-utility-links" aria-label="More destinations">
      <span className="eyebrow">MORE ON PROJECT GOKE</span>
      <button type="button" className="home-utility-link" onClick={onProvider}>My services</button>
      <button type="button" className="home-utility-link" onClick={onSponsor}><GraduationCap size={14}/> Sponsor Portal</button>
      <button type="button" className="home-utility-link" onClick={onTrust}><ShieldCheck size={14}/> Trust & safety</button>
      <button type="button" className="home-utility-link" onClick={onHelp}><CircleHelp size={14}/> Help</button>
    </section>
  </div>;
}

function ExploreScreen({ search, setSearch, onProposal, backendConfigured, signedIn, onRequireSignIn }: { search: string; setSearch: (value: string) => void; onProposal: (proposal?: PublicProposal) => void; backendConfigured: boolean; signedIn: boolean; onRequireSignIn: () => void }) {
  const [reload, setReload] = useState(0);
  const [summaries, setSummaries] = useState<PublicNeedSummary[]>([]);
  const [loading, setLoading] = useState(backendConfigured);
  const [loadFailed, setLoadFailed] = useState(false);
  const [proposals, setProposals] = useState<PublicProposal[]>([]);
  const [proposalsLoading, setProposalsLoading] = useState(backendConfigured);
  const [proposalsFailed, setProposalsFailed] = useState(false);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ReportReasonCode>('privacy');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportMessages, setReportMessages] = useState<Record<string, { tone: 'success' | 'error'; text: string }>>({});
  const reportRequestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  const handleReport = async (event: FormEvent<HTMLFormElement>, summary: PublicNeedSummary) => {
    event.preventDefault();
    if (!backendConfigured) return;
    if (!signedIn) {
      setReportMessages((previous) => ({ ...previous, [summary.id]: { tone: 'error', text: 'Sign in before submitting a report.' } }));
      onRequireSignIn();
      return;
    }
    setReportBusy(true);
    const cleanDetails = reportDetails.trim();
    const fingerprint = JSON.stringify({ summaryId: summary.id, reason: reportReason, details: cleanDetails });
    if (!reportRequestRef.current || reportRequestRef.current.fingerprint !== fingerprint) {
      reportRequestRef.current = { fingerprint, key: crypto.randomUUID() };
    }
    try {
      await submitReport({ targetType: 'need', targetId: summary.id, reasonCode: reportReason, details: cleanDetails }, reportRequestRef.current.key);
      reportRequestRef.current = null;
      setReportMessages((previous) => ({ ...previous, [summary.id]: { tone: 'success', text: 'Report received for human review. Your report does not automatically remove or penalise anyone.' } }));
      setReportingId(null);
      setReportDetails('');
      setReportReason('privacy');
    } catch (error) {
      setReportMessages((previous) => ({ ...previous, [summary.id]: { tone: 'error', text: error instanceof Error ? error.message : 'The report could not be sent. Please retry.' } }));
    } finally {
      setReportBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!backendConfigured) {
      setSummaries([]);
      setLoading(false);
      setLoadFailed(false);
      return () => { active = false; };
    }
    setLoading(true);
    setLoadFailed(false);
    void fetchPublicNeedSummaries()
      .then((items) => { if (active) setSummaries(items); })
      .catch(() => { if (active) setLoadFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [backendConfigured, reload]);

  useEffect(() => {
    let active = true;
    if (!backendConfigured) {
      setProposals([]);
      setProposalsLoading(false);
      setProposalsFailed(false);
      return () => { active = false; };
    }
    setProposalsLoading(true);
    setProposalsFailed(false);
    void fetchPublicProposals()
      .then((items) => { if (active) setProposals(items); })
      .catch(() => { if (active) setProposalsFailed(true); })
      .finally(() => { if (active) setProposalsLoading(false); });
    return () => { active = false; };
  }, [backendConfigured, reload]);

  const query = search.trim().toLocaleLowerCase();
  const visibleSummaries = summaries.filter((item) => !query ||
    `${item.summary_text} ${item.category_key} ${item.broad_area_label}`.toLocaleLowerCase().includes(query));

  return <>
    <div className="explore-toolbar"><label className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search approved summaries" aria-label="Search approved summaries" /></label><button type="button" className="filter-button" onClick={() => setSearch('')}><X size={14} /> Clear</button></div>
    {loading ? <div className="empty-state explore-empty" role="status"><div className="empty-illustration"><Activity size={26} /></div><h3>Loading approved summaries</h3><p>This will only take a moment.</p></div>
      : loadFailed ? <div className="empty-state explore-empty" role="alert"><div className="empty-illustration"><Info size={26} /></div><h3>Discovery could not be loaded</h3><p>Check your connection and try again.</p><button type="button" className="outline-button" onClick={() => setReload(value => value + 1)}>Retry discovery</button></div>
      : !backendConfigured ? <div className="empty-state explore-empty"><div className="empty-illustration"><Search size={25} /></div><h3>No live summaries to search</h3><p>{query ? `“${search.trim()}” could not be searched.` : 'Published requests are currently unavailable.'}</p><button type="button" className="outline-button" onClick={() => setSearch('')}>Clear search <X size={14} /></button>{!backendConfigured && <button type="button" className="text-button" onClick={() => onProposal()}>View the example offer <ArrowRight size={14} /></button>}</div>
      : summaries.length === 0 ? <div className="empty-state explore-empty"><div className="empty-illustration"><Compass size={28} /></div><h3>No approved summaries yet</h3></div>
      : visibleSummaries.length === 0 ? <div className="empty-state explore-empty"><div className="empty-illustration"><Search size={25} /></div><h3>No matching approved summaries</h3><p>Try a different term.</p><button type="button" className="outline-button" onClick={() => setSearch('')}>Clear search <X size={14} /></button></div>
      : <div className="public-summary-list" aria-live="polite">{visibleSummaries.map((item) => <article className="public-summary-card" key={item.id}><div className="public-summary-meta"><span className="neutral-badge">{item.category_key}</span><span className="summary-count"><Users size={14} /> {item.people_count} people represented</span></div><h3>{item.summary_text}</h3><p className="public-summary-area"><MapPin size={14} /> {item.broad_area_label}</p><small>Published {new Date(item.published_at).toLocaleDateString()}</small>
        {backendConfigured && <div className="summary-report-area">{reportingId === item.id ? <form className="summary-report-form" onSubmit={(event) => void handleReport(event, item)}>
          <div className="input-group"><label htmlFor={`report-reason-${item.id}`}>Why are you reporting this summary?</label><select id={`report-reason-${item.id}`} value={reportReason} onChange={(event) => { setReportReason(event.target.value as ReportReasonCode); reportRequestRef.current = null; }} disabled={reportBusy} required><option value="privacy">Privacy or identifying information</option><option value="misleading_terms">Misleading information</option><option value="harassment">Harassment or abusive content</option><option value="safety">Safety concern</option><option value="spam">Spam</option><option value="other">Other concern</option></select></div>
          <div className="input-group"><label htmlFor={`report-details-${item.id}`}>Additional context (optional)</label><textarea id={`report-details-${item.id}`} rows={3} maxLength={2000} value={reportDetails} onChange={(event) => { setReportDetails(event.target.value); reportRequestRef.current = null; }} disabled={reportBusy} placeholder="Share only details needed to explain the concern. Do not include unnecessary sensitive data." /></div>
          {!signedIn && <p className="report-helper">Sign-in is required to submit a report. Your report is reviewed by a person; it does not automatically remove content.</p>}
          <div className="report-actions"><button className="outline-button" type="button" onClick={() => { setReportingId(null); reportRequestRef.current = null; }} disabled={reportBusy}>Cancel</button><button className="primary-button" type="submit" disabled={reportBusy}>{reportBusy ? 'Sending securely…' : 'Submit report'} <Flag size={14} /></button></div>
        </form> : <button type="button" className="text-button summary-report-trigger" onClick={() => { if (!signedIn) { onRequireSignIn(); return; } setReportingId(item.id); setReportMessages((previous) => { const next = { ...previous }; delete next[item.id]; return next; }); setReportReason('privacy'); setReportDetails(''); reportRequestRef.current = null; }}><Flag size={14} /> Report a concern</button>}{reportMessages[item.id] && <p className={`report-message ${reportMessages[item.id].tone}`} role={reportMessages[item.id].tone === 'error' ? 'alert' : 'status'}>{reportMessages[item.id].text}</p>}</div>}
      </article>)}</div>}
    {backendConfigured && <section className="content-section"><div className="section-header"><h2>Provider proposals</h2><p>Published offers appear only while their terms stay eligible.</p></div>
      {proposalsLoading ? <div className="empty-state explore-empty" role="status"><h3>Loading published proposals</h3><p>This will only take a moment.</p></div>
        : proposalsFailed ? <div className="empty-state explore-empty" role="alert"><h3>Proposals could not be loaded</h3><p>Check your connection and try again.</p><button type="button" className="outline-button" onClick={() => setReload(value => value + 1)}>Retry proposals</button></div>
        : proposals.filter((proposal) => !query || `${proposal.provider_label} ${proposal.title} ${proposal.inclusions} ${proposal.exclusions}`.toLocaleLowerCase().includes(query)).length === 0
          ? <div className="empty-state compact-empty"><h3>No published proposals right now</h3><p>An offer appears here after its terms are reviewed.</p></div>
          : <div className="public-summary-list">{proposals.filter((proposal) => !query || `${proposal.provider_label} ${proposal.title} ${proposal.inclusions} ${proposal.exclusions}`.toLocaleLowerCase().includes(query)).map((proposal) => <article className="public-summary-card" key={proposal.id}><div className="public-summary-meta"><span className="neutral-badge">PUBLISHED OFFER</span><span className="summary-count">Expires {new Date(proposal.expires_at).toLocaleDateString()}</span></div><h3>{proposal.title}</h3><p className="public-summary-area">{proposal.provider_label}</p><div className="live-proposal-price">{formatNairaFromKobo(proposal.price_amount_kobo, proposal.price_currency)}</div><p className="live-proposal-inclusion">{proposal.inclusions}</p><button type="button" className="outline-button" onClick={() => onProposal(proposal)}>Read full terms <ArrowRight size={14} /></button></article>)}</div>}
    </section>}
    <div className="principle-strip"><div className="principle-icon"><LockKeyhole size={17} /></div><div><b>Minimum group size</b><p>Published summaries represent groups and are checked for privacy.</p></div></div>
  </>;
}

function formatNairaFromKobo(amountKobo: number, currency: 'NGN' = 'NGN') {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amountKobo / 100);
}

function ProposalScreen({ interest, setInterest, onContinue, onBack, proposal, backendConfigured, signedIn, onRequireSignIn }: { interest: 'curious' | 'likely' | 'review' | ''; setInterest: (value: 'curious' | 'likely' | 'review' | '') => void; onContinue: () => void; onBack: () => void; proposal: PublicProposal | null; backendConfigured: boolean; signedIn: boolean; onRequireSignIn: () => void }) {
  const [savingInterest, setSavingInterest] = useState(false);
  const [interestMessage, setInterestMessage] = useState('');
  const [showProposalReport, setShowProposalReport] = useState(false);
  const [proposalReportReason, setProposalReportReason] = useState<ReportReasonCode>('misleading_terms');
  const [proposalReportDetails, setProposalReportDetails] = useState('');
  const [proposalReportBusy, setProposalReportBusy] = useState(false);
  const [proposalReportMessage, setProposalReportMessage] = useState('');
  const proposalReportRequestRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const saveLiveInterest = async () => {
    if (!proposal || !backendConfigured) return;
    if (!signedIn) { onRequireSignIn(); return; }
    if (!interest) { setInterestMessage('Choose an interest level first.'); return; }
    setSavingInterest(true);
    setInterestMessage('');
    try {
      const level = interest === 'review' ? 'terms_review' : interest;
      const result = await setProposalInterest(proposal.id, level);
      if (result.interest_level === 'terms_review') { onContinue(); return; }
      setInterestMessage(`Interest saved as “${result.interest_level.replaceAll('_', ' ')}”. This is not an order or purchase. You can change this interest later.`);
    } catch (error) {
      setInterestMessage(error instanceof Error ? error.message : 'Interest could not be saved. Please retry.');
    } finally { setSavingInterest(false); }
  };

  const submitProposalReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!proposal || !signedIn || !backendConfigured) return;
    const details = proposalReportDetails.trim();
    const fingerprint = JSON.stringify({ proposalId: proposal.id, reason: proposalReportReason, details });
    if (!proposalReportRequestRef.current || proposalReportRequestRef.current.fingerprint !== fingerprint) {
      proposalReportRequestRef.current = { fingerprint, key: crypto.randomUUID() };
    }
    setProposalReportBusy(true);
    setProposalReportMessage('');
    try {
      await submitReport({ targetType: 'proposal', targetId: proposal.id, reasonCode: proposalReportReason, details }, proposalReportRequestRef.current.key);
      proposalReportRequestRef.current = null;
      setProposalReportMessage('Report received for human review. Submitting it does not automatically remove or penalise anyone.');
      setShowProposalReport(false);
      setProposalReportDetails('');
    } catch (error) {
      setProposalReportMessage(error instanceof Error ? error.message : 'The report could not be sent. Please retry.');
    } finally { setProposalReportBusy(false); }
  };

  if (proposal) return <div className="proposal-layout"><section className="panel proposal-main"><div className="proposal-badges"><span className="status-chip pending"><span /> LIVE PUBLISHED TERMS</span><span className="neutral-badge">Version {proposal.terms_version}</span><button type="button" className="text-button live-proposal-report-trigger" onClick={() => { if (!signedIn) { onRequireSignIn(); return; } setShowProposalReport((current) => !current); setProposalReportMessage(''); }}><Flag size={14} /> Report proposal</button></div><div className="provider-heading"><div className="provider-avatar">{proposal.provider_label.slice(0, 2).toUpperCase()}</div><div><h2>{proposal.title}</h2><p>{proposal.provider_label} · published {new Date(proposal.published_at).toLocaleDateString()}</p></div></div><div className="proposal-price-block"><span>Published price</span><b>{formatNairaFromKobo(proposal.price_amount_kobo, proposal.price_currency)} <small>/ stated total</small></b><p>Review the terms before contacting the provider.</p></div><div className="proposal-fields"><ProposalField label="Included" value={proposal.inclusions} /><ProposalField label="Not included" value={proposal.exclusions} /><ProposalField label="Availability" value={proposal.availability} /><ProposalField label="Capacity" value={proposal.capacity} /><ProposalField label="Cancellation / refund" value={proposal.cancellation_refund_terms} /><ProposalField label="Provider checks" value={proposal.check_disclosure} /><ProposalField label="Offer expiry" value={new Date(proposal.expires_at).toLocaleString()} /></div><div className="choice-interest"><h3>How would you describe your interest?</h3><p>This response is not a purchase, order or binding commitment. You can change it later.</p><div className="interest-options"><InterestChoice id="curious" current={interest} set={setInterest} title="Just curious" copy="I want to understand the option." /><InterestChoice id="likely" current={interest} set={setInterest} title="Likely intent" copy="I may proceed if the terms work." /><InterestChoice id="review" current={interest} set={setInterest} title="Ready to review terms" copy="I want to review this specific offer." /></div><button type="button" className="primary-button live-interest-submit" onClick={() => void saveLiveInterest()} disabled={savingInterest || !interest}>{savingInterest ? 'Saving interest…' : 'Save interest'} <ArrowRight size={15} /></button>{interestMessage && <p className="auth-message" role="status">{interestMessage}</p>}</div>
      {showProposalReport && <form className="summary-report-form live-proposal-report-form" onSubmit={(event) => void submitProposalReport(event)}><h3>Report a concern about these terms</h3><div className="input-group"><label htmlFor="proposal-report-reason">Reason</label><select id="proposal-report-reason" value={proposalReportReason} onChange={(event) => { setProposalReportReason(event.target.value as ReportReasonCode); proposalReportRequestRef.current = null; }} disabled={proposalReportBusy}><option value="privacy">Privacy or identifying information</option><option value="misleading_terms">Misleading information</option><option value="harassment">Harassment or abusive content</option><option value="safety">Safety concern</option><option value="spam">Spam</option><option value="other">Other concern</option></select></div><div className="input-group"><label htmlFor="proposal-report-details">Additional context (optional)</label><textarea id="proposal-report-details" rows={3} maxLength={2000} value={proposalReportDetails} onChange={(event) => { setProposalReportDetails(event.target.value); proposalReportRequestRef.current = null; }} disabled={proposalReportBusy} placeholder="Only include details needed to explain the concern." /></div><div className="report-actions"><button className="outline-button" type="button" onClick={() => setShowProposalReport(false)} disabled={proposalReportBusy}>Cancel</button><button className="primary-button" type="submit" disabled={proposalReportBusy}>{proposalReportBusy ? 'Sending securely…' : 'Submit report'} <Flag size={14} /></button></div></form>}{proposalReportMessage && <p className="report-message success" role="status">{proposalReportMessage}</p>}
      <div className="review-actions"><button type="button" className="outline-button" onClick={onBack}><ArrowLeft size={14} /> Back to explore</button></div></section></div>;

  return <section className="panel"><h2>Proposal unavailable</h2><p>Select a published proposal from Explore to review its terms.</p><button type="button" className="outline-button" onClick={onBack}>Back to Explore</button></section>;
}

function ProposalField({ label, value }: { label: string; value: string }) { return <div className="proposal-field"><span>{label}</span><p>{value}</p></div>; }

function InterestChoice({ id, current, set, title, copy }: { id: 'curious' | 'likely' | 'review'; current: string; set: (value: 'curious' | 'likely' | 'review') => void; title: string; copy: string }) { return <button type="button" className={`interest-choice ${current === id ? 'selected' : ''}`} onClick={() => set(id)} aria-pressed={current === id}><span className="interest-radio">{current === id && <i />}</span><span><b>{title}</b><small>{copy}</small></span></button>; }

function ContactScreen({ onBack, proposal, backendConfigured, signedIn, onRequireSignIn }: { onBack: () => void; proposal: PublicProposal | null; backendConfigured: boolean; signedIn: boolean; onRequireSignIn: () => void }) {
  if (proposal && backendConfigured) return <LiveContactConsentScreen proposal={proposal} signedIn={signedIn} onBack={onBack} onRequireSignIn={onRequireSignIn} />;
  return <section className="panel"><h2>No proposal selected</h2><p>Select a published proposal before managing contact sharing.</p><button type="button" className="outline-button" onClick={onBack}>Back to proposal</button></section>;
}

function LiveContactConsentScreen({ proposal, signedIn, onBack, onRequireSignIn }: { proposal: PublicProposal; signedIn: boolean; onBack: () => void; onRequireSignIn: () => void }) {
  const [details, setDetails] = useState<PrivateContactDetails>({ email_for_contact: '', phone_for_contact: '' });
  const [savedDetails, setSavedDetails] = useState<PrivateContactDetails>({ email_for_contact: '', phone_for_contact: '' });
  const [loading, setLoading] = useState(true);
  const [detailsBusy, setDetailsBusy] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentStatus, setConsentStatus] = useState<ContactConsentStatus>({ active: false });
  const [statusFailed, setStatusFailed] = useState(false);
  const [scope, setScope] = useState<ContactScope>('email');
  const [expiryHours, setExpiryHours] = useState(168);
  const [explicitConsent, setExplicitConsent] = useState(false);
  const [message, setMessage] = useState('');
  const detailsDirty = details.email_for_contact !== savedDetails.email_for_contact || details.phone_for_contact !== savedDetails.phone_for_contact;

  const refreshConsentStatus = async (): Promise<boolean> => {
    try {
      const status = await getContactConsentStatus(proposal.id);
      setConsentStatus(status);
      setStatusFailed(false);
      return true;
    } catch (error) {
      setStatusFailed(true);
      setMessage(error instanceof Error ? error.message : 'Consent status could not be checked.');
      return false;
    }
  };

  useEffect(() => {
    let active = true;
    if (!signedIn) {
      setLoading(false);
      setMessage('Sign in to view or manage contact settings.');
      return () => { active = false; };
    }
    setLoading(true);
    setStatusFailed(false);
    void Promise.allSettled([readPrivateContactDetails(), getContactConsentStatus(proposal.id)]).then(([detailsResult, consentResult]) => {
      if (!active) return;
      if (detailsResult.status === 'fulfilled') {
        setDetails(detailsResult.value);
        setSavedDetails(detailsResult.value);
      } else {
        setMessage(detailsResult.reason instanceof Error ? detailsResult.reason.message : 'Private contact settings could not be loaded.');
      }
      if (consentResult.status === 'fulfilled') setConsentStatus(consentResult.value);
      else {
        setStatusFailed(true);
        setMessage(consentResult.reason instanceof Error ? consentResult.reason.message : 'Consent status could not be checked.');
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [proposal.id, signedIn]);

  const handleSaveDetails = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!signedIn) { onRequireSignIn(); return; }
    setDetailsBusy(true);
    setMessage('');
    try {
      await savePrivateContactDetails(details);
      const normalized = { email_for_contact: details.email_for_contact.trim(), phone_for_contact: details.phone_for_contact.trim() };
      setDetails(normalized);
      setSavedDetails(normalized);
      const statusVerified = await refreshConsentStatus();
      setMessage(statusVerified
        ? 'Contact details saved to your private settings. Saving them does not share them with a provider. If the details changed, earlier contact consents were revoked.'
        : 'Contact details were saved, but current consent status could not be verified. New consent is disabled until you retry the status check.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Private contact details could not be saved.');
    } finally { setDetailsBusy(false); }
  };

  const handleGrantConsent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!signedIn) { onRequireSignIn(); return; }
    if (!explicitConsent) { setMessage('Tick the separate consent box after reviewing the recipient, scope, purpose and expiry.'); return; }
    if (detailsDirty) { setMessage('Save your private contact details first.'); return; }
    if (!details.email_for_contact.trim()) { setMessage('Save the email address you explicitly want to share first.'); return; }
    if (scope === 'email_and_phone' && !details.phone_for_contact.trim()) { setMessage('Save a contact phone number before selecting email and phone.'); return; }
    if (statusFailed) { setMessage('The current consent status could not be verified. Retry the status check before granting new consent.'); return; }
    if (consentStatus.active) { setMessage('An active consent already exists for this proposal. Revoke it before changing the scope.'); return; }
    setConsentBusy(true);
    setMessage('');
    try {
      const result = await setContactConsent({ proposalId: proposal.id, grant: true, scope, expiryHours });
      setConsentStatus({ active: result.active, scope: result.active ? scope : undefined, purpose: result.active ? 'discuss_proposal' : undefined, expires_at: result.expires_at });
      setExplicitConsent(false);
      const statusVerified = await refreshConsentStatus();
      setMessage(statusVerified
        ? result.active
          ? `Consent recorded for ${scope === 'email' ? 'email only' : 'email and phone'} until ${result.expires_at ? new Date(result.expires_at).toLocaleString() : 'the recorded expiry'}. You can revoke it below. Every access is rechecked and audited.`
          : 'Sharing is not active. Check the status again.'
        : result.active
          ? 'Your choice was saved, but we could not check whether sharing is active. Check again.'
          : 'We could not confirm an active consent. Retry the status check before proceeding.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Contact consent could not be recorded. Please retry.');
    } finally { setConsentBusy(false); }
  };

  const handleRevoke = async () => {
    if (!signedIn) { onRequireSignIn(); return; }
    setConsentBusy(true);
    setMessage('');
    try {
      const result = await setContactConsent({ proposalId: proposal.id, grant: false, scope: consentStatus.scope ?? 'email', expiryHours: 0 });
      setConsentStatus({ active: false });
      setExplicitConsent(false);
      const statusVerified = await refreshConsentStatus();
      setMessage(statusVerified
        ? result.revoked ? 'Consent revoked. Future provider access is blocked; the audit record is retained.' : 'No active consent remained to revoke.'
        : 'We received your request to stop sharing. Check the status again to confirm.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Consent could not be revoked. Please retry.');
    } finally { setConsentBusy(false); }
  };

  return <div className="contact-layout"><section className="panel consent-panel live-consent-panel"><div className="consent-hero-icon"><LockKeyhole size={24} /></div><span className="eyebrow">PROPOSAL-SPECIFIC CONSENT</span><h2>You decide what to share.</h2><p className="section-intro">Share contact details only with your permission for this offer.</p>
    <div className="consent-details"><div><span>Recipient</span><b>{proposal.provider_label}</b></div><div><span>Purpose</span><b>Discuss this proposal only</b></div><div><span>Current offer</span><b>{proposal.title}</b></div><div><span>Published offer expiry</span><b>{new Date(proposal.expires_at).toLocaleString()}</b></div></div>
    {!signedIn && <div className="launch-blocker-note"><Info size={16}/><p>Sign in to manage contact details or consent. The account login email is never used as the contact email automatically. <button type="button" className="text-button" onClick={onRequireSignIn}>Sign in</button></p></div>}
    {loading ? <p role="status" className="report-helper">Loading private contact settings and consent status…</p> : <>
      <form className="private-contact-form" onSubmit={(event) => void handleSaveDetails(event)}><h3>Private contact settings</h3><p>Updating these details revokes earlier contact-sharing consent.</p><div className="input-group"><label htmlFor="private-contact-email">Email address to share</label><input id="private-contact-email" type="email" autoComplete="off" maxLength={254} required value={details.email_for_contact} onChange={(event) => setDetails((previous) => ({ ...previous, email_for_contact: event.target.value }))} disabled={!signedIn || detailsBusy || consentBusy} placeholder="contact@example.com" /></div><div className="input-group"><label htmlFor="private-contact-phone">Phone / WhatsApp number (optional)</label><input id="private-contact-phone" type="tel" autoComplete="off" maxLength={32} value={details.phone_for_contact} onChange={(event) => setDetails((previous) => ({ ...previous, phone_for_contact: event.target.value }))} disabled={!signedIn || detailsBusy || consentBusy} placeholder="+234…" /><small>Use this for direct calls or WhatsApp. No SMS or WhatsApp verification code will be sent.</small></div><button className="outline-button" type="submit" disabled={!signedIn || detailsBusy || consentBusy || !detailsDirty}>{detailsBusy ? 'Saving privately…' : 'Save private contact details'} <LockKeyhole size={14}/></button></form>
      {consentStatus.active ? <div className="active-consent-card"><div><span className="status-chip pending"><span/> ACTIVE CONSENT</span><h3>Contact sharing is authorised for this proposal.</h3><p>Scope: {consentStatus.scope === 'email_and_phone' ? 'email and phone' : 'email only'} · Purpose: proposal discussion · Expires {consentStatus.expires_at ? new Date(consentStatus.expires_at).toLocaleString() : 'at the recorded expiry'}. The provider must pass fresh eligibility and consent checks on every access.</p></div><button type="button" className="outline-button" onClick={() => void handleRevoke()} disabled={consentBusy}>{consentBusy ? 'Revoking…' : 'Revoke consent'} <X size={14}/></button></div> : <form className="private-contact-form consent-grant-form" onSubmit={(event) => void handleGrantConsent(event)}><h3>Choose what this provider may receive</h3><p>Sharing is limited to this provider and proposal. It does not create an order.</p><div className="input-group"><label htmlFor="consent-scope">Contact details to share</label><select id="consent-scope" value={scope} onChange={(event) => setScope(event.target.value as ContactScope)} disabled={!signedIn || consentBusy}><option value="email">Email only</option><option value="email_and_phone">Email and phone</option></select></div><div className="input-group"><label htmlFor="consent-expiry">Consent expiry</label><select id="consent-expiry" value={expiryHours} onChange={(event) => setExpiryHours(Number(event.target.value))} disabled={!signedIn || consentBusy}><option value={24}>24 hours</option><option value={72}>3 days</option><option value={168}>7 days</option><option value={720}>30 days</option></select></div><label className="consent-checkbox"><input type="checkbox" checked={explicitConsent} onChange={(event) => setExplicitConsent(event.target.checked)} disabled={!signedIn || consentBusy}/><span><b>I explicitly authorise {proposal.provider_label} to receive {scope === 'email' ? 'the contact email shown above' : 'the contact email and phone shown above'} for this proposal discussion, until the selected expiry.</b><small>This is a separate, proposal-specific choice. You may revoke it at any time. No in-app payment or purchase is created.</small></span></label><button className="primary-button" type="submit" disabled={!signedIn || consentBusy || detailsDirty || statusFailed || consentStatus.active || !savedDetails.email_for_contact.trim() || (scope === 'email_and_phone' && !savedDetails.phone_for_contact.trim()) || !explicitConsent}>{consentBusy ? 'Updating consent…' : 'Grant time-limited consent'} <ArrowRight size={15}/></button></form>}
      {statusFailed && <button type="button" className="outline-button" onClick={() => void refreshConsentStatus()} disabled={consentBusy}>Retry consent status <Activity size={14}/></button>}
    </>}
    {message && <p className="auth-message" role={message.toLowerCase().includes('could not') || message.toLowerCase().includes('revoke it') ? 'alert' : 'status'}>{message}</p>}
    <div className="review-actions"><button type="button" className="outline-button" onClick={onBack}><ArrowLeft size={14}/> Back to proposal</button></div>
  </section></div>;
}

function ProviderScreen({ onViewRules, backendConfigured, signedIn, onRequireSignIn }: { onViewRules: () => void; backendConfigured: boolean; signedIn: boolean; onRequireSignIn: () => void }) {
  const [proposals, setProposals] = useState<OwnedProviderProposal[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadMessage, setLoadMessage] = useState('');
  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);
  const [revealedContact, setRevealedContact] = useState<{ proposalId: string; value: ConsentedContact } | null>(null);
  const [contactMessage, setContactMessage] = useState('');

  useEffect(() => {
    let active = true;
    if (!backendConfigured || !signedIn) {
      setProposals([]);
      setLoading(false);
      setLoadMessage('');
      return () => { active = false; };
    }
    setLoading(true);
    setLoadMessage('');
    void fetchOwnedProviderProposals().then((items) => {
      if (active) setProposals(items);
    }).catch((error) => {
      if (active) setLoadMessage(error instanceof Error ? error.message : 'Provider proposals could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [backendConfigured, signedIn]);

  // Sensitive contact details are not persisted/cached by this UI and are cleared after one minute.
  useEffect(() => {
    if (!revealedContact) return;
    const timer = window.setTimeout(() => {
      setRevealedContact(null);
      setContactMessage('The contact view was cleared after one minute. You may request a fresh, audited access if consent is still active.');
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [revealedContact]);

  const handleRevealContact = async (proposal: OwnedProviderProposal) => {
    if (!signedIn) { onRequireSignIn(); return; }
    setBusyProposalId(proposal.proposal_id);
    setRevealedContact(null);
    setContactMessage('Checking proposal ownership, current publication/privacy status and requester consent…');
    try {
      const contact = await getConsentedContact(proposal.proposal_id);
      setRevealedContact({ proposalId: proposal.proposal_id, value: contact });
      setContactMessage('Contact access was authorised and recorded for your protection. Use these details only for this proposal discussion.');
    } catch (error) {
      setContactMessage(error instanceof Error ? error.message : 'No valid consent was available. No contact details were returned.');
    } finally { setBusyProposalId(null); }
  };

  return <><div className="provider-stat-row"><div className="provider-stat"><span>Eligible proposals</span><b>{backendConfigured && signedIn && !loading ? proposals.length : '—'}</b><small>{!backendConfigured ? 'Service unavailable' : !signedIn ? 'Sign in required' : loading ? 'Loading' : 'Available offers'}</small></div><div className="provider-stat"><span>Contact access</span><b>{revealedContact ? '1' : '0'}</b><small>{revealedContact ? 'Temporarily visible' : 'No details displayed'}</small></div></div>
    {!backendConfigured ? <div className="empty-state provider-empty"><div className="empty-illustration"><Users size={26} /></div><h3>Provider access is not connected</h3><p>Provider services are currently unavailable. Please try again later.</p><button type="button" className="outline-button" onClick={onViewRules}>Review privacy settings <ArrowRight size={14} /></button></div>
      : !signedIn ? <div className="empty-state provider-empty"><div className="empty-illustration"><LockKeyhole size={26} /></div><h3>Sign in to continue</h3><p>View your eligible offers and authorised contact requests.</p><button type="button" className="primary-button" onClick={onRequireSignIn}>Sign in <ArrowRight size={14} /></button></div>
      : loading ? <div className="empty-state provider-empty"><h3>Loading your published proposals…</h3><p>Checking which offers are still available.</p></div>
      : loadMessage ? <div className="empty-state provider-empty"><h3>Could not load provider proposals</h3><p>{loadMessage}</p><button type="button" className="outline-button" onClick={() => { setLoadMessage(''); setLoading(true); void fetchOwnedProviderProposals().then(setProposals).catch((error) => setLoadMessage(error instanceof Error ? error.message : 'Provider proposals could not be loaded.')).finally(() => setLoading(false)); }}>Retry <Activity size={14}/></button></div>
      : proposals.length === 0 ? <div className="empty-state provider-empty"><div className="empty-illustration"><Users size={26} /></div><h3>No currently eligible proposals found</h3><p>No eligible published offers are available for this account.</p><button type="button" className="outline-button" onClick={onViewRules}>Review privacy and proposal rules <ArrowRight size={14} /></button></div>
      : <section className="content-section provider-owned-proposals"><div className="section-title-line"><div><div className="eyebrow">YOUR PUBLISHED PROPOSALS</div><h2>Consented contact access</h2><p className="section-intro">Request contact details for an eligible proposal.</p></div></div><div className="provider-proposal-list">{proposals.map((proposal) => <article className="provider-owned-proposal" key={proposal.proposal_id}><div><span className="neutral-badge">PUBLISHED PROPOSAL</span><h3>{proposal.title}</h3><p>{proposal.provider_label} · expires {new Date(proposal.expires_at).toLocaleString()}</p></div><button type="button" className="outline-button" onClick={() => void handleRevealContact(proposal)} disabled={busyProposalId !== null}>{busyProposalId === proposal.proposal_id ? 'Checking consent…' : 'Request audited contact access'} <LockKeyhole size={14}/></button>{revealedContact?.proposalId === proposal.proposal_id && <div className="revealed-contact-card"><div className="eyebrow">CONSENTED CONTACT · TEMPORARY VIEW</div><div><span>Email</span><b>{revealedContact.value.email}</b></div>{revealedContact.value.scope === 'email_and_phone' && revealedContact.value.phone && <div><span>Phone</span><b>{revealedContact.value.phone}</b></div>}<div><span>Authorisation expires</span><b>{new Date(revealedContact.value.consent_expires_at).toLocaleString()}</b></div><button type="button" className="text-button" onClick={() => { setRevealedContact(null); setContactMessage('Contact details cleared from this screen. The access audit entry remains.'); }}>Hide contact details <X size={14}/></button></div>}</article>)}</div></section>}
    {contactMessage && <p className="auth-message provider-contact-message" role="status">{contactMessage}</p>}
    <section className="content-section"><div className="section-title-line"><div><div className="eyebrow">PROPOSAL QUALITY</div><h2>What every offer must explain</h2></div></div><div className="disclosure-grid"><Disclosure title="Full price and scope" detail="Include exactly what is included and excluded, plus any extra costs." icon={<FileText size={17} />} /><Disclosure title="Capacity and availability" detail="State when and how much the provider can actually deliver." icon={<Clock3 size={17} />} /><Disclosure title="Cancellation and refunds" detail="Explain material terms before users decide to share contact details." icon={<ClipboardCheck size={17} />} /><Disclosure title="Check disclosure" detail="If checks exist, name their scope, date and limits—never promise universal safety." icon={<BadgeCheck size={17} />} /></div></section>
    <div className="principle-strip"><div className="principle-icon"><LockKeyhole size={17}/></div><div><b>Contact access is purpose-limited.</b><p>Use shared details only to discuss the named proposal.</p></div></div></>;
}

function Disclosure({ title, detail, icon }: { title: string; detail: string; icon: ReactNode }) { return <article className="disclosure-card"><span>{icon}</span><div><b>{title}</b><p>{detail}</p></div></article>; }

function TrustScreen({ onShowTips, showTips }: { onShowTips: () => void; showTips: boolean }) {
  return <><section className="compact-section-head"><div className="compact-section-head-copy"><span className="eyebrow">TRUST & SAFETY</span><h2>Report concerns</h2><p>Use Report on a listing, group, post, story or campaign.</p></div><span className="compact-section-head-icon"><ShieldCheck size={20}/></span></section><section className="panel moderation-panel"><h3>Community standards</h3><p>No harassment, impersonation, misleading offers, or requests for passwords or payment codes.</p><button type="button" className="text-button" onClick={onShowTips}>{showTips ? 'Hide safety guidance' : 'View safety guidance'} <ChevronDown size={14}/></button>{showTips && <div className="reviewer-checklist"><p>Check service terms and provider details before making arrangements.</p><p>Keep initial communication in the app. Block members who send unwanted messages.</p><p>Never share passwords, recovery phrases or one-time payment codes.</p><p>Report content from its original listing so reviewers can identify it.</p></div>}</section><div className="principle-strip"><ShieldCheck size={20}/><div><b>Reviews and appeals</b><p>Moderation decisions are recorded with reasons. Eligible campaign decisions can be appealed from your application history.</p></div></div></>;
}

function PrivacyScreen({ onBack, backendConfigured, hasAccount, onRequireSignIn, initialRequestType = 'access' }: { onBack: () => void; backendConfigured: boolean; hasAccount: boolean; onRequireSignIn: () => void; initialRequestType?: PrivacyRequestType }) {
  return <>
    <PrivacyRequestsPanel backendConfigured={backendConfigured} hasAccount={hasAccount} onRequireSignIn={onRequireSignIn} initialRequestType={initialRequestType} />
    <section className="panel privacy-actions-panel"><div className="privacy-action-copy"><h3>Account and support</h3><p>Requests require review. Sending one does not complete the requested action.</p></div><div className="privacy-action-buttons"><button type="button" className="outline-button" onClick={() => window.print()}>Print this overview <FileText size={14} /></button><button type="button" className="primary-button" onClick={onBack}>Back to home <ArrowRight size={14} /></button></div></section>
  </>;
}

export default App;
