import SessionGuard, { forgetSessionLock } from './components/SessionGuard';
import AccountSections from './components/AccountSections';
import Onboarding, { hasSeenIntroduction, rememberIntroduction } from './components/Onboarding';
import { fetchServices, fetchNews, type ServiceListing, type NewsArticle, type ProductArea } from './services/productApi';
import MessagingPanel from './components/MessagingPanel';
import NotificationInbox from './components/NotificationInbox';
import type { AppNotice } from './services/messagingApi';
import {disableDeviceNotifications,enableDeviceNotifications,isAndroidDevice} from './lib/deviceNotifications';
import {resetMessagingCooldown} from './services/messagingApi';
import KycEntryScreen from './components/KycEntryScreen';
import KycReview from './components/KycReview';
import StudentVerificationPanel from './components/StudentVerificationPanel';
import StudentVerificationReview from './components/StudentVerificationReview';
import ContactSettings from './components/ContactSettings';
import ChangePassword from './components/ChangePassword';
import VerificationOverview from './components/VerificationOverview';
import AuthAccess from './components/AuthAccess';
import HelpDialog from './components/HelpDialog';
import InteractionSettings from './components/InteractionSettings';
import ScreenshotSettings from './components/ScreenshotSettings';
import { setProtectedForRoute } from './lib/screenshotProtection';
import { installFeedback } from './lib/feedback';
import AccountSecurity from './components/AccountSecurity';
import AdminConsole from './components/AdminConsole';
import ProductAreaScreen from './components/ProductWorkspace';
import SocialFeedScreen from './components/SocialFeedScreen';
import { flushSync } from 'react-dom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { deviceAccess } from './lib/deviceAccess';
import { submitNeed } from './services/signalApi';
import { fetchPublicNeedSummaries, fetchPublicProposals, type PublicNeedSummary, type PublicProposal } from './services/publicFeed';
import { setProposalInterest } from './services/proposalApi';
import { getContactConsentStatus, readPrivateContactDetails, savePrivateContactDetails, setContactConsent, type ContactConsentStatus, type ContactScope, type PrivateContactDetails } from './services/contactApi';
import { submitReport, type ReportReasonCode } from './services/reportApi';
import { fetchOwnedProviderProposals, getConsentedContact, type ConsentedContact, type OwnedProviderProposal } from './services/providerApi';
import { fetchMyPrivacyRequests, submitPrivacyRequest, type PrivacyRequest, type PrivacyRequestType } from './services/privacyApi';
import {
  Bell, MessageCircle, Activity, ArrowLeft, ArrowRight, BadgeCheck, Flag,
  BriefcaseBusiness, Check, CheckCircle2, ChevronDown, CircleHelp, ClipboardCheck,
  Clock3, Compass, FileText, Home, Info, LockKeyhole,
  MapPin, Menu, Plus, Search, ShieldCheck, Users, X, Store, UsersRound, Newspaper, HandCoins, Link2,
} from 'lucide-react';

type Screen = 'home' | 'create' | 'review' | 'submitted' | 'explore' | 'proposal' | 'contact' | 'provider' | 'trust' | 'privacy' | 'account' | 'services' | 'communities' | 'news' | 'earn' | 'crypto' | 'messages' | 'notifications' | 'social';

// Only screens whose state is safe to restore from a URL are deep-linkable.
// Draft/review/confirmation screens intentionally return to Home because their
// in-memory form data is not persisted across reloads.
const restorableScreens = new Set<Screen>([
  'home', 'explore', 'provider', 'trust', 'privacy', 'account',
  'services', 'communities', 'news', 'earn', 'crypto', 'messages', 'notifications', 'social',
]);

function readInitialScreen(): Screen {
  const requested = window.location.hash.slice(1) as Screen;
  return restorableScreens.has(requested) ? requested : 'home';
}
type Frequency = 'Often' | 'Sometimes' | 'Rarely';
type NeedDraft = {
  description: string;
  area: string;
  category: string;
  frequency: Frequency;
  budgetMin: string;
  budgetMax: string;
  timing: string;
};

const blankNeed: NeedDraft = {
  description: '', area: '', category: '', frequency: 'Sometimes', budgetMin: '', budgetMax: '', timing: '',
};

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
  { key: 'messages', label: 'Messages', icon: MessageCircle },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'trust', label: 'Trust & safety', icon: ShieldCheck },
];

function App() {
  const [screen, setScreen] = useState<Screen>(readInitialScreen);
  const [accountTab, setAccountTab] = useState<'profile' | 'security' | 'verification' | 'staff'>('profile');
  const [introductionOpen, setIntroductionOpen] = useState(() => !hasSeenIntroduction());
  const [replayingIntroduction, setReplayingIntroduction] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [need, setNeed] = useState<NeedDraft>(blankNeed);
  const [over18, setOver18] = useState(false);
  const [understandsPreview, setUnderstandsPreview] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const [interest, setInterest] = useState<'curious' | 'likely' | 'review' | ''>('');
  const [selectedProposal, setSelectedProposal] = useState<PublicProposal | null>(null);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<number>();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuScrollY = useRef(0);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const wasMenuOpen = useRef(false);
  const [exploreSearch, setExploreSearch] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [socialTarget, setSocialTarget] = useState<{type:'profile'|'post';id:string}|null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [helpOpen,setHelpOpen]=useState(false);
  const [helpTopic,setHelpTopic]=useState<string|undefined>();
  useEffect(() => {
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
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileMenuOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      body.classList.remove('mobile-menu-lock');
      Object.assign(body.style, previous);
      window.scrollTo({ top: menuScrollY.current, behavior: 'instant' });
    };
  }, [mobileMenuOpen]);
  useEffect(()=>setHelpTopic(undefined),[screen]);
  useEffect(()=>{const open=(event:Event)=>{setHelpTopic((event as CustomEvent<string>).detail);setHelpOpen(true);};const context=(event:Event)=>setHelpTopic((event as CustomEvent<string>).detail);window.addEventListener('signal:help-topic',open);window.addEventListener('signal:guide-context',context);return()=>{window.removeEventListener('signal:help-topic',open);window.removeEventListener('signal:guide-context',context);};},[]);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountMessage, setAccountMessage] = useState('');
  const [submissionBusy, setSubmissionBusy] = useState(false);
  const [submittedNeedId, setSubmittedNeedId] = useState<string | null>(null);
  const [submissionIsLive, setSubmissionIsLive] = useState(false);
  const submissionRequestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(installFeedback, []);
  useEffect(()=>{const open=()=>setScreen('notifications');window.addEventListener('signal:open-notifications',open);return()=>window.removeEventListener('signal:open-notifications',open);},[]);
  useEffect(()=>{resetMessagingCooldown();if(currentUser&&isAndroidDevice()&&localStorage.getItem('signal:push-enabled')==='on')void enableDeviceNotifications({requestPermission:false}).catch(()=>{});},[currentUser?.id]);
  useEffect(() => { if (!authLoading) window.dispatchEvent(new Event('signal:ready')); }, [authLoading]);

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return; }
    let active = true, revision = 0;
    const accept = async (session: Session | null, stamp: number) => {
      let verified = false;
      try { verified = Boolean(session && await deviceAccess(session, { action: 'status' })); } catch { /* Fail closed when the device service is unavailable. */ }
      if (active && stamp === revision) { setCurrentUser(verified ? session!.user : null); setAuthLoading(false); }
    };
    void supabase.auth.getSession().then(({ data }) => { if (revision === 0) void accept(data.session, revision); })
      .catch(() => { if (active && revision === 0) { setCurrentUser(null); setAuthLoading(false); } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const stamp = ++revision;
      // Leave the Auth lock before invoking another Supabase API.
      window.setTimeout(() => { if (active && stamp === revision) void accept(session, stamp); }, 0);
      if (_event === 'SIGNED_OUT') {
        forgetSessionLock(); setCurrentUser(null); setNeed(blankNeed); setSelectedProposal(null);
        setInterest(''); setSubmittedNeedId(null); setSubmissionIsLive(false);
        submissionRequestRef.current = null;
      }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    // Preserve a valid incoming deep link (for example /#account) on first load.
    window.history.replaceState({ screen }, '', `#${screen}`);
    const onBack = (event: PopStateEvent) => {
      const next = (event.state?.screen as Screen) ?? 'home';
      void setProtectedForRoute(next === 'earn' ? 'payment' : next).catch(() => {});
      setScreen(next);
      setMobileMenuOpen(false); setNotice(''); window.setTimeout(() => window.scrollTo({top:0,behavior:'instant'}), 0);
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  const setRoute = (next: Screen) => {
    void setProtectedForRoute(next === 'earn' ? 'payment' : next).catch(() => {});
    if (next !== screen) window.history.pushState({ screen: next }, '', `#${next}`);
    setScreen(next);
    setNotice('');
    setMobileMenuOpen(false);
    if (mobileMenuOpen) window.setTimeout(() => window.scrollTo({ top: 0, behavior: 'instant' }), 0);
    else window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const toast = (message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 4200);
  };
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);
  const updateNeed = (key: keyof NeedDraft, value: string) => setNeed((current) => ({ ...current, [key]: value } as NeedDraft));

  const title = useMemo(() => ({
    home: 'Home', create: 'Describe a need', review: 'Review your need', submitted: submissionIsLive ? 'Need submitted' : 'Submission status',
    explore: 'Explore needs', proposal: 'Proposal details', contact: 'Contact-sharing choice', provider: 'My services', trust: 'Trust & safety', privacy: 'Privacy & account controls', account: 'Account', services: 'Local services', communities: 'Communities', news: 'News and updates', earn: 'Paid surveys and testing', crypto: 'Official crypto campaigns', messages: 'Messages', notifications: 'Notifications', social: 'Social',
  } satisfies Record<Screen, string>)[screen], [screen, submissionIsLive]);

  useLayoutEffect(() => {
    // Account sub-flows set their own sensitive route (OTP, password, or KYC).
    if (screen !== 'account') void setProtectedForRoute(screen === 'earn' ? 'payment' : screen).catch(() => {});
  }, [screen]);

  useEffect(() => { document.getElementById('page-title')?.focus({ preventScroll: true }); }, [screen]);

  const handleNeedForm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const description = String(data.get('description') ?? '').trim();
    const area = String(data.get('area') ?? '').trim();
    const category = String(data.get('category') ?? '');
    const budgetMin = String(data.get('budgetMin') ?? '').trim();
    const budgetMax = String(data.get('budgetMax') ?? '').trim();
    const timing = String(data.get('timing') ?? '');
    if (description.length < 12) {
      toast('Describe the need in at least 12 characters, without personal or sensitive details.');
      return;
    }
    if (!area || !category) {
      toast('Choose a broad area and a category to continue.');
      return;
    }
    if (budgetMin && budgetMax && Number(budgetMin) > Number(budgetMax)) {
      toast('The minimum budget cannot be higher than the maximum.');
      return;
    }
    setNeed({ ...need, description, area, category, budgetMin, budgetMax, timing });
    setRoute('review');
  };

  const completePreviewSubmission = async () => {
    if (submissionBusy) return;
    if (!over18) {
      toast('This project is designed for adults aged 18 and above.');
      return;
    }
    if (!understandsPreview) {
      toast(isSupabaseConfigured ? 'Confirm the submission terms to continue.' : 'The submission service is unavailable.');
      return;
    }
    if (isSupabaseConfigured && supabase) {
      if (!currentUser) {
        toast('Sign in to submit your request.');
        setRoute('account');
        return;
      }
      setSubmissionBusy(true);
      try {
        // Retain one key for retries of the same logical draft. If the network response is lost
        // after the server commits, retrying will return the existing submission instead of duplicating it.
        const fingerprint = JSON.stringify({ userId: currentUser.id, ...need, over18: true });
        if (!submissionRequestRef.current || submissionRequestRef.current.fingerprint !== fingerprint) {
          submissionRequestRef.current = { fingerprint, key: crypto.randomUUID() };
        }
        const result = await submitNeed({ ...need, over18: true }, submissionRequestRef.current.key);
        submissionRequestRef.current = null;
        setSubmittedNeedId(result.id);
        setSubmissionIsLive(true);
        setRoute('submitted');
      } catch (error) {
        toast(error instanceof Error ? error.message : 'Your request could not be saved. Please try again.');
      } finally {
        setSubmissionBusy(false);
      }
      return;
    }
    toast('Submissions are unavailable. Please try again when the service is connected.');
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    setAccountBusy(true);
    try { await disableDeviceNotifications(); } catch { /* The dispatcher also verifies session revocation before sending. */ }
    const { error } = await supabase.auth.signOut();
    setAccountBusy(false);
    setAccountMessage(error ? 'Sign-out could not be completed. Please retry.' : 'You have signed out.');
  };


  const navTo = (next: Screen) => setRoute(next);
  const openNotificationDestination = (item: AppNotice) => {
    const content = `${item.title} ${item.body}`.toLocaleLowerCase();
    const kind = item.kind.toLocaleLowerCase();
    if (kind === 'chat' || content.includes('private message') || content.includes('conversation')) { navTo('messages'); return; }
    if (content.includes('verification') || content.includes('identity check')) { flushSync(() => setAccountTab('verification')); navTo('account'); return; }
    if (content.includes('withdrawal') || content.includes('payout') || content.includes('reward')) { navTo('earn'); return; }
    if (content.includes('service listing') || content.includes('service approval')) { navTo('services'); return; }
    if (kind === 'social') { setSocialTarget(item.target_type && item.target_id ? {type:item.target_type,id:item.target_id} : null); navTo('social'); return; }
    if (['like', 'follow'].includes(kind) || /\b(liked|following|followed)\b/.test(content)) { setSocialTarget(item.target_type && item.target_id ? {type:item.target_type,id:item.target_id} : null); navTo('social'); return; }
    if (content.includes('news') || content.includes('story')) { navTo('news'); return; }
    if (content.includes('community') || content.includes('group access')) { navTo('communities'); return; }
    setAccountTab('profile'); navTo('account');
  };

  const openIntroduction = () => { setHelpOpen(false); setReplayingIntroduction(true); setIntroductionOpen(true); };
  if (!authLoading && introductionOpen && (!currentUser || replayingIntroduction)) {
    const introduction = <Onboarding onClose={replayingIntroduction ? () => { setIntroductionOpen(false); setReplayingIntroduction(false); } : undefined} onComplete={choice => {
      rememberIntroduction(); setIntroductionOpen(false); setReplayingIntroduction(false);
      setAuthMode(choice === 'signup' ? 'signup' : 'login');
      setRoute(choice === 'browse' || currentUser ? 'home' : 'account');
    }}/>;
    return currentUser ? <SessionGuard key={currentUser.id} userId={currentUser.id}>{introduction}</SessionGuard> : introduction;
  }

  const content = (
    <div className={`site-shell ${screen==='account'&&!currentUser?'auth-mode':''}`}>
      <HelpDialog topic={helpTopic ?? (['create','review','submitted','explore','proposal'].includes(screen)?'requests':screen==='contact'?'privacy':screen)} open={helpOpen} onClose={()=>setHelpOpen(false)} onIntroduction={openIntroduction}/>
      {!isSupabaseConfigured && <div className="prototype-banner" role="status"><span className="banner-dot"/><strong>SERVICE UNAVAILABLE</strong><span>Online services are unavailable. Please try again later.</span></div>}
      <div className="app-frame">
        <header className="topbar">
          <button type="button" className="brand" onClick={() => navTo('home')} aria-label="Project Signal home">
            <span className="brandmark"><img src="/signal.svg" alt="" /></span>
            <span className="brandtext">Project <b>Signal</b></span>
          </button>
          <div className="topbar-actions">
            <button type="button" className="icon-button" onClick={()=>navTo('notifications')} aria-label="Open notifications"><Bell size={18}/></button>
            <button type="button" className="icon-button help-button" onClick={() => setHelpOpen(true)} aria-label="Open help"><CircleHelp size={18} /></button>
            <button type="button" className="profile-button" onClick={() => navTo('account')} aria-label="Open account and sign-in"><span>{currentUser?.email?.slice(0, 2).toUpperCase() ?? 'PS'}</span><ChevronDown size={13} /></button>
            <button ref={menuButtonRef} type="button" className="icon-button menu-button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileMenuOpen} aria-controls="primary-navigation">{mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}</button>
          </div>
        </header>

        <div className="layout">
          <aside ref={navigationRef} id="primary-navigation" className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`} aria-label="Primary navigation" role={mobileMenuOpen ? 'dialog' : undefined} aria-modal={mobileMenuOpen || undefined}>
            <div className="sidebar-label">MENU</div>
            <nav className="side-nav">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = screen === item.key || (screen === 'review' && item.key === 'create') || (screen === 'submitted' && item.key === 'create') || (screen === 'proposal' && item.key === 'explore') || (screen === 'contact' && item.key === 'explore');
                return <button type="button" key={item.key} className={`side-nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => navTo(item.key)}><Icon size={18} strokeWidth={1.9} /><span>{item.label}</span></button>;
              })}
            </nav>
            <div className="sidebar-divider" />
            <button type="button" className="side-nav-item" onClick={() => { setHelpOpen(true); setMobileMenuOpen(false); }}><CircleHelp size={18}/><span>Help</span></button>
            <button type="button" className={`side-nav-item ${screen === 'privacy' ? 'active' : ''}`} onClick={() => navTo('privacy')}><LockKeyhole size={18} strokeWidth={1.9} /><span>Privacy & controls</span></button>

          </aside>
          {mobileMenuOpen && <button type="button" className="mobile-menu-backdrop" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} />}

          <main className="main-content" key={`${screen}:${currentUser?.id ?? 'guest'}`} aria-labelledby="page-title">
            <div className="page-heading">
              <div>
                <div className="breadcrumb">{screen!=='home'&&<><span>Home</span><span className="crumb-slash">/</span></>}<b>{screen === 'create' || screen === 'review' || screen === 'submitted' ? 'Describe a need' : title}</b></div>
                <h1 id="page-title" tabIndex={-1}>{title}</h1>
              </div>
              {['home','explore','provider'].includes(screen)&&<button type="button" className="outline-button heading-action" onClick={() => navTo('create')}><Plus size={16} /> Describe a need</button>}
            </div>

            {screen === 'messages' && <MessagingPanel key={currentUser?.id ?? 'guest'} user={currentUser} onAccount={()=>navTo('account')}/>}
            {screen === 'notifications' && <NotificationInbox key={currentUser?.id ?? 'guest'} user={currentUser} onAccount={()=>navTo('account')} onOpenNotice={openNotificationDestination}/>}
            {screen === 'social' && <SocialFeedScreen key={currentUser?.id ?? 'guest'} user={currentUser} noticeTarget={socialTarget} onAccount={()=>navTo('account')}/>}
            {screen === 'home' && <HomeScreen onHelp={() => setHelpOpen(true)} onArea={navTo} onCreate={() => navTo('create')} onExplore={() => navTo('explore')} onProvider={() => navTo('provider')} onTrust={() => navTo('trust')} />}
            {screen === 'create' && <CreateScreen need={need} onUpdate={updateNeed} onSubmit={handleNeedForm} />}
            {screen === 'review' && <ReviewScreen need={need} over18={over18} setOver18={setOver18} understandsPreview={understandsPreview} setUnderstandsPreview={setUnderstandsPreview} connectedMode={isSupabaseConfigured} submitting={submissionBusy} signedIn={Boolean(currentUser)} onBack={() => navTo('create')} onSubmit={completePreviewSubmission} />}
            {screen === 'submitted' && <SubmittedScreen need={need} live={submissionIsLive} needId={submittedNeedId} onCreateAnother={() => { setNeed(blankNeed); setOver18(false); setUnderstandsPreview(false); setSubmittedNeedId(null); setSubmissionIsLive(false); submissionRequestRef.current = null; navTo('create'); }} onHome={() => navTo('home')} />}
            {screen === 'explore' && <ExploreScreen search={exploreSearch} setSearch={setExploreSearch} onProposal={(proposal) => { setSelectedProposal(proposal ?? null); setInterest(''); navTo('proposal'); }} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in before reporting a concern.'), 0); }} />}
            {screen === 'proposal' && <ProposalScreen interest={interest} setInterest={setInterest} onContinue={() => navTo('contact')} onBack={() => navTo('explore')} proposal={selectedProposal} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in before saving proposal interest.'), 0); }} />}
            {screen === 'contact' && <ContactScreen onBack={() => navTo('proposal')} proposal={selectedProposal} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in to manage proposal contact consent.'), 0); }} />}
            {screen === 'provider' && <ProviderScreen onViewRules={() => navTo('privacy')} backendConfigured={isSupabaseConfigured} signedIn={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in to access an approved provider account.'), 0); }} />}
            {screen === 'trust' && <TrustScreen onShowTips={() => setShowTips((value) => !value)} showTips={showTips} />}
            {screen === 'privacy' && <PrivacyScreen onBack={() => navTo('home')} backendConfigured={isSupabaseConfigured} hasAccount={Boolean(currentUser)} onRequireSignIn={() => { navTo('account'); window.setTimeout(() => toast('Sign in to submit or review your privacy requests.'), 0); }} />}
            {screen === 'account' && <>{authLoading?<div className="auth-loading" role="status">Opening your account…</div>:currentUser?<><AccountScreen user={currentUser} busy={accountBusy} message={accountMessage} onSignOut={handleSignOut} onExplore={()=>navTo('home')}/><AccountSections initialTab={accountTab} onSensitiveRoute={setProtectedForRoute} profile={<><ContactSettings/><InteractionSettings/></>} security={<><AccountSecurity/><ChangePassword/></>} verification={<><VerificationOverview/><StudentVerificationPanel/><KycEntryScreen/></>} staff={<><AdminConsole/><StudentVerificationReview/><KycReview/></>}/></>:<AuthAccess initialMode={authMode} onSensitiveRoute={setProtectedForRoute} onHelp={()=>setHelpOpen(true)} onBrowse={()=>navTo('home')}/>}</>}
            {(['services', 'communities', 'news', 'earn', 'crypto'] as const).includes(screen as 'services' | 'communities' | 'news' | 'earn' | 'crypto') && <ProductAreaScreen key={`${screen}:${currentUser?.id ?? 'guest'}`} area={screen as 'services' | 'communities' | 'news' | 'earn' | 'crypto'} user={currentUser} onBack={() => navTo('home')} onExplore={() => navTo('explore')} onCreate={() => navTo('create')} onAccount={() => navTo('account')} />}


          </main>
        </div>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {navItems.filter((item) => ['home', 'social', 'services', 'communities'].includes(item.key)).map((item) => {
            const Icon = item.icon;
            const active = screen === item.key || (screen === 'crypto' && item.key === 'earn');
            return <button type="button" key={item.key} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} onClick={() => navTo(item.key)}><Icon size={19} /><span>{item.label}</span></button>;
          })}
          <button type="button" className={mobileMenuOpen || !['home', 'social', 'services', 'communities'].includes(screen) ? 'active' : ''} onClick={() => setMobileMenuOpen((open) => !open)} aria-expanded={mobileMenuOpen} aria-controls="primary-navigation" aria-label="More navigation options"><Menu size={19} /><span>More</span></button>
        </nav>
      </div>
      {notice && <div className="toast" role="status"><Info size={17} /><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15} /></button></div>}
    </div>
  );
  return currentUser ? <SessionGuard key={currentUser.id} userId={currentUser.id}>{content}</SessionGuard> : content;
}

function HomeScreen({ onCreate, onExplore, onProvider, onTrust, onHelp, onArea }: { onCreate: () => void; onExplore: () => void; onProvider: () => void; onTrust: () => void; onHelp: () => void; onArea: (area: ProductArea) => void }) {
  const [services, setServices] = useState<ServiceListing[] | null>(null);
  const [news, setNews] = useState<NewsArticle[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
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
  useEffect(() => { void load(); return () => { ++requestId.current; }; }, []);
  const shortcuts = [
    { area: 'services', label: 'Services', text: 'Find local providers', icon: Store, hint: 'Explore' },
    { area: 'communities', label: 'Communities', text: 'Learn and connect', icon: UsersRound, hint: 'Join in' },
    { area: 'news', label: 'News', text: 'Read reviewed stories', icon: Newspaper, hint: 'Read' },
    { area: 'earn', label: 'Earn', text: 'Surveys and testing', icon: HandCoins, hint: 'Discover' },
  ] as const;
  return <div className="product-area-layout home-dashboard">
    <section className="home-hero">
      <div className="home-hero-copy">
        <span className="home-hero-kicker"><span /> LOCAL SERVICES · COMMUNITIES · OPPORTUNITIES</span>
        <h2>Find the help and opportunities you need.</h2>
        <p>Find local services, join communities and explore opportunities—all in one place.</p>
        <div className="home-hero-actions">
          <button type="button" className="primary-button" onClick={onExplore}>Explore opportunities <ArrowRight size={16}/></button>
          <button type="button" className="home-hero-secondary" onClick={onCreate}><Plus size={16}/> Describe a need</button>
        </div>
        <button type="button" className="home-help-link" onClick={onHelp}><CircleHelp size={15}/> New here? See how Project Signal works</button>
      </div>
      <div className="home-hero-art" aria-hidden="true">
        <div className="home-orbit home-orbit-one"/><div className="home-orbit home-orbit-two"/>
        <div className="home-signal-mark"><span/><span/><span/><span/></div>
        <div className="home-art-caption"><b>Discover</b><span>Connect · Participate · Grow</span></div>
      </div>
    </section>
    <section className="home-shortcuts" aria-label="Explore Project Signal">
      {shortcuts.map(item => { const Icon = item.icon; return <button type="button" className="panel home-shortcut" key={item.area} onClick={() => onArea(item.area)}><span className="home-shortcut-icon"><Icon size={21}/></span><strong>{item.label}</strong><span>{item.text}</span><small>{item.hint} <ArrowRight size={13}/></small></button>; })}
    </section>
    {error && <div className="product-status-message error" role="alert">{error}<button type="button" className="outline-button" onClick={() => void load()} disabled={loading}>Retry</button></div>}
    {loading ? <div className="home-loading" role="status"><span/><span/></div> : <div className="home-feed-grid">
      {services !== null && <section className="panel product-workspace-panel home-feed-panel"><div className="section-title-line"><div><span className="eyebrow">DISCOVER NEAR YOU</span><h2>Recent services</h2></div><button type="button" className="text-button" onClick={() => onArea('services')}>See all <ArrowRight size={15}/></button></div>{services.length ? services.slice(0,3).map(item => <button type="button" className="home-feed-item" key={item.id} onClick={() => onArea('services')}><strong>{item.business_name}</strong><span>{item.category_key} · {item.broad_area}</span></button>) : <div className="empty-state compact-empty home-feed-empty" role="status"><div className="empty-illustration"><Store size={21}/></div><h3>No approved services yet</h3><p>Provider listings will appear after review. Explore services to see what is available.</p><button type="button" className="text-button" onClick={() => onArea('services')}>Explore services <ArrowRight size={14}/></button></div>}</section>}
      {news !== null && <section className="panel product-workspace-panel home-feed-panel"><div className="section-title-line"><div><span className="eyebrow">EDITORIAL UPDATES</span><h2>Latest news</h2></div><button type="button" className="text-button" onClick={() => onArea('news')}>See all <ArrowRight size={15}/></button></div>{news.length ? news.slice(0,3).map(item => <button type="button" className="home-feed-item" key={item.id} onClick={() => onArea('news')}><strong>{item.title}</strong><span>{new Date(item.published_at).toLocaleDateString()}</span></button>) : <div className="empty-state compact-empty home-feed-empty" role="status"><div className="empty-illustration"><Newspaper size={21}/></div><h3>No reviewed stories yet</h3><p>Published community stories will appear here after editorial review.</p><button type="button" className="text-button" onClick={() => onArea('news')}>Explore news <ArrowRight size={14}/></button></div>}</section>}
    </div>}
    <section className="home-bottom-panel">
      <div><span className="eyebrow">GET STARTED</span><h2>Have something in mind?</h2><p>Share a need, explore approved requests or manage your provider services.</p></div>
      <div className="home-bottom-actions"><button type="button" className="primary-button" onClick={onCreate}>Describe a need <Plus size={15}/></button><button type="button" className="outline-button" onClick={onExplore}>Explore requests</button><button type="button" className="text-button" onClick={onProvider}>My services</button><button type="button" className="text-button" onClick={onTrust}>Trust & safety</button></div>
    </section>
  </div>;
}

function CreateScreen({ need, onUpdate, onSubmit }: { need: NeedDraft; onUpdate: (key: keyof NeedDraft, value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <div className="form-layout clean-create">
    <section className="panel form-panel">
      <div className="form-step-heading"><span className="step-count">STEP 1 OF 2</span><span className="form-step-line"><i /></span><span className="step-name">Your need</span></div>
      <h2>What has been missing?</h2><p className="section-intro">Describe the problem. Leave out names, contact details and exact addresses.</p>
      <form onSubmit={onSubmit}>
        <div className="input-group"><label htmlFor="need-description">Describe the need <span className="required">*</span></label><textarea id="need-description" name="description" value={need.description} onChange={(e) => onUpdate('description', e.target.value)} placeholder="For example: It is difficult to find an affordable option for…" maxLength={800} required minLength={12} /><div className="input-foot"><span>Focus on the problem, not a personal story.</span><span>{need.description.length}/800</span></div></div>
        <div className="input-grid">
          <div className="input-group"><label htmlFor="need-area">Broad area <span className="required">*</span></label><div className="input-with-icon"><MapPin size={15} /><input id="need-area" name="area" value={need.area} onChange={(e) => onUpdate('area', e.target.value)} placeholder="e.g. Yaba" maxLength={80} required /></div><small>Neighbourhood or general area only—no exact addresses.</small></div>
          <div className="input-group"><label htmlFor="need-category">Category <span className="required">*</span></label><select id="need-category" name="category" value={need.category} onChange={(e) => onUpdate('category', e.target.value)} required><option value="">Choose a category</option><option value="Daily essentials">Daily essentials</option><option value="Learning and skills">Learning & skills</option><option value="Transport and access">Transport & access</option><option value="Food and convenience">Food & convenience</option><option value="Repairs and services">Repairs & services</option><option value="Other / not sure">Other / not sure</option></select><small>Choose the closest match.</small></div>
        </div>
        <div className="input-group"><span className="input-label">How often does this come up?</span><div className="choice-row" role="group" aria-label="Frequency"><Choice label="Often" selected={need.frequency === 'Often'} onClick={() => onUpdate('frequency', 'Often')} /><Choice label="Sometimes" selected={need.frequency === 'Sometimes'} onClick={() => onUpdate('frequency', 'Sometimes')} /><Choice label="Rarely" selected={need.frequency === 'Rarely'} onClick={() => onUpdate('frequency', 'Rarely')} /></div></div>
        <div className="input-grid budget-grid"><div className="input-group"><label htmlFor="need-budget-min">Minimum budget <span className="optional">Optional</span></label><div className="currency-input"><span>₦</span><input type="number" id="need-budget-min" name="budgetMin" value={need.budgetMin} onChange={(e) => onUpdate('budgetMin', e.target.value)} min="0" step="100" placeholder="0" /></div></div><div className="input-group"><label htmlFor="need-budget-max">Maximum budget <span className="optional">Optional</span></label><div className="currency-input"><span>₦</span><input type="number" id="need-budget-max" name="budgetMax" value={need.budgetMax} onChange={(e) => onUpdate('budgetMax', e.target.value)} min="0" step="100" placeholder="No limit set" /></div></div></div>
        <div className="input-group"><label htmlFor="need-timing">When would this be useful? <span className="optional">Optional</span></label><select id="need-timing" name="timing" value={need.timing} onChange={(e) => onUpdate('timing', e.target.value)}><option value="">No preference</option><option value="As soon as practical">As soon as practical</option><option value="Within a week">Within a week</option><option value="Within a month">Within a month</option><option value="Longer term">Longer term</option></select></div>
        <div className="privacy-inline"><span className="privacy-mini-icon"><LockKeyhole size={16} /></span><div><strong>Your request is private until reviewed</strong><p>Submit your request for review. Do not include passwords, financial credentials or an exact home address.</p></div></div>
        <div className="form-actions"><button className="primary-button" type="submit">Review need <ArrowRight size={16} /></button><span>Nothing is published automatically.</span></div>
      </form>
    </section>

  </div>;
}

function Choice({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return <button type="button" className={`choice-button ${selected ? 'selected' : ''}`} onClick={onClick} aria-pressed={selected}>{selected && <Check size={13} />}{label}</button>;
}

function ReviewScreen({ need, over18, setOver18, understandsPreview, setUnderstandsPreview, connectedMode, submitting, signedIn, onBack, onSubmit }: { need: NeedDraft; over18: boolean; setOver18: (value: boolean) => void; understandsPreview: boolean; setUnderstandsPreview: (value: boolean) => void; connectedMode: boolean; submitting: boolean; signedIn: boolean; onBack: () => void; onSubmit: () => void }) {
  const acknowledgementTitle = connectedMode ? 'I agree to submit this request for review.' : 'The submission service is unavailable.';
  const acknowledgementDetail = connectedMode
    ? 'It will be stored as pending and is not public. Only my account and authorised moderation staff should be able to access the raw need.'
    : 'My draft will not be transmitted to a live service, database or moderator.';
  return <div className="review-layout"><section className="panel review-panel"><div className="form-step-heading"><span className="step-count">STEP 2 OF 2</span><span className="form-step-line"><i className="full" /></span><span className="step-name">Review</span></div><h2>Check before continuing</h2><p className="section-intro">{connectedMode ? 'Review your request and confirm the terms below.' : 'Submissions are currently unavailable. You can review your draft here.'}</p>
    <div className="review-card"><div className="review-card-header"><span className="mini-label">YOUR DRAFT</span><span className="status-chip pending"><span /> Not submitted</span></div><p className="review-description">{need.description || 'No description entered.'}</p><div className="review-details"><ReviewDetail icon={<MapPin size={15} />} label="Broad area" value={need.area || 'Not selected'} /><ReviewDetail icon={<Compass size={15} />} label="Category" value={need.category || 'Not selected'} /><ReviewDetail icon={<Activity size={15} />} label="Frequency" value={need.frequency} /><ReviewDetail icon={<Clock3 size={15} />} label="Timing" value={need.timing || 'No preference'} /><ReviewDetail icon={<span className="naira-sign">₦</span>} label="Budget range" value={need.budgetMin || need.budgetMax ? `₦${need.budgetMin || '0'} – ₦${need.budgetMax || 'No maximum'}` : 'Not provided'} /></div><button type="button" className="edit-link" onClick={onBack}><ArrowLeft size={14} /> Edit draft</button></div>
    <div className="review-privacy"><div className="privacy-large-icon"><ShieldCheck size={21} /></div><div><h3>Private first. Reviewed before display.</h3><p>Only reviewed summaries may be published. Interest is not an order.</p></div></div>
    <label className="check-row"><input type="checkbox" checked={over18} onChange={(e) => setOver18(e.target.checked)} /><span><b>I confirm I am aged 18 or older.</b><small>This service is available to adults aged 18 and over.</small></span></label>
    <label className="check-row"><input type="checkbox" checked={understandsPreview} onChange={(e) => setUnderstandsPreview(e.target.checked)} /><span><b>{acknowledgementTitle}</b><small>{acknowledgementDetail}</small></span></label>
    {connectedMode && !signedIn && <div className="launch-blocker-note"><Info size={16} /><p><b>Sign-in required.</b> Sign in before submitting this request.</p></div>}
    <div className="review-actions"><button type="button" className="outline-button" onClick={onBack}>Back to edit</button><button type="button" className="primary-button" onClick={onSubmit} disabled={submitting || !connectedMode}>{submitting ? 'Submitting securely…' : connectedMode ? 'Submit for moderation' : 'Submissions unavailable'} <ArrowRight size={16} /></button></div>
  </section></div>;
}

function ReviewDetail({ icon, label, value }: { icon: ReactNode; label: string; value: string }) { return <div className="review-detail"><span className="review-detail-icon">{icon}</span><span className="review-detail-label">{label}</span><b>{value}</b></div>; }

function SubmittedScreen({ need, live, needId, onCreateAnother, onHome }: { need: NeedDraft; live: boolean; needId: string | null; onCreateAnother: () => void; onHome: () => void }) {
  return <section className="submission-result panel"><div className="submission-icon"><CheckCircle2 size={31}/></div><span className="status-chip pending">{live ? 'PENDING REVIEW' : 'NOT SUBMITTED'}</span><h2>{live ? 'Your request was submitted.' : 'Your request has not been submitted.'}</h2><p>{live ? 'Your request is private while it awaits review. Submission does not guarantee a provider response.' : 'Return to your draft and try again.'}</p>{needId && <div className="submitted-summary"><span className="mini-label">REQUEST REFERENCE</span><p>{needId}</p></div>}<p>{need.category} · {need.area}</p><div className="review-actions"><button type="button" className="outline-button" onClick={onCreateAnother}>Create another request</button><button type="button" className="primary-button" onClick={onHome}>Return home</button></div></section>;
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
    <div className="explore-intro"><div><div className="eyebrow">APPROVED NEED SUMMARIES</div><h2>Browse approved summaries</h2><p>Only summaries approved for publication appear here. Original requests and individual activity stay private.</p></div><div className="explore-symbol"><Compass size={28} /></div></div>
    <div className="explore-toolbar"><label className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search approved summaries" aria-label="Search approved summaries" /></label><button type="button" className="filter-button" onClick={() => setSearch('')}><X size={14} /> Clear</button></div>
    {loading ? <div className="empty-state explore-empty" role="status"><div className="empty-illustration"><Activity size={26} /></div><h3>Loading approved summaries</h3><p>Loading approved summaries. If none are available, we will not add sample requests.</p></div>
      : loadFailed ? <div className="empty-state explore-empty" role="alert"><div className="empty-illustration"><Info size={26} /></div><h3>Discovery could not be loaded</h3><p>Check your connection and try again.</p><button type="button" className="outline-button" onClick={() => setReload(value => value + 1)}>Retry discovery</button></div>
      : !backendConfigured ? <div className="empty-state explore-empty"><div className="empty-illustration"><Search size={25} /></div><h3>No live summaries to search</h3><p>{query ? `“${search.trim()}” was not searched against a database.` : 'Published requests are currently unavailable.'} No live discovery service is connected.</p><button type="button" className="outline-button" onClick={() => setSearch('')}>Clear search <X size={14} /></button>{!backendConfigured && <button type="button" className="text-button" onClick={() => onProposal()}>View the example offer <ArrowRight size={14} /></button>}</div>
      : summaries.length === 0 ? <div className="empty-state explore-empty"><div className="empty-illustration"><Compass size={28} /></div><span className="tiny-overline">NO PUBLISHED DATA</span><h3>No approved summaries yet</h3><p>No summaries have been approved for publication yet. We will not add sample requests to make the page look busy.</p></div>
      : visibleSummaries.length === 0 ? <div className="empty-state explore-empty"><div className="empty-illustration"><Search size={25} /></div><h3>No matching approved summaries</h3><p>Try a different term. Search applies only to the privacy-gated summaries already returned from the database.</p><button type="button" className="outline-button" onClick={() => setSearch('')}>Clear search <X size={14} /></button></div>
      : <div className="public-summary-list" aria-live="polite">{visibleSummaries.map((item) => <article className="public-summary-card" key={item.id}><div className="public-summary-meta"><span className="neutral-badge">{item.category_key}</span><span className="summary-count"><Users size={14} /> {item.people_count} people represented</span></div><h3>{item.summary_text}</h3><p className="public-summary-area"><MapPin size={14} /> {item.broad_area_label}</p><small>Published {new Date(item.published_at).toLocaleDateString()}</small>
        {backendConfigured && <div className="summary-report-area">{reportingId === item.id ? <form className="summary-report-form" onSubmit={(event) => void handleReport(event, item)}>
          <div className="input-group"><label htmlFor={`report-reason-${item.id}`}>Why are you reporting this summary?</label><select id={`report-reason-${item.id}`} value={reportReason} onChange={(event) => { setReportReason(event.target.value as ReportReasonCode); reportRequestRef.current = null; }} disabled={reportBusy} required><option value="privacy">Privacy or identifying information</option><option value="misleading_terms">Misleading information</option><option value="harassment">Harassment or abusive content</option><option value="safety">Safety concern</option><option value="spam">Spam</option><option value="other">Other concern</option></select></div>
          <div className="input-group"><label htmlFor={`report-details-${item.id}`}>Additional context (optional)</label><textarea id={`report-details-${item.id}`} rows={3} maxLength={2000} value={reportDetails} onChange={(event) => { setReportDetails(event.target.value); reportRequestRef.current = null; }} disabled={reportBusy} placeholder="Share only details needed to explain the concern. Do not include unnecessary sensitive data." /></div>
          {!signedIn && <p className="report-helper">Sign-in is required to submit a report. Your report is reviewed by a person; it does not automatically remove content.</p>}
          <div className="report-actions"><button className="outline-button" type="button" onClick={() => { setReportingId(null); reportRequestRef.current = null; }} disabled={reportBusy}>Cancel</button><button className="primary-button" type="submit" disabled={reportBusy}>{reportBusy ? 'Sending securely…' : 'Submit report'} <Flag size={14} /></button></div>
        </form> : <button type="button" className="text-button summary-report-trigger" onClick={() => { if (!signedIn) { onRequireSignIn(); return; } setReportingId(item.id); setReportMessages((previous) => { const next = { ...previous }; delete next[item.id]; return next; }); setReportReason('privacy'); setReportDetails(''); reportRequestRef.current = null; }}><Flag size={14} /> Report a concern</button>}{reportMessages[item.id] && <p className={`report-message ${reportMessages[item.id].tone}`} role={reportMessages[item.id].tone === 'error' ? 'alert' : 'status'}>{reportMessages[item.id].text}</p>}</div>}
      </article>)}</div>}
    {backendConfigured && <section className="content-section"><div className="section-header"><h2>Provider proposals</h2><p>Published offers appear only while the provider and linked request summary remain eligible.</p></div>
      {proposalsLoading ? <div className="empty-state explore-empty" role="status"><h3>Loading published proposals</h3><p>Loading published offers. Examples will never be presented as real offers.</p></div>
        : proposalsFailed ? <div className="empty-state explore-empty" role="alert"><h3>Proposals could not be loaded</h3><p>Check your connection and try again.</p><button type="button" className="outline-button" onClick={() => setReload(value => value + 1)}>Retry proposals</button></div>
        : proposals.filter((proposal) => !query || `${proposal.provider_label} ${proposal.title} ${proposal.inclusions} ${proposal.exclusions}`.toLocaleLowerCase().includes(query)).length === 0
          ? <div className="empty-state compact-empty"><h3>No published proposals right now</h3><p>An offer appears here after its terms are reviewed and its linked request summary remains eligible.</p></div>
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
          : 'The server did not find an active consent after the grant. Please refresh status.'
        : result.active
          ? 'The server reported that consent was recorded, but the follow-up status check failed. Its current state is unverified; retry status before relying on this screen.'
          : 'The server did not confirm an active consent. Retry the status check before proceeding.');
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
        : 'The server accepted the revoke request, but the follow-up status check failed. The UI cannot confirm current state; retry the status check.');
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
      setContactMessage('Contact access was authorised and recorded in the server audit log. Use these details only for this proposal discussion.');
    } catch (error) {
      setContactMessage(error instanceof Error ? error.message : 'No valid consent was available. No contact details were returned.');
    } finally { setBusyProposalId(null); }
  };

  return <><div className="workspace-banner"><div><div className="eyebrow">MY SERVICES</div><h2>Respond to real needs, transparently.</h2><p>Manage your offers and respond to requests. Contact details are shared only with permission.</p></div><div className="workspace-icon"><BriefcaseBusiness size={27} /></div></div>
    <div className="provider-stat-row"><div className="provider-stat"><span>Your eligible proposals</span><b>{backendConfigured && signedIn && !loading ? proposals.length : '—'}</b><small>{!backendConfigured ? 'Service unavailable' : !signedIn ? 'Sign in required' : loading ? 'Loading' : 'Available offers'}</small></div><div className="provider-stat"><span>Contact access</span><b>{revealedContact ? '1' : '0'}</b><small>{revealedContact ? 'Temporarily visible' : 'No details displayed'}</small></div><div className="provider-stat"><span>Access expiry</span><b>60s</b><small>Details clear automatically</small></div></div>
    {!backendConfigured ? <div className="empty-state provider-empty"><div className="empty-illustration"><Users size={26} /></div><h3>Provider access is not connected</h3><p>Provider services are currently unavailable. Please try again later.</p><button type="button" className="outline-button" onClick={onViewRules}>Review privacy settings <ArrowRight size={14} /></button></div>
      : !signedIn ? <div className="empty-state provider-empty"><div className="empty-illustration"><LockKeyhole size={26} /></div><h3>Sign in to continue</h3><p>View your eligible offers and authorised contact requests.</p><button type="button" className="primary-button" onClick={onRequireSignIn}>Sign in <ArrowRight size={14} /></button></div>
      : loading ? <div className="empty-state provider-empty"><h3>Loading your published proposals…</h3><p>The secure server-side filter is checking approved provider ownership and live publication/privacy conditions.</p></div>
      : loadMessage ? <div className="empty-state provider-empty"><h3>Could not load provider proposals</h3><p>{loadMessage}</p><button type="button" className="outline-button" onClick={() => { setLoadMessage(''); setLoading(true); void fetchOwnedProviderProposals().then(setProposals).catch((error) => setLoadMessage(error instanceof Error ? error.message : 'Provider proposals could not be loaded.')).finally(() => setLoading(false)); }}>Retry <Activity size={14}/></button></div>
      : proposals.length === 0 ? <div className="empty-state provider-empty"><div className="empty-illustration"><Users size={26} /></div><h3>No currently eligible proposals found</h3><p>No eligible published offers are available for this account.</p><button type="button" className="outline-button" onClick={onViewRules}>Review privacy and proposal rules <ArrowRight size={14} /></button></div>
      : <section className="content-section provider-owned-proposals"><div className="section-title-line"><div><div className="eyebrow">YOUR PUBLISHED PROPOSALS</div><h2>Consented contact access</h2><p className="section-intro">Request contact details for an eligible proposal.</p></div></div><div className="provider-proposal-list">{proposals.map((proposal) => <article className="provider-owned-proposal" key={proposal.proposal_id}><div><span className="neutral-badge">PUBLISHED PROPOSAL</span><h3>{proposal.title}</h3><p>{proposal.provider_label} · expires {new Date(proposal.expires_at).toLocaleString()}</p></div><button type="button" className="outline-button" onClick={() => void handleRevealContact(proposal)} disabled={busyProposalId !== null}>{busyProposalId === proposal.proposal_id ? 'Checking consent…' : 'Request audited contact access'} <LockKeyhole size={14}/></button>{revealedContact?.proposalId === proposal.proposal_id && <div className="revealed-contact-card"><div className="eyebrow">CONSENTED CONTACT · TEMPORARY VIEW</div><div><span>Email</span><b>{revealedContact.value.email}</b></div>{revealedContact.value.scope === 'email_and_phone' && revealedContact.value.phone && <div><span>Phone</span><b>{revealedContact.value.phone}</b></div>}<div><span>Authorisation expires</span><b>{new Date(revealedContact.value.consent_expires_at).toLocaleString()}</b></div><button type="button" className="text-button" onClick={() => { setRevealedContact(null); setContactMessage('Contact details cleared from this screen. The access audit entry remains.'); }}>Hide contact details <X size={14}/></button></div>}</article>)}</div></section>}
    {contactMessage && <p className="auth-message provider-contact-message" role="status">{contactMessage}</p>}
    <section className="content-section"><div className="section-title-line"><div><div className="eyebrow">PROPOSAL QUALITY</div><h2>What every offer must explain</h2></div></div><div className="disclosure-grid"><Disclosure title="Full price and scope" detail="Include exactly what is included and excluded, plus any extra costs." icon={<FileText size={17} />} /><Disclosure title="Capacity and availability" detail="State when and how much the provider can actually deliver." icon={<Clock3 size={17} />} /><Disclosure title="Cancellation and refunds" detail="Explain material terms before users decide to share contact details." icon={<ClipboardCheck size={17} />} /><Disclosure title="Check disclosure" detail="If checks exist, name their scope, date and limits—never promise universal safety." icon={<BadgeCheck size={17} />} /></div></section>
    <div className="principle-strip"><div className="principle-icon"><LockKeyhole size={17}/></div><div><b>Contact access is purpose-limited.</b><p>Use shared details only to discuss the named proposal.</p></div></div></>;
}

function Disclosure({ title, detail, icon }: { title: string; detail: string; icon: ReactNode }) { return <article className="disclosure-card"><span>{icon}</span><div><b>{title}</b><p>{detail}</p></div></article>; }

function TrustScreen({ onShowTips, showTips }: { onShowTips: () => void; showTips: boolean }) {
  return <><section className="trust-banner"><div><div className="eyebrow">TRUST & SAFETY</div><h2>Report concerns. Control contact.</h2><p>Use the Report action on a listing, community, post, story or campaign to send a concern to the review team.</p></div><div className="trust-badge-large"><ShieldCheck size={28}/></div></section><section className="panel moderation-panel"><h2>Community standards</h2><p>Harassment, impersonation, misleading offers and requests for passwords or payment codes are prohibited.</p><button type="button" className="text-button" onClick={onShowTips}>{showTips ? 'Hide safety guidance' : 'View safety guidance'} <ChevronDown size={14}/></button>{showTips && <div className="reviewer-checklist"><p>Check service terms and provider details before making arrangements.</p><p>Keep initial communication in the app. Block members who send unwanted messages.</p><p>Never share passwords, recovery phrases or one-time payment codes.</p><p>Report content from its original listing so reviewers can identify it.</p></div>}</section><div className="principle-strip"><ShieldCheck size={20}/><div><b>Reviews and appeals</b><p>Moderation decisions are recorded with reasons. Eligible campaign decisions can be appealed from your application history.</p></div></div></>;
}

function PrivacyScreen({ onBack, backendConfigured, hasAccount, onRequireSignIn }: { onBack: () => void; backendConfigured: boolean; hasAccount: boolean; onRequireSignIn: () => void }) {
  const [requestType, setRequestType] = useState<PrivacyRequestType>('access');
  const [requestDetails, setRequestDetails] = useState('');
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const requestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    if (!backendConfigured || !hasAccount) {
      setRequests([]);
      setRequestsLoading(false);
      return () => { active = false; };
    }
    setRequestsLoading(true);
    void fetchMyPrivacyRequests().then((items) => {
      if (active) setRequests(items);
    }).catch((error) => {
      if (active) setRequestMessage(error instanceof Error ? error.message : 'Your privacy requests could not be loaded.');
    }).finally(() => { if (active) setRequestsLoading(false); });
    return () => { active = false; };
  }, [backendConfigured, hasAccount]);

  const handlePrivacyRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!backendConfigured) { setRequestMessage('Privacy requests are unavailable. Nothing has been submitted.'); return; }
    if (!hasAccount) { onRequireSignIn(); return; }
    const details = requestDetails.trim();
    const fingerprint = JSON.stringify({ requestType, details });
    if (!requestRef.current || requestRef.current.fingerprint !== fingerprint) {
      requestRef.current = { fingerprint, key: crypto.randomUUID() };
    }
    setRequestBusy(true);
    setRequestMessage('');
    try {
      const result = await submitPrivacyRequest({ requestType, details }, requestRef.current.key);
      requestRef.current = null;
      setRequestDetails('');
      setRequestMessage(`Your ${result.request_type} request was recorded as received on ${new Date(result.created_at).toLocaleString()}. This creates a tracked request; it does not automatically export data, correct records or delete an account.`);
      try { setRequests(await fetchMyPrivacyRequests()); }
      catch { setRequestMessage((current) => `${current} The status list could not refresh, but the server confirmed the submission.`); }
    } catch (error) {
      setRequestMessage(error instanceof Error ? error.message : 'The privacy request could not be completed. Retry without changing the form to reuse its safe request key.');
    } finally { setRequestBusy(false); }
  };

  const statusLabel = (status: PrivacyRequest['status']) => ({ received: 'Received', reviewing: 'Under review', completed: 'Completed', declined_with_reason: 'Declined with reason' } satisfies Record<PrivacyRequest['status'], string>)[status];
  return <><div className="privacy-hero"><div className="privacy-hero-icon"><LockKeyhole size={25} /></div><div><div className="eyebrow">PRIVACY & ACCOUNT CONTROLS</div><h2>Privacy and account settings</h2><p>{backendConfigured ? 'Manage your contact-sharing permissions and submit privacy requests.' : 'Online privacy services are unavailable. No request will be sent.'}</p></div></div>
    <ScreenshotSettings/>
    <section className="panel privacy-request-panel"><div className="section-title-line"><div><div className="eyebrow">YOUR PRIVACY RIGHTS</div><h2>Submit a privacy request</h2><p className="section-intro">Request access, correction or deletion of your information.</p></div></div>
      {!backendConfigured ? <div className="launch-blocker-note"><Info size={16}/><p>Privacy requests are currently unavailable. Please try again later.</p></div>
        : !hasAccount ? <div className="launch-blocker-note"><Info size={16}/><p>Sign in to create or view your own privacy requests. <button type="button" className="text-button" onClick={onRequireSignIn}>Sign in</button></p></div>
        : <form className="privacy-request-form" onSubmit={(event) => void handlePrivacyRequest(event)}><div className="input-group"><label htmlFor="privacy-request-type">Request type</label><select id="privacy-request-type" value={requestType} onChange={(event) => { setRequestType(event.target.value as PrivacyRequestType); requestRef.current = null; }} disabled={requestBusy}><option value="access">Access my information</option><option value="correction">Correct my information</option><option value="deletion">Request deletion</option></select></div><div className="input-group"><label htmlFor="privacy-request-details">Additional details {requestType === 'correction' ? '(required)' : '(optional)'}</label><textarea id="privacy-request-details" rows={3} maxLength={2000} required={requestType === 'correction'} value={requestDetails} onChange={(event) => { setRequestDetails(event.target.value); requestRef.current = null; }} disabled={requestBusy} placeholder={requestType === 'correction' ? 'Describe what needs correction, without adding unrelated sensitive information.' : requestType === 'deletion' ? 'Optional context for the operator reviewing the deletion request.' : 'Optional scope or date range to help locate your information.'} /><small>Do not include passwords, full payment credentials, identity documents or unrelated sensitive data. Maximum 2,000 characters.</small></div>{requestType === 'deletion' && <div className="launch-blocker-note"><Info size={16}/><p>This submits a deletion request; it does not automatically delete your account or override lawful retention exceptions. A responsible operator must review and act on the request.</p></div>}<button className="primary-button" type="submit" disabled={requestBusy || (requestType === 'correction' && requestDetails.trim().length < 5)}>{requestBusy ? 'Submitting securely…' : 'Submit privacy request'} <ArrowRight size={15}/></button></form>}
      {requestMessage && <p className="auth-message" role="status">{requestMessage}</p>}
      {backendConfigured && hasAccount && <div className="privacy-request-history"><div className="section-title-line"><div><h3>Your recent requests</h3><p className="section-intro">Visible only to your signed-in account. Submission does not mean the request has been fulfilled.</p></div><button type="button" className="outline-button" onClick={() => { setRequestsLoading(true); void fetchMyPrivacyRequests().then(setRequests).catch((error) => setRequestMessage(error instanceof Error ? error.message : 'Your requests could not be refreshed.')).finally(() => setRequestsLoading(false)); }} disabled={requestsLoading}>{requestsLoading ? 'Refreshing…' : 'Refresh'} <Activity size={14}/></button></div>{requestsLoading ? <p className="report-helper" role="status">Loading your request history…</p> : requests.length === 0 ? <div className="empty-state compact-empty"><h3>No privacy requests yet</h3><p>Submitted requests will appear here after the backend confirms them.</p></div> : <div className="privacy-request-list">{requests.map((request) => <article className="privacy-request-item" key={request.id}><div><b>{request.request_type === 'access' ? 'Access request' : request.request_type === 'correction' ? 'Correction request' : 'Deletion request'}</b><small>Submitted {new Date(request.created_at).toLocaleString()}</small></div><span className={`privacy-request-status status-${request.status}`}>{statusLabel(request.status)}</span>{request.details && <p>{request.details}</p>}</article>)}</div>}</div>}
    </section>
    <section className="panel privacy-actions-panel"><div className="privacy-action-copy"><h3>Account and support</h3><p>Access, correction and deletion requests require review. Sending a request does not complete the requested action.</p></div><div className="privacy-action-buttons"><button type="button" className="outline-button" onClick={() => window.print()}>Print this overview <FileText size={14} /></button><button type="button" className="primary-button" onClick={onBack}>Back to home <ArrowRight size={14} /></button></div></section></>;
}

function AccountScreen({ user, busy, message, onSignOut, onExplore }: { user: User; busy: boolean; message: string; onSignOut: () => void; onExplore: () => void }) {
  return <section className="panel account-panel"><h2>Account overview</h2><div className="signed-in-card"><span className="account-avatar">{user.email?.slice(0,1).toUpperCase()??'U'}</span><div><b>{user.email??'Your account'}</b><details><summary>Account ID</summary><small>{user.id}</small></details></div></div><div className="review-actions"><button type="button" className="outline-button" onClick={onSignOut} disabled={busy}>{busy?'Signing out…':'Sign out'}</button><button type="button" className="primary-button" onClick={onExplore}>Go to home <ArrowRight size={15}/></button></div>{message&&<p role="status">{message}</p>}</section>;
}


export default App;
