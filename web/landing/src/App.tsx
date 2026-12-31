import { useEffect, useState } from 'react';
import {
  ArrowRight, BadgeCheck, Briefcase, Check, GraduationCap, HandCoins, LockKeyhole,
  MapPin, Menu, Newspaper, ShieldCheck, Store, UsersRound, Wrench, X,
} from 'lucide-react';
import { BrandLockup } from './components/Brand';
import DeviceFrame from './components/DeviceFrame';
import {
  BillingMockup, CareerLinkupMockup, CommunitiesMockup, EarnCryptoMockup, EditProfileMockup,
  HomeMockup, NewsMockup, ServicesMarketsMockup, SettingsNotificationsMockup, SocialFeedMockup,
  SplashMockup, SponsorPortalMockup, StudentCommunityMockup,
} from './components/Mockups';
import WaitlistForm from './components/WaitlistForm';

const navLinks = [
  { href: '#about', label: 'About' },
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#trust', label: 'Trust' },
  { href: '#sponsor', label: 'Sponsor' },
];

const brandCopy = {
  motto: 'Awaken. Arise. Impact.',
  meaning: 'Project Goke takes its name from the Yoruba word Gòkè / Gọ́kẹ́, meaning to rise, ascend, and increase. It reflects our aim: to awaken hope, help people arise, and make an impact across Nigeria and Africa.',
  aim: 'To awaken hope, connect people and students with real opportunities, and help them arise and make an impact.',
};

const serviceCategories = [
  'Barbers', 'Hairdressers', 'Wig sellers', 'Phone repair', 'Plumbers', 'Electricians',
  'Vulcanizers', 'Dispatch riders', 'Gadget & electronics sellers',
];

const howItWorks = [
  {
    title: 'Choose your role',
    text: 'Pick the account type that fits you: student, regular member, service provider, news reporter or sponsor.',
  },
  {
    title: 'Get verified',
    text: 'Verify your identity, studies or work. Only trained reviewers can see your documents.',
  },
  {
    title: 'Connect and join in',
    text: 'Offer services, join verified communities, ask for local help, read reviewed news or submit a story if you are a verified reporter.',
  },
  {
    title: 'Earn, promote or sponsor',
    text: 'Take paid surveys and micro-tasks, promote your business only if you choose to, or sponsor verified student needs.',
  },
];

const trustPoints = [
  {
    icon: LockKeyhole,
    title: 'Private verification evidence',
    text: 'Verification documents are reviewed by trained staff in private.',
  },
  {
    icon: ShieldCheck,
    title: 'Consent-gated contact',
    text: 'Phone numbers and direct chat open only after both people approve. You decide who can reach you.',
  },
  {
    icon: MapPin,
    title: 'City or area only',
    text: 'Profiles show your city or area, not your street or exact location, so local help stays useful without exposing your address.',
  },
  {
    icon: UsersRound,
    title: 'Organised communities',
    text: 'A Nigerian community taxonomy keeps groups tidy, with occupation-verified groups and moderation for posts and members.',
  },
  {
    icon: HandCoins,
    title: 'Honest crypto limits',
    text: 'Crypto Earn is non-custodial with flexible third-party variable APY. There are no guaranteed returns and you keep control of your wallet.',
  },
  {
    icon: BadgeCheck,
    title: 'Screenshot protection toggle',
    text: 'Turn on screenshot protection on supported Android phones when you want extra privacy for sensitive screens.',
  },
  {
    icon: Store,
    title: 'Private account reviews',
    text: 'Only authorised reviewers can see waitlist details and manage invitations.',
  },
];

const roleCards = [
  {
    icon: GraduationCap,
    title: 'Students',
    points: [
      'Verify your student status',
      'Join campus communities and ask for local services',
      'Read student and regular reviewed news',
      'Use learn-to-earn lessons and paid surveys',
    ],
  },
  {
    icon: Wrench,
    title: 'Providers',
    points: [
      'List your trade or business by occupation',
      'Receive consent-gated chat requests',
      'Share updates in the social feed',
      'Promote your business only if you choose to',
    ],
  },
  {
    icon: Newspaper,
    title: 'Reporters',
    points: [
      'Verified reporters submit stories for review',
      'Editors check every story before publication',
      'Cover student and regular news desks',
      'Build a public record of reviewed reporting',
    ],
  },
  {
    icon: Briefcase,
    title: 'Sponsors',
    points: [
      'Companies, churches, mosques and traditional rulers',
      'International sponsors are welcome too',
      'Support verified student and community needs',
      'Review item, quantity, school and value before publication',
    ],
  },
];

function useScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') return undefined;
    root.classList.add('reveal-ready');
    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    items.forEach((item) => observer.observe(item));
    return () => {
      observer.disconnect();
      root.classList.remove('reveal-ready');
      items.forEach((item) => item.classList.remove('is-visible'));
    };
  }, []);
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  useScrollReveal();

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="landing" id="top">
      <header className="site-header">
        <div className="shell nav-shell">
          <a className="brand-link" href="#top" aria-label="Project Goke home" onClick={closeMenu}>
            <BrandLockup />
          </a>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
          <nav id="primary-navigation" className={`primary-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} onClick={closeMenu}>{link.label}</a>
            ))}
            <a className="button button-orange nav-cta" href="#waitlist" onClick={closeMenu}>Join the waitlist</a>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className="hero" aria-labelledby="hero-title">
          <div className="shell hero-grid">
            <div className="hero-copy" data-reveal>
              <span className="eyebrow eyebrow--mint">EARLY ACCESS · NIGERIA AND AFRICA</span>
              <h1 id="hero-title">Find the help, people and opportunities around you.</h1>
              <p className="hero-lead">
                Project Goke brings local services, verified student and occupation communities, reviewed news,
                career link-ups, a Sponsor Portal and an Earn hub into one Android app.
              </p>
              <div className="hero-actions">
                <a className="button button-orange" href="#waitlist">
                  Join the early access waitlist <ArrowRight size={18} aria-hidden="true" />
                </a>
                <a className="button button-ghost" href="#how-it-works">See how it works</a>
              </div>
              <p className="hero-note">
                <ShieldCheck size={16} aria-hidden="true" />
                Private verification review · Consent-gated contact · No guaranteed crypto returns
              </p>
            </div>

            <div className="hero-visual" data-reveal>
              <div className="hero-phone">
                <DeviceFrame name="home" size="hero" label="Project Goke Home screen showing local services, communities, reviewed news and the Earn hub.">
                  <HomeMockup />
                </DeviceFrame>
              </div>
              <div className="floating-card floating-card--sponsor">
                <span className="floating-tag">SPONSOR EXAMPLE</span>
                <strong>Goke Enterprises sponsored 30 textbooks for LASU students · Worth ₦70,000</strong>
                <small>Published after review</small>
              </div>
              <div className="floating-card floating-card--student">
                <GraduationCap size={18} aria-hidden="true" />
                <span><strong>LASU Students</strong><small>Verified student community</small></span>
              </div>
            </div>
          </div>
        </section>

        <section className="section mission" id="about" aria-labelledby="about-title">
          <div className="shell mission-grid">
            <div className="mission-intro" data-reveal>
              <span className="eyebrow">ABOUT PROJECT GOKE</span>
              <h2 id="about-title">Our name and mission</h2>
              <p className="mission-motto">{brandCopy.motto}</p>
            </div>
            <div className="mission-card" data-reveal>
              <p className="mission-meaning">{brandCopy.meaning}</p>
              <div className="mission-aim">
                <span className="mission-label">Our aim</span>
                <p>{brandCopy.aim}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="section features" id="features" aria-labelledby="features-title">
          <div className="shell">
            <div className="section-head" data-reveal>
              <span className="eyebrow">FEATURES</span>
              <h2 id="features-title">Built for Nigeria and Africa</h2>
              <p>
                Everything in Project Goke starts from everyday Nigerian life: finding a trusted barber or
                vulcanizer, asking campus questions, finding a collaborator after school, or sponsoring students
                with proof of what was given.
              </p>
            </div>

            <div className="feature-stack">
              <article className="feature-row" id="services" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">HOME &amp; SERVICES / MARKETS</span>
                  <h3>Find trusted local help, from barbers to vulcanizers.</h3>
                  <p>
                    Search approved providers near you. Services and markets cover the trades people use every
                    week, with reviewed listings and city or area locations.
                  </p>
                  <ul className="chip-list" aria-label="Service categories">
                    {serviceCategories.map((category) => <li key={category} className="chip">{category}</li>)}
                  </ul>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="services-markets" label="Services and markets screen showing local provider categories and reviewed listings.">
                    <ServicesMarketsMockup />
                  </DeviceFrame>
                </div>
              </article>

              <article className="feature-row feature-row--reverse" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">STUDENT COMMUNITIES &amp; CAMPUS SERVICES</span>
                  <h3>Campus questions answered by verified students.</h3>
                  <p>
                    A student can ask for a hairdresser or pedicurist near campus, and a verified student can
                    reply with a recommendation. Contact details and direct chat open only after both people
                    consent, so sharing stays in your hands.
                  </p>
                  <ul className="check-list">
                    <li><Check size={17} aria-hidden="true" /> Verified student replies in campus communities</li>
                    <li><Check size={17} aria-hidden="true" /> Direct, consent-gated chat requests</li>
                    <li><Check size={17} aria-hidden="true" /> Campus services questions in one place</li>
                  </ul>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="student-community" label="Student community screen showing a campus services question, a verified student reply and a consent-gated chat request.">
                    <StudentCommunityMockup />
                  </DeviceFrame>
                </div>
              </article>

              <article className="feature-row" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">CAREER &amp; LINK-UP / AFTER SCHOOL OPPORTUNITIES</span>
                  <h3>Find the collaborator or first role after school.</h3>
                  <p>
                    A frontend developer looking for a mobile developer can post an after-school opportunity and
                    start a consent-gated chat. Recruiters and company owners can search profiles, shortlist and
                    select candidates directly.
                  </p>
                  <ul className="check-list">
                    <li><Check size={17} aria-hidden="true" /> Post what you are building or looking for</li>
                    <li><Check size={17} aria-hidden="true" /> Recruiters and company owners select candidates</li>
                  </ul>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="career-linkup" label="Career and Link-Up screen showing a frontend developer looking for a mobile developer and a recruiter candidate search card.">
                    <CareerLinkupMockup />
                  </DeviceFrame>
                </div>
              </article>

              <article className="feature-row feature-row--reverse" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">SOCIAL FEED</span>
                  <h3>Share updates with people and businesses you follow.</h3>
                  <p>
                    Post photos and updates from your stall, workplace or campus. Open any photo in the full photo
                    viewer, then like, comment, share or save. If something breaks the rules, report it and the
                    moderation team can act.
                  </p>
                  <ul className="check-list">
                    <li><Check size={17} aria-hidden="true" /> Posts, photos and a full photo viewer</li>
                    <li><Check size={17} aria-hidden="true" /> Like, comment, share, save and report</li>
                  </ul>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="social-feed" label="Social feed screen showing a post with a photo viewer badge and like, comment, share, save and report actions.">
                    <SocialFeedMockup />
                  </DeviceFrame>
                </div>
              </article>

              <article className="feature-row" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">VERIFIED NEWS / REPORTERS GROUP</span>
                  <h3>News that is checked before it reaches you.</h3>
                  <p>
                    Only verified reporters can submit stories to the Reporters group, and every submission is
                    reviewed by an editor before publication. Students see student and regular news side by side, so
                    campus updates and wider Nigerian news sit in one feed.
                  </p>
                  <ul className="check-list">
                    <li><Check size={17} aria-hidden="true" /> Only verified reporters submit stories for review</li>
                    <li><Check size={17} aria-hidden="true" /> Students see student and regular news</li>
                  </ul>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="news" label="Verified news screen showing reviewed student news, reviewed regular news and the Reporters group notice.">
                    <NewsMockup />
                  </DeviceFrame>
                </div>
              </article>

              <article className="feature-row feature-row--reverse feature-row--sponsor" id="sponsor" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">SPONSOR PORTAL</span>
                  <h3>Sponsor students with proof of what was given.</h3>
                  <p>
                    Companies, churches, mosques, traditional rulers and Obas, and international sponsors can
                    support verified student and community needs. Every contribution is checked for item, quantity,
                    school and value before it appears in the public showcase.
                  </p>
                  <blockquote className="sponsor-quote">
                    “Goke Enterprises sponsored 30 textbooks for LASU students · Worth ₦70,000”
                    <cite>Fulfilled · Reviewed · Lagos State University</cite>
                  </blockquote>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="sponsor-portal" label="Sponsor Portal screen showing sponsor groups and the reviewed Goke Enterprises textbook sponsorship for LASU students.">
                    <SponsorPortalMockup />
                  </DeviceFrame>
                </div>
              </article>

              <article className="feature-row" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">EARN HUB / CRYPTO EARN</span>
                  <h3>Small earning opportunities and honest crypto lessons.</h3>
                  <p>
                    Paid surveys, micro-tasks and learn-to-earn lessons sit in the Earn hub. Crypto Earn uses a
                    non-custodial wallet that you control, with flexible third-party variable APY. Returns are not
                    guaranteed and nothing here is investment advice.
                  </p>
                  <ul className="check-list">
                    <li><Check size={17} aria-hidden="true" /> Paid surveys and reviewed micro-tasks</li>
                    <li><Check size={17} aria-hidden="true" /> Learn-to-earn crypto safety lessons</li>
                    <li><Check size={17} aria-hidden="true" /> Non-custodial wallet · Flexible third-party variable APY · No guaranteed returns</li>
                  </ul>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="earn-crypto" label="Earn hub and Crypto Earn screen showing paid surveys, learn-to-earn, micro-tasks and non-custodial wallet limits.">
                    <EarnCryptoMockup />
                  </DeviceFrame>
                </div>
              </article>

              <article className="feature-row feature-row--reverse" data-reveal>
                <div className="feature-copy">
                  <span className="eyebrow">PLAN &amp; BILLING</span>
                  <h3>Start free. Upgrade only if you need more.</h3>
                  <p>
                    Basic is free and covers the core app. Plus and Premium are optional, transparent plans, with
                    prices and inclusions shown before any purchase once payments go live. Purchases are not active
                    yet.
                  </p>
                  <div className="plan-pills" aria-label="Plans">
                    <span className="plan-pill"><strong>Basic</strong> Free</span>
                    <span className="plan-pill"><strong>Plus</strong> Optional</span>
                    <span className="plan-pill"><strong>Premium</strong> Optional</span>
                  </div>
                </div>
                <div className="feature-media">
                  <DeviceFrame name="billing" label="Plan and Billing screen showing the free Basic plan with optional Plus and Premium tiers and a payment setup notice.">
                    <BillingMockup />
                  </DeviceFrame>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="section app-tour" aria-labelledby="tour-title">
          <div className="shell">
            <div className="section-head section-head--compact" data-reveal>
              <span className="eyebrow">MORE SCREENS</span>
              <h2 id="tour-title">A closer look across the app</h2>
              <p>Splash, communities, settings and your profile — shown with sample content from the real app design.</p>
            </div>
            <div className="tour-grid" data-reveal>
              <div className="tour-item">
                <DeviceFrame name="splash" size="rail" label="Project Goke splash screen."><SplashMockup /></DeviceFrame>
                <span className="tour-caption">Splash</span>
              </div>
              <div className="tour-item">
                <DeviceFrame name="communities" size="rail" label="Communities screen showing student, occupation-verified and campus groups."><CommunitiesMockup /></DeviceFrame>
                <span className="tour-caption">Communities</span>
              </div>
              <div className="tour-item">
                <DeviceFrame name="settings-notifications" size="rail" label="Settings screen showing notification categories, screenshot protection and privacy controls."><SettingsNotificationsMockup /></DeviceFrame>
                <span className="tour-caption">Settings &amp; notifications</span>
              </div>
              <div className="tour-item">
                <DeviceFrame name="edit-profile" size="rail" label="Edit profile screen showing city or area visibility controls and the Early Supporter badge."><EditProfileMockup /></DeviceFrame>
                <span className="tour-caption">Edit profile · Early Supporter badge</span>
              </div>
            </div>
            <p className="sample-note">Screens show sample names, services and locations to illustrate how Project Goke works.</p>
          </div>
        </section>

        <section className="section how" id="how-it-works" aria-labelledby="how-title">
          <div className="shell">
            <div className="section-head" data-reveal>
              <span className="eyebrow">HOW IT WORKS</span>
              <h2 id="how-title">From sign-up to your first connection</h2>
              <p>Four clear steps. Verification keeps trust high, and you stay in control of your contact details.</p>
            </div>
            <ol className="steps">
              {howItWorks.map((step, index) => (
                <li className="step-card" key={step.title} data-reveal>
                  <span className="step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section trust" id="trust" aria-labelledby="trust-title">
          <div className="shell">
            <div className="section-head section-head--light" data-reveal>
              <span className="eyebrow eyebrow--mint">TRUST &amp; SAFETY</span>
              <h2 id="trust-title">Built for trust and safety</h2>
              <p>Safety is designed into each feature, not added as an afterthought.</p>
            </div>
            <div className="trust-grid">
              {trustPoints.map((point) => {
                const Icon = point.icon;
                return (
                  <article className="trust-card" key={point.title} data-reveal>
                    <span className="trust-icon" aria-hidden="true"><Icon size={20} /></span>
                    <h3>{point.title}</h3>
                    <p>{point.text}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="section roles" aria-labelledby="roles-title">
          <div className="shell">
            <div className="section-head" data-reveal>
              <span className="eyebrow">WHO IT IS FOR</span>
              <h2 id="roles-title">What each role gets</h2>
              <p>Students, providers, reporters and sponsors each have a clear part to play.</p>
            </div>
            <div className="role-grid">
              {roleCards.map((role) => {
                const Icon = role.icon;
                return (
                  <article className="role-card" key={role.title} data-reveal>
                    <span className="role-icon" aria-hidden="true"><Icon size={22} /></span>
                    <h3>{role.title}</h3>
                    <ul>
                      {role.points.map((point) => <li key={point}>{point}</li>)}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="section waitlist-section" id="waitlist" aria-labelledby="waitlist-title">
          <div className="shell waitlist-layout">
            <div className="waitlist-copy" data-reveal>
              <span className="eyebrow">EARLY ACCESS</span>
              <h2 id="waitlist-title">Be among the first on Project Goke</h2>
              <p>
                Join the early access waitlist and we will send your invite by email when your batch opens. It takes
                less than a minute and no payment details are needed.
              </p>
              <div className="perk-card">
                <h3>Early Supporter thank-you perks</h3>
                <p className="perk-note">When you join with an invite code, your account can receive an Early Supporter thank-you package: Early Supporter badge on your profile, Priority verification, Optional Plus trial days, Limited boost credits. These are thank-you extras—not a guaranteed paid product, payout, or investment. Perks are added automatically to your account once your invite code is redeemed.</p>
              </div>
            </div>
            <div className="waitlist-form-wrap" data-reveal>
              <WaitlistForm />
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell footer-grid">
          <div className="footer-brand">
            <BrandLockup tone="light" />
            <p>Proudly Nigerian, Built for Africa</p>
            <p className="footer-note">
              Early access is not open to the public yet. Waitlist details are stored securely and used only for
              early access invitations.
            </p>
          </div>
          <div className="footer-col">
            <h2>Explore</h2>
            <a href="#about">About</a>
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#trust">Trust &amp; safety</a>
            <a href="#sponsor">Sponsor Portal</a>
            <a href="#waitlist">Waitlist</a>
          </div>
          <div className="footer-col">
            <h2>Legal &amp; help</h2>
            <a href="./legal/privacy.html">Privacy Policy</a>
            <a href="./legal/terms.html">Terms</a>
            <a href="./legal/contact.html">Contact</a>
          </div>
        </div>
        <div className="shell footer-bottom">
          <span>© 2026 Project Goke</span>
          <span>Nigeria · Africa · Early access</span>
        </div>
      </footer>
    </div>
  );
}
