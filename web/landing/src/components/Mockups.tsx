import type { ReactNode } from 'react';
import {
  ArrowRight, Award, Bell, BookOpen, Bookmark, Briefcase, Check, ChevronRight, Eye, EyeOff,
  Flag, GraduationCap, HandCoins, Heart, Home, Info, LockKeyhole, MapPin, Maximize2,
  MessageCircle, Newspaper, Search, Send, Share2, ShieldCheck, Store, UserRound, UsersRound, Wallet,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from './Brand';

function MockStatusBar() {
  return (
    <div className="m-statusbar">
      <span>9:41</span>
      <span className="m-status-icons"><i /><i /><i /></span>
    </div>
  );
}

function MockTopbar({ initials = 'AO' }: { initials?: string }) {
  return (
    <div className="m-topbar">
      <div className="m-brand">
        <BrandMark className="m-brandmark" />
        <span className="m-brand-name">Project <strong>Signal</strong></span>
      </div>
      <div className="m-topbar-actions">
        <Bell size={13} aria-hidden="true" />
        <span className="m-avatar">{initials}</span>
      </div>
    </div>
  );
}

function MockBottomNav({ active = 'Home' }: { active?: 'Home' | 'Social' | 'Services' | 'Communities' }) {
  const items: Array<[LucideIcon, string]> = [[Home, 'Home'], [UserRound, 'Social'], [Store, 'Services'], [UsersRound, 'Communities']];
  return (
    <div className="m-bottom-nav">
      {items.map(([Icon, label]) => (
        <span className={`m-nav-item${active === label ? ' is-active' : ''}`} key={label}>
          <Icon size={12} aria-hidden="true" />
          <small>{label}</small>
        </span>
      ))}
    </div>
  );
}

function VerifiedBadge({ children = 'Verified student' }: { children?: ReactNode }) {
  return <span className="m-badge m-badge--mint"><ShieldCheck size={9} aria-hidden="true" />{children}</span>;
}

function PostPhotoArt() {
  return (
    <svg className="m-photo-art" viewBox="0 0 320 170" role="presentation">
      <rect className="m-art-bg" width="320" height="170" rx="12" />
      <circle className="m-art-sun" cx="264" cy="34" r="20" />
      <path className="m-art-stripe" d="M-10 142 C70 112 118 122 180 110 C236 99 278 92 330 68" />
      <path className="m-art-stripe m-art-stripe--thin" d="M-10 154 C74 126 130 132 192 120 C244 110 284 102 330 84" />
      <path className="m-art-dress" d="M82 180 C90 134 118 120 160 120 C202 120 230 134 238 180 Z" />
      <circle className="m-art-face" cx="160" cy="88" r="30" />
      <path className="m-art-wrap" d="M116 82 C124 42 190 28 216 66 C198 60 184 62 168 72 C150 84 134 92 116 82 Z" />
      <circle className="m-art-wrap-alt" cx="190" cy="40" r="15" />
      <circle className="m-art-gold" cx="133" cy="94" r="4" />
      <circle className="m-art-gold" cx="187" cy="94" r="4" />
      <path className="m-art-necklace" d="M146 132 C154 141 166 141 174 132" />
    </svg>
  );
}

export function HomeMockup() {
  const shortcuts: Array<{ icon: LucideIcon; label: string; text: string }> = [
    { icon: Store, label: 'Services', text: 'Find local providers' },
    { icon: UsersRound, label: 'Communities', text: 'Learn and connect' },
    { icon: Newspaper, label: 'News', text: 'Read reviewed stories' },
    { icon: HandCoins, label: 'Earn', text: 'Surveys and testing' },
  ];
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-home-hero">
          <span className="m-eyebrow">LOCAL SERVICES · COMMUNITIES · OPPORTUNITIES</span>
          <h4 className="m-heading">Find the help and opportunities you need.</h4>
          <p className="m-text">Local services, communities and opportunities in one place.</p>
          <div className="m-btn-row">
            <span className="m-btn">Explore opportunities <ArrowRight size={9} aria-hidden="true" /></span>
            <span className="m-btn m-btn-outline">Describe a need</span>
          </div>
        </div>
        <div className="m-shortcut-grid">
          {shortcuts.map(({ icon: ShortcutIcon, label, text }) => (
            <div className="m-shortcut" key={label}>
              <span className="m-shortcut-icon"><ShortcutIcon size={12} aria-hidden="true" /></span>
              <span><strong>{label}</strong><small>{text}</small></span>
            </div>
          ))}
        </div>
        <div className="m-section-head">
          <div><span className="m-eyebrow">DISCOVER NEAR YOU</span><strong>Recent services</strong></div>
          <span className="m-link">See all</span>
        </div>
        <div className="m-list-card">
          <span className="m-list-avatar">AB</span>
          <div><strong>Amaka Braids &amp; Wigs</strong><small>Hair &amp; beauty · Yaba</small></div>
        </div>
        <div className="m-list-card">
          <span className="m-list-avatar m-list-avatar--mint">CP</span>
          <div><strong>Chidi Phone Repair</strong><small>Phone repair · Ikeja</small></div>
        </div>
        <div className="m-section-head">
          <div><span className="m-eyebrow">EDITORIAL UPDATES</span><strong>Latest news</strong></div>
        </div>
        <div className="m-list-card">
          <span className="m-list-avatar m-list-avatar--orange"><Newspaper size={11} aria-hidden="true" /></span>
          <div><strong>Campus services fair returns to LASU</strong><small>Student news · Reviewed</small></div>
        </div>
        <div className="m-utility-row">
          <span>My services</span><span>Sponsor Portal</span><span>Trust &amp; safety</span>
        </div>
      </div>
      <MockBottomNav active="Home" />
    </div>
  );
}

export function ServicesMarketsMockup() {
  const categories = ['Barbers', 'Hairdressers', 'Wig sellers', 'Phone repair', 'Plumbers', 'Electricians', 'Vulcanizers', 'Dispatch riders', 'Gadgets & electronics'];
  const providers = [
    { initials: 'AB', name: 'Amaka Braids & Wigs', meta: 'Hairdresser · Wig seller · Yaba', note: 'Reviewed listing', tone: '' },
    { initials: 'CP', name: 'Chidi Phone Repair', meta: 'Phone repair · Gadgets · Ikeja', note: 'Reviewed listing', tone: 'm-list-avatar--mint' },
    { initials: 'TE', name: 'Tunde Electricals', meta: 'Electrician · Surulere', note: 'Reviewed listing', tone: 'm-list-avatar--orange' },
  ];
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">LOCAL SERVICES</span>
          <h4 className="m-heading">Local services</h4>
          <p className="m-text">Find approved providers near you.</p>
        </div>
        <div className="m-search"><Search size={11} aria-hidden="true" /><span>Search services near you</span></div>
        <div className="m-location"><MapPin size={10} aria-hidden="true" /> Yaba, Lagos</div>
        <div className="m-chip-cloud">
          {categories.map((category) => <span className="m-chip" key={category}>{category}</span>)}
        </div>
        <div className="m-section-head">
          <div><span className="m-eyebrow">PROVIDERS</span><strong>Services near you</strong></div>
        </div>
        <div className="m-stack">
          {providers.map((provider) => (
            <div className="m-list-card" key={provider.name}>
              <span className={`m-list-avatar ${provider.tone}`}>{provider.initials}</span>
              <div><strong>{provider.name}</strong><small>{provider.meta}</small><span className="m-inline-badge"><ShieldCheck size={8} aria-hidden="true" />{provider.note}</span></div>
            </div>
          ))}
        </div>
      </div>
      <MockBottomNav active="Services" />
    </div>
  );
}

export function StudentCommunityMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar initials="TA" />
      <div className="m-body">
        <div className="m-group-head">
          <span className="m-group-icon">LS</span>
          <div><strong>LASU Students</strong><small>Student community · Ojo, Lagos</small><VerifiedBadge /></div>
        </div>
        <div className="m-post-card">
          <div className="m-post-head"><span className="m-avatar">TA</span><div><strong>Tola A.</strong><small>Verified student · 12m</small></div></div>
          <p className="m-post-text">Does anyone know a hairdresser and a pedicurist around Ojo campus? I have a wedding on Saturday.</p>
          <span className="m-chip m-chip--active">Campus services question</span>
        </div>
        <div className="m-post-card m-post-card--reply">
          <div className="m-post-head"><span className="m-avatar m-avatar--mint">IN</span><div><strong>Ifeoma N.</strong><small>Verified student · 8m</small></div></div>
          <p className="m-post-text">I use Blessing at Ojo Market for hair and pedicure. I can share her contact if she agrees.</p>
          <div className="m-consent-line"><LockKeyhole size={9} aria-hidden="true" /> Contact shared only after both people consent</div>
        </div>
        <div className="m-chat-card">
          <div><strong>Direct chat</strong><small>Consent-gated · opens after approval</small></div>
          <span className="m-btn m-btn-small"><Send size={9} aria-hidden="true" /> Request chat</span>
        </div>
      </div>
      <MockBottomNav active="Communities" />
    </div>
  );
}

export function CommunitiesMockup() {
  const groups = [
    { mark: 'LS', name: 'LASU Students', meta: 'Student community · Ojo', badge: 'Verified students', tone: '' },
    { mark: 'FB', name: 'Frontend & Backend Builders', meta: 'Technology · after school', badge: 'Occupation verified', tone: 'm-group-icon--orange' },
    { mark: 'LA', name: 'Lagos Artisans', meta: 'Trades & services', badge: 'Occupation verified', tone: 'm-group-icon--mint' },
    { mark: 'CS', name: 'Campus Services', meta: 'Hairdressers, pedicurists, repairs', badge: 'Student community', tone: 'm-group-icon--cream' },
  ];
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">COMMUNITIES</span>
          <h4 className="m-heading">Learn and connect</h4>
          <p className="m-text">Student, campus and occupation-verified groups.</p>
        </div>
        <div className="m-tabs"><span className="is-active">All</span><span>Students</span><span>Occupations</span><span>Campus</span></div>
        <div className="m-stack">
          {groups.map((group) => (
            <div className="m-list-card" key={group.name}>
              <span className={`m-group-icon ${group.tone}`}>{group.mark}</span>
              <div><strong>{group.name}</strong><small>{group.meta}</small><span className="m-inline-badge"><ShieldCheck size={8} aria-hidden="true" />{group.badge}</span></div>
            </div>
          ))}
        </div>
        <div className="m-note"><UsersRound size={10} aria-hidden="true" /> Organized by community taxonomy, with moderation for posts and members.</div>
      </div>
      <MockBottomNav active="Communities" />
    </div>
  );
}

export function CareerLinkupMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar initials="CO" />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">AFTER SCHOOL OPPORTUNITIES</span>
          <h4 className="m-heading">Career &amp; Link-Up</h4>
          <p className="m-text">Find a collaborator, an internship or an early-career role.</p>
        </div>
        <div className="m-post-card">
          <div className="m-post-head"><span className="m-avatar">CO</span><div><strong>Chinedu O.</strong><small>Frontend developer · Lagos</small></div></div>
          <p className="m-post-text">I&apos;m building a small booking app and looking for a backend developer to partner with.</p>
          <span className="m-chip m-chip--active">Looking for: Backend developer</span>
        </div>
        <div className="m-post-card m-post-card--reply">
          <div className="m-post-head"><span className="m-avatar m-avatar--mint">AB</span><div><strong>Aisha B.</strong><small>Backend developer · Abuja</small></div></div>
          <p className="m-post-text">I can help with the API and database. Happy to start with a small scope.</p>
          <div className="m-consent-line"><LockKeyhole size={9} aria-hidden="true" /> Consent-gated chat <span className="m-btn m-btn-small">Start chat</span></div>
        </div>
        <div className="m-card m-card--recruiter">
          <div className="m-post-head"><span className="m-shortcut-icon"><Briefcase size={12} aria-hidden="true" /></span><div><strong>Recruiters &amp; company owners</strong><small>Review profiles and select candidates</small></div></div>
          <div className="m-btn-row"><span className="m-btn m-btn-small">Candidate search</span><span className="m-btn m-btn-outline m-btn-small">Shortlist</span></div>
        </div>
      </div>
      <MockBottomNav active="Communities" />
    </div>
  );
}

export function SocialFeedMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">SOCIAL</span>
          <h4 className="m-heading">Social feed</h4>
          <p className="m-text">Posts from people and businesses you follow.</p>
        </div>
        <div className="m-post-card">
          <div className="m-post-head"><span className="m-avatar">AO</span><div><strong>Amaka Obi</strong><small>Yaba, Lagos · 2h</small></div><span className="m-more">···</span></div>
          <p className="m-post-text">My braids and wig stall is open this weekend. Here is a look at the new styles.</p>
          <div className="m-photo-wrap">
            <PostPhotoArt />
            <span className="m-photo-pill"><Maximize2 size={9} aria-hidden="true" /> Photo viewer</span>
          </div>
          <div className="m-actions">
            <span><Heart size={10} aria-hidden="true" />Like</span>
            <span><MessageCircle size={10} aria-hidden="true" />Comment</span>
            <span><Share2 size={10} aria-hidden="true" />Share</span>
            <span><Bookmark size={10} aria-hidden="true" />Save</span>
            <span><Flag size={10} aria-hidden="true" />Report</span>
          </div>
        </div>
        <div className="m-comment-preview"><strong>Tolu</strong> The consent-gated chat made it easy to ask about prices.</div>
      </div>
      <MockBottomNav active="Social" />
    </div>
  );
}

export function NewsMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar initials="AO" />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">NEWS AND UPDATES</span>
          <h4 className="m-heading">Verified news</h4>
          <p className="m-text">Students see student and regular news in one feed.</p>
        </div>
        <div className="m-tabs"><span className="is-active">Student</span><span>Regular</span><span className="m-tab-note">Student + Regular</span></div>
        <div className="m-post-card">
          <div className="m-inline-row"><span className="m-badge m-badge--mint"><ShieldCheck size={9} aria-hidden="true" />Reviewed</span><span className="m-chip">Student news</span></div>
          <strong className="m-article-title">Campus services fair returns to LASU</strong>
          <p className="m-post-text">Verified student reporters checked the dates and venue before publication.</p>
        </div>
        <div className="m-post-card">
          <div className="m-inline-row"><span className="m-badge m-badge--mint"><ShieldCheck size={9} aria-hidden="true" />Reviewed</span><span className="m-chip">Regular news</span></div>
          <strong className="m-article-title">Lagos market traders agree new waste collection days</strong>
          <p className="m-post-text">Reviewed with the traders&apos; association before publishing.</p>
        </div>
        <div className="m-callout">
          <div className="m-consent-line"><Newspaper size={10} aria-hidden="true" /> <strong>Reporters group</strong></div>
          <p>Only verified reporters can submit stories for review. Every submission goes to an editor before it is published.</p>
        </div>
      </div>
      <MockBottomNav active="Services" />
    </div>
  );
}

export function SponsorPortalMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">SPONSOR PORTAL</span>
          <h4 className="m-heading">Sponsor Portal</h4>
          <p className="m-text">Support verified student and community needs directly.</p>
        </div>
        <div className="m-benefactors">
          <span>Companies</span><span>Churches</span><span>Mosques</span><span>Traditional rulers / Oba</span><span>International sponsors</span>
        </div>
        <div className="m-showcase-card">
          <div className="m-inline-row"><span className="m-badge m-badge--forest"><ShieldCheck size={9} aria-hidden="true" />Fulfilled · Reviewed</span></div>
          <strong className="m-showcase-title">Goke Enterprises sponsored 30 textbooks for LASU students · Worth ₦70,000</strong>
          <p className="m-post-text">Lagos State University · Books and supplies</p>
          <div className="m-showcase-meta"><GraduationCap size={11} aria-hidden="true" /> Published after review</div>
        </div>
        <div className="m-list-card">
          <span className="m-list-avatar m-list-avatar--orange"><ShieldCheck size={11} aria-hidden="true" /></span>
          <div><strong>Every contribution is checked</strong><small>Item, quantity, school and value are reviewed first.</small></div>
        </div>
        <span className="m-btn m-btn-full">Submit a sponsorship <ArrowRight size={9} aria-hidden="true" /></span>
      </div>
      <MockBottomNav active="Services" />
    </div>
  );
}

export function EarnCryptoMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">EARN HUB · CRYPTO EARN</span>
          <h4 className="m-heading">Earn &amp; Crypto Earn</h4>
          <p className="m-text">Paid surveys, micro-tasks, lessons and official crypto campaigns.</p>
        </div>
        <div className="m-tabs"><span className="is-active">Earn hub</span><span>Crypto Earn</span></div>
        <div className="m-earn-grid">
          <div className="m-earn-card"><HandCoins size={14} aria-hidden="true" /><strong>Paid surveys</strong><small>Short surveys from verified campaigns</small></div>
          <div className="m-earn-card"><BookOpen size={14} aria-hidden="true" /><strong>Learn-to-earn</strong><small>Lessons and short quizzes on crypto safety</small></div>
          <div className="m-earn-card m-earn-card--wide"><Check size={14} aria-hidden="true" /><strong>Micro-tasks</strong><small>Small tasks reviewed before any payout</small></div>
        </div>
        <div className="m-crypto-card">
          <div className="m-inline-row"><span className="m-badge m-badge--forest"><Wallet size={9} aria-hidden="true" />Non-custodial wallet</span></div>
          <strong className="m-article-title">Official crypto campaigns</strong>
          <ul className="m-list-checks">
            <li><Check size={9} aria-hidden="true" /> Flexible third-party variable APY</li>
            <li><Check size={9} aria-hidden="true" /> No guaranteed returns</li>
            <li><Check size={9} aria-hidden="true" /> You keep control of your wallet</li>
          </ul>
        </div>
      </div>
      <MockBottomNav active="Services" />
    </div>
  );
}

export function BillingMockup() {
  const tiers = [
    ['Basic', 'Free', 'Core access at no cost'],
    ['Plus', 'Price pending', 'Optional'],
    ['Premium', 'Price pending', 'Optional'],
  ];
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">ACCOUNT</span>
          <h4 className="m-heading">Plan &amp; Billing</h4>
          <p className="m-text">Transparent, optional plans.</p>
        </div>
        <div className="m-banner"><Info size={10} aria-hidden="true" /> Payment setup in progress. Purchases are not active yet.</div>
        <div className="m-plan-current">
          <span className="m-eyebrow">YOUR PLAN</span>
          <strong>Basic Free</strong>
          <small>Core access at no cost.</small>
        </div>
        <div className="m-stack">
          {tiers.map(([name, price, meta]) => (
            <div className="m-plan-row" key={name}>
              <div><strong>{name}</strong><small>{meta}</small></div>
              <span>{price}</span>
            </div>
          ))}
        </div>
        <div className="m-note"><LockKeyhole size={10} aria-hidden="true" /> Prices and inclusions appear before any purchase when payments are live.</div>
      </div>
    </div>
  );
}

export function SplashMockup() {
  return (
    <div className="m-app m-app--splash">
      <MockStatusBar />
      <div className="m-splash-body">
        <BrandMark className="m-splash-mark" />
        <span className="m-splash-kicker">WELCOME TO</span>
        <strong className="m-splash-name">Project Signal</strong>
        <p>Find your next opportunity.</p>
        <span className="m-splash-progress"><i /></span>
        <small className="m-splash-small">Getting things ready</small>
      </div>
      <div className="m-splash-foot">Services <b>·</b> Communities <b>·</b> Opportunities</div>
    </div>
  );
}

export function SettingsNotificationsMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">SETTINGS</span>
          <h4 className="m-heading">Account &amp; controls</h4>
          <p className="m-text">Notifications, privacy and screen protection.</p>
        </div>
        <div className="m-settings-card">
          <div className="m-setting-row"><span className="m-setting-icon"><Bell size={12} aria-hidden="true" /></span><div><strong>Notifications</strong><small>Account updates and messages</small></div><span className="m-switch is-on" /></div>
          <div className="m-setting-row"><span className="m-setting-icon"><ShieldCheck size={12} aria-hidden="true" /></span><div><strong>Screenshot protection</strong><small>Blocks captures on supported Android devices</small></div><span className="m-switch is-on" /></div>
          <div className="m-setting-row"><span className="m-setting-icon"><LockKeyhole size={12} aria-hidden="true" /></span><div><strong>Privacy &amp; account controls</strong><small>Contact consent and profile visibility</small></div><ChevronRight size={12} aria-hidden="true" /></div>
        </div>
        <div className="m-section-head"><div><span className="m-eyebrow">NOTIFICATION CATEGORIES</span><strong>Choose what reaches you</strong></div></div>
        <div className="m-settings-card">
          <div className="m-setting-row"><div><strong>Account updates</strong><small>Verification and listing review</small></div><span className="m-switch is-on" /></div>
          <div className="m-setting-row"><div><strong>Messages</strong><small>Chat requests and replies</small></div><span className="m-switch is-on" /></div>
          <div className="m-setting-row"><div><strong>Community activity</strong><small>Posts and replies in your groups</small></div><span className="m-switch" /></div>
        </div>
      </div>
    </div>
  );
}

export function EditProfileMockup() {
  return (
    <div className="m-app">
      <MockStatusBar />
      <MockTopbar />
      <div className="m-body">
        <div className="m-page-head">
          <span className="m-eyebrow">PROFILE</span>
          <h4 className="m-heading">Edit profile</h4>
        </div>
        <div className="m-profile-card">
          <span className="m-profile-avatar">AO</span>
          <div><strong>Amaka Obi</strong><small>Yaba, Lagos</small><span className="m-badge m-badge--orange"><Award size={9} aria-hidden="true" />Early Supporter</span></div>
        </div>
        <div className="m-field"><span>About</span><p>Braids, wigs and hair styling in Yaba.</p><Eye size={11} aria-hidden="true" /></div>
        <div className="m-field"><span>City / Area</span><p>Yaba</p><Eye size={11} aria-hidden="true" /></div>
        <div className="m-field"><span>State</span><p>Lagos</p><EyeOff size={11} aria-hidden="true" /></div>
        <div className="m-field"><span>School attended</span><p>LASU</p><EyeOff size={11} aria-hidden="true" /></div>
        <span className="m-btn m-btn-full">Save profile</span>
      </div>
    </div>
  );
}
