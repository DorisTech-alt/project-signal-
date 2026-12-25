import PrivatePhoto from './PrivatePhoto';
import SponsoredFeedCard from './SponsoredFeedCard';
import { placeFeedAds, useFeedAds } from '../lib/feedAds';
import { uploadAppPhoto } from '../services/messagingApi';
import { fetchInstitutions, type Institution } from '../services/institutionApi';
import {
  createSponsorRequest, fetchSponsorShowcase, getSponsorWorkspace, saveSponsorProfile,
  sponsorBenefactorTypes, sponsorCurrencies, sponsorProfileCountries, sponsorSupportTypes,
  type SponsorBenefactorType, type SponsorCurrency, type SponsorProfile, type SponsorRequestStatus,
  type SponsorShowcaseItem, type SponsorSupportType, type SponsorWorkspace,
} from '../services/productApi';
import { supabase } from '../lib/supabase';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  ArrowRight, GraduationCap, Info, MapPin, RefreshCw, Search, ShieldCheck,
} from 'lucide-react';
import '../styles/sponsor.css';

export const nigerianStates = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Federal Capital Territory',
  'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers',
  'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
];

const sponsorVisuals = [
  { src: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85', alt: 'Students learning together in a classroom' },
  { src: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1200&q=85', alt: 'Graduates celebrating their studies' },
];

function sponsorVisual(id: string) {
  const seed = [...id].reduce((total, char) => total + char.charCodeAt(0), 0);
  return sponsorVisuals[seed % sponsorVisuals.length];
}

function SponsorCover({ id, description }: { id: string; description: string }) {
  const [failed, setFailed] = useState(false);
  const visual = sponsorVisual(id);
  return <span className={`community-cover-frame sponsor-cover ${failed ? 'is-fallback' : ''}`.trim()}
    role={failed ? 'img' : undefined} aria-label={failed ? `${visual.alt}. ${description}` : undefined}>
    <span className="community-cover-fallback" aria-hidden="true"><GraduationCap size={24}/></span>
    <img className={`community-cover-image${failed ? ' is-failed' : ''}`}
      src={visual.src} alt={`${visual.alt} — ${description}`} loading="lazy" onError={() => setFailed(true)}/>
  </span>;
}

const statusLabels: Record<SponsorRequestStatus, string> = {
  pending_review: 'Pending review',
  approved: 'Approved',
  fulfilled: 'Fulfilled',
  declined: 'Declined',
};

const formatAmount = (minorUnits: number, currency: string) => new Intl.NumberFormat('en-NG', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(minorUnits / 100);

const recipientCountries = [
  { value: 'Nigeria', label: 'Nigeria' },
  { value: 'Ghana', label: 'Ghana · Coming soon' },
  { value: 'Kenya', label: 'Kenya · Coming soon' },
  { value: 'South Africa', label: 'South Africa · Coming soon' },
];

export default function SponsorPortalScreen({ user, onAccount }: { user: User | null; onAccount: () => void }) {
  const [tab, setTab] = useState<'showcase' | 'workspace'>('showcase');
  const [offline, setOffline] = useState(!navigator.onLine);
  const [showcase, setShowcase] = useState<SponsorShowcaseItem[]>([]);
  const [showcaseLoading, setShowcaseLoading] = useState(true);
  const [showcaseError, setShowcaseError] = useState('');
  const [showcaseRevision, setShowcaseRevision] = useState(0);
  const [workspace, setWorkspace] = useState<SponsorWorkspace | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [institutionsError, setInstitutionsError] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  // Sponsored cards sit between reviewed contributions in the public showcase only.
  // The private sponsor workspace never shows ads.
  const showcaseAds = useFeedAds('sponsor', user, { enabled: tab === 'showcase', refreshKey: showcaseRevision });

  const [organisationName, setOrganisationName] = useState('');
  const [benefactorType, setBenefactorType] = useState<SponsorBenefactorType>('Company');
  const [titleRole, setTitleRole] = useState('');
  const [profileCountry, setProfileCountry] = useState('Nigeria');
  const [stateTown, setStateTown] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileMessage, setProfileMessage] = useState('');

  const [supportType, setSupportType] = useState<SponsorSupportType>('Textbooks');
  const [targetCountry, setTargetCountry] = useState('Nigeria');
  const [itemTitle, setItemTitle] = useState('');
  const [quantity, setQuantity] = useState('');
  const [institutionMode, setInstitutionMode] = useState<'directory' | 'manual'>('directory');
  const [institutionSearch, setInstitutionSearch] = useState('');
  const [institutionId, setInstitutionId] = useState('');
  const [manualInstitutionName, setManualInstitutionName] = useState('');
  const [stateName, setStateName] = useState('');
  const [currency, setCurrency] = useState<SponsorCurrency>('NGN');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestError, setRequestError] = useState('');

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setShowcase([]); setShowcaseLoading(false); setShowcaseError('');
      return () => { active = false; };
    }
    setShowcaseLoading(true); setShowcaseError('');
    void fetchSponsorShowcase()
      .then((items) => { if (active) setShowcase(items); })
      .catch((cause) => {
        if (active) setShowcaseError(!navigator.onLine
          ? 'You are offline. Connect to the internet to refresh contributions.'
          : cause instanceof Error ? cause.message : 'Contributions could not be loaded.');
      })
      .finally(() => { if (active) setShowcaseLoading(false); });
    return () => { active = false; };
  }, [showcaseRevision, user?.id]);

  const populateProfileForm = (profile: SponsorProfile) => {
    setOrganisationName(profile.organisation_name);
    setBenefactorType(profile.benefactor_type);
    setTitleRole(profile.title_role ?? '');
    setProfileCountry(profile.country || 'Nigeria');
    setStateTown(profile.state_town);
  };

  useEffect(() => {
    let active = true;
    if (!user || !supabase) {
      setWorkspace(null); setInstitutions([]); setWorkspaceLoading(false); setWorkspaceError(''); setInstitutionsError('');
      return () => { active = false; };
    }
    setWorkspaceLoading(true); setWorkspaceError(''); setInstitutionsError('');
    void Promise.allSettled([getSponsorWorkspace(), fetchInstitutions()]).then(([workspaceResult, institutionsResult]) => {
      if (!active) return;
      if (workspaceResult.status === 'fulfilled') {
        setWorkspace(workspaceResult.value);
        if (workspaceResult.value.profile) populateProfileForm(workspaceResult.value.profile);
      } else {
        setWorkspaceError(!navigator.onLine
          ? 'You are offline. Connect to the internet to open your sponsor space.'
          : workspaceResult.reason instanceof Error ? workspaceResult.reason.message : 'Your sponsor space could not be loaded.');
      }
      if (institutionsResult.status === 'fulfilled') setInstitutions(institutionsResult.value);
      else setInstitutionsError('The school directory could not be loaded. You can still enter a school name manually.');
    }).finally(() => { if (active) setWorkspaceLoading(false); });
    return () => { active = false; };
  }, [user?.id, workspaceRevision]);

  const showcaseStates = useMemo(() => [...new Set(showcase.map((item) => item.state_name))].sort(), [showcase]);
  const showcaseCategories = useMemo(() => [...new Set(showcase.map((item) => item.support_type))].sort(), [showcase]);
  const filteredShowcase = useMemo(() => {
    const query = schoolFilter.trim().toLocaleLowerCase();
    return showcase.filter((item) => {
      const matchesSchool = !query || `${item.institution_name} ${item.sponsor_name}`.toLocaleLowerCase().includes(query);
      const matchesState = stateFilter === 'all' || item.state_name === stateFilter;
      const matchesCategory = categoryFilter === 'all' || item.support_type === categoryFilter;
      return matchesSchool && matchesState && matchesCategory;
    });
  }, [showcase, schoolFilter, stateFilter, categoryFilter]);
  const clearFilters = () => { setSchoolFilter(''); setStateFilter('all'); setCategoryFilter('all'); };

  const matchingInstitutions = useMemo(() => {
    const query = institutionSearch.trim().toLocaleLowerCase();
    if (!query) return institutions;
    return institutions.filter((entry) => `${entry.name} ${entry.state_name ?? ''}`.toLocaleLowerCase().includes(query));
  }, [institutions, institutionSearch]);
  const displayedInstitutions = useMemo(() => {
    const selected = institutions.find((entry) => entry.id === institutionId);
    return selected && !matchingInstitutions.some((entry) => entry.id === selected.id)
      ? [selected, ...matchingInstitutions]
      : matchingInstitutions;
  }, [institutions, matchingInstitutions, institutionId]);

  const resetRequestForm = () => {
    setItemTitle(''); setQuantity(''); setInstitutionId(''); setManualInstitutionName('');
    setInstitutionSearch(''); setStateName(''); setSupportType('Textbooks'); setTargetCountry('Nigeria');
    setCurrency('NGN'); setAmount(''); setNote(''); setPhoto(null);
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) { onAccount(); return; }
    setProfileBusy(true); setProfileError(''); setProfileMessage('');
    try {
      const saved = await saveSponsorProfile({
        organisationName: organisationName.trim(),
        benefactorType,
        country: profileCountry.trim(),
        stateTown: stateTown.trim(),
        titleRole: titleRole.trim() || null,
      });
      setProfileMessage(`Sponsor profile saved for ${saved.organisation_name}.`);
      setEditingProfile(false);
      setWorkspaceRevision((value) => value + 1);
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : 'Your sponsor profile could not be saved.');
    } finally { setProfileBusy(false); }
  };

  const handleSubmitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) { onAccount(); return; }
    setRequestBusy(true); setRequestMessage(''); setRequestError('');
    try {
      let photoId: string | null = null;
      if (photo) {
        if (!supabase) throw new Error('Photo uploads are unavailable. Please try again later.');
        photoId = await uploadAppPhoto(photo, { purpose: 'sponsor' });
      }
      const result = await createSponsorRequest({
        itemTitle: itemTitle.trim(), quantity: quantity.trim(),
        institutionId: institutionMode === 'directory' ? institutionId || null : null,
        institutionName: institutionMode === 'manual' ? manualInstitutionName.trim() : null,
        stateName: stateName.trim(),
        supportType, targetCountry, currency, amount: amount.trim(),
        note: note.trim() || null, photoId,
      });
      setRequestMessage(result.message ?? 'Your contribution was sent for review.');
      resetRequestForm();
      setWorkspaceRevision((value) => value + 1);
      setShowcaseRevision((value) => value + 1);
    } catch (cause) {
      setRequestError(cause instanceof Error ? cause.message : 'Your contribution could not be submitted.');
    } finally { setRequestBusy(false); }
  };

  const selectedInstitution = institutions.find((entry) => entry.id === institutionId) ?? null;
  const profileDisabled = profileBusy || !workspace?.adultVerified;
  const requestDisabled = requestBusy || !workspace?.adultVerified || !workspace?.profile;

  return <div className="sponsor-shell">
    <div className="sponsor-topbar">
      <div className="sponsor-tabs" role="tablist" aria-label="Sponsor Portal sections">
        <button id="sponsor-tab-showcase" type="button" role="tab" aria-selected={tab === 'showcase'}
          aria-controls="sponsor-panel-showcase" onClick={() => setTab('showcase')}>Showcase</button>
        <button id="sponsor-tab-workspace" type="button" role="tab" aria-selected={tab === 'workspace'}
          aria-controls="sponsor-panel-workspace" onClick={() => setTab('workspace')}>My Sponsor Space</button>
      </div>
    </div>
    {offline && <div className="product-status-message error sponsor-offline" role="status"><Info size={15}/> You are offline. Published contributions may be out of date until you reconnect.</div>}

    {tab === 'showcase' ? (
      <section id="sponsor-panel-showcase" className="sponsor-panel" role="tabpanel" aria-labelledby="sponsor-tab-showcase">
        <div className="sponsor-panel-head">
          <div>
            <span className="eyebrow">SHOWCASE</span>
            <h2>Contributions</h2>
            <p>Reviewed contributions to Nigerian schools.</p>
          </div>
          <button type="button" className="icon-button" aria-label="Refresh contributions" title="Refresh contributions"
            disabled={showcaseLoading} onClick={() => setShowcaseRevision((value) => value + 1)}><RefreshCw size={17}/></button>
        </div>
        <div className="sponsor-country-tabs" role="tablist" aria-label="Country">
          <button type="button" role="tab" aria-selected="true">Nigeria</button>
          <button type="button" role="tab" aria-selected="false" disabled>Ghana · Coming soon</button>
          <button type="button" role="tab" aria-selected="false" disabled>Kenya · Coming soon</button>
          <button type="button" role="tab" aria-selected="false" disabled>South Africa · Coming soon</button>
        </div>
        <div className="sponsor-filters" role="search" aria-label="Filter contributions">
          <label className="sponsor-field sponsor-search-field">
            <span>School or sponsor</span>
            <span className="sponsor-input-shell">
              <Search size={16} aria-hidden="true"/>
              <input type="search" aria-label="Search by school or sponsor" placeholder="Search a school or sponsor"
                value={schoolFilter} onChange={(event) => setSchoolFilter(event.target.value)}/>
            </span>
          </label>
          <div className="sponsor-filter-pair">
            <label className="sponsor-field">
              <span>State</span>
              <select aria-label="Filter contributions by state" value={stateFilter} onChange={(event) => setStateFilter(event.target.value)}>
                <option value="all">All states</option>
                {showcaseStates.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
              </select>
            </label>
            <label className="sponsor-field">
              <span>Category</span>
              <select aria-label="Filter contributions by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="all">All categories</option>
                {showcaseCategories.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="filter-button sponsor-clear-button" onClick={clearFilters}
            disabled={!schoolFilter && stateFilter === 'all' && categoryFilter === 'all'}>Clear filters</button>
        </div>
        {!showcaseLoading && !showcaseError && showcase.length > 0 && (
          <p className="sponsor-count" role="status">Showing {filteredShowcase.length} of {showcase.length} contributions</p>
        )}
        {showcaseLoading ? <div className="product-empty sponsor-state" role="status">Loading contributions…</div>
          : showcaseError ? <div className="product-status-message error sponsor-state" role="alert">
            <span>Couldn't load contributions. Try again.</span>
            <button type="button" className="outline-button" onClick={() => setShowcaseRevision((value) => value + 1)}>Reload contributions</button>
          </div>
          : showcase.length === 0 ? <div className="empty-state compact-empty sponsor-state" role="status">
            <div className="empty-illustration"><GraduationCap size={23}/></div>
            <h3>No contributions yet.</h3><p>Approved contributions appear here after review.</p>
          </div>
          : filteredShowcase.length === 0 ? <div className="empty-state compact-empty sponsor-state" role="status">
            <div className="empty-illustration"><Info size={23}/></div>
            <h3>No contributions match these filters</h3><p>Try another school, state or category.</p>
            <button type="button" className="text-button" onClick={clearFilters}>Clear filters</button>
          </div>
          : <div className="sponsor-showcase-grid">{placeFeedAds(filteredShowcase, showcaseAds).map((entry) => entry.type === 'item' ? (
            <article className="sponsor-showcase-card" key={entry.item.id}>
              <SponsorCover id={entry.item.id} description={`Contribution to ${entry.item.institution_name} in ${entry.item.state_name}`}/>
              <div className="sponsor-showcase-card-body">
                <div className="sponsor-card-head">
                  <span className="sponsor-card-sponsor">{entry.item.sponsor_name}</span>
                  <span className="sponsor-type-badge">{entry.item.benefactor_type}</span>
                </div>
                <h3>{entry.item.item_title} · {entry.item.quantity}</h3>
                <p className="sponsor-meta"><MapPin size={14} aria-hidden="true"/> {entry.item.institution_name} · {entry.item.state_name}</p>
                <div className="sponsor-card-tags">
                  <span className="product-data-pill">{entry.item.support_type}</span>
                  <span className={`sponsor-status ${entry.item.status}`}>{entry.item.status === 'fulfilled' ? <><ShieldCheck size={13}/> Verified & fulfilled</> : <><ShieldCheck size={13}/> Verified</>}</span>
                </div>
                <div className="sponsor-card-foot">
                  <span>Worth <b className="sponsor-value">{formatAmount(entry.item.estimated_value_kobo, entry.item.currency)}</b></span>
                  <small>{new Date(entry.item.published_at).toLocaleDateString()}{entry.item.fulfilled_at ? ` · Fulfilled ${new Date(entry.item.fulfilled_at).toLocaleDateString()}` : ''}</small>
                </div>
                {entry.item.has_photo && <PrivatePhoto id={entry.item.id} sponsor/>}
              </div>
            </article>
          ) : <SponsoredFeedCard key={entry.key} ad={entry.ad}/>)} </div>}
      </section>
    ) : (
      <section id="sponsor-panel-workspace" className="sponsor-panel sponsor-workspace" role="tabpanel" aria-labelledby="sponsor-tab-workspace">
        <div className="sponsor-panel-head">
          <div>
            <span className="eyebrow">SPONSORS</span>
            <h2>Your sponsor space</h2>
            <p>Save your organisation and submit a contribution.</p>
          </div>
          {user && <button type="button" className="outline-button" disabled={workspaceLoading}
            onClick={() => setWorkspaceRevision((value) => value + 1)}><RefreshCw size={15}/> Refresh</button>}
        </div>
        {!user ? <div className="empty-state compact-empty sponsor-state">
          <div className="empty-illustration"><ShieldCheck size={23}/></div>
          <h3>Sign in to sponsor a contribution</h3>
          <p>Verified adult accounts can save a sponsor profile and send contributions for review.</p>
          <button type="button" className="primary-button" onClick={onAccount}>Sign in <ArrowRight size={15}/></button>
        </div>
          : workspaceLoading ? <div className="product-empty sponsor-state" role="status">Loading your sponsor profile and requests…</div>
          : workspaceError ? <div className="product-status-message error sponsor-state" role="alert">
            <span>Couldn't load your sponsor space. Try again.</span>
            <button type="button" className="outline-button" onClick={() => setWorkspaceRevision((value) => value + 1)}>Reload sponsor space</button>
          </div>
          : <>
            {workspace && !workspace.adultVerified && <div className="product-status-message sponsor-notice">
              Complete independent account verification before sponsoring a contribution.
              <button type="button" className="text-button" onClick={onAccount}>Open verification</button>
            </div>}
            {workspace?.profile && !editingProfile ? (
              <section className="sponsor-profile-summary" aria-label="Saved sponsor profile">
                <div className="sponsor-profile-copy">
                  <span className="eyebrow">SPONSOR PROFILE</span>
                  <h3>{workspace.profile.organisation_name}</h3>
                  <p>{workspace.profile.benefactor_type}{workspace.profile.title_role ? ` · ${workspace.profile.title_role}` : ''}</p>
                  <p>{workspace.profile.state_town}, {workspace.profile.country}</p>
                </div>
                <button type="button" className="outline-button" disabled={profileDisabled}
                  onClick={() => { setEditingProfile(true); setProfileError(''); setProfileMessage(''); }}>Edit profile</button>
              </section>
            ) : (
              <form className="product-workspace-form sponsor-form sponsor-profile-form" onSubmit={(event) => void handleSaveProfile(event)}>
                <div className="sponsor-form-head">
                  <h3>{workspace?.profile ? 'Edit sponsor profile' : 'Set up your sponsor profile'}</h3>
                  <p>{workspace?.profile ? 'Update how your organisation is shown in the showcase.' : 'Tell us who is sponsoring before you submit a contribution.'}</p>
                </div>
                <label htmlFor="sponsor-benefactor-type">Benefactor type
                  <select id="sponsor-benefactor-type" name="benefactorType" required value={benefactorType}
                    disabled={profileDisabled} onChange={(event) => setBenefactorType(event.target.value as SponsorBenefactorType)}>
                    {sponsorBenefactorTypes.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
                  </select>
                </label>
                <label htmlFor="sponsor-organisation">Organisation or group name
                  <input id="sponsor-organisation" name="organisationName" required minLength={2} maxLength={120}
                    value={organisationName} disabled={profileDisabled}
                    onChange={(event) => setOrganisationName(event.target.value)} placeholder="Your company, church or group"/>
                </label>
                <label htmlFor="sponsor-profile-country">Country
                  <select id="sponsor-profile-country" name="country" required value={profileCountry}
                    disabled={profileDisabled} onChange={(event) => setProfileCountry(event.target.value)}>
                    {sponsorProfileCountries.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
                  </select>
                </label>
                <label htmlFor="sponsor-title-role">Title or role (optional)
                  <input id="sponsor-title-role" name="titleRole" maxLength={120} value={titleRole}
                    disabled={profileDisabled} onChange={(event) => setTitleRole(event.target.value)} placeholder="e.g. Programme lead"/>
                </label>
                <label htmlFor="sponsor-state-town">State or town
                  <input id="sponsor-state-town" name="stateTown" required minLength={2} maxLength={120} value={stateTown}
                    disabled={profileDisabled} onChange={(event) => setStateTown(event.target.value)} placeholder="e.g. Lagos"/>
                </label>
                {profileError && <p className="sponsor-feedback error" role="alert">{profileError}</p>}
                <div className="sponsor-form-actions">
                  {workspace?.profile && <button type="button" className="outline-button" disabled={profileBusy}
                    onClick={() => { if (workspace.profile) populateProfileForm(workspace.profile); setEditingProfile(false); setProfileError(''); }}>Cancel</button>}
                  <button type="submit" className="primary-button" disabled={profileDisabled}>{profileBusy ? 'Saving…' : 'Save sponsor profile'}</button>
                </div>
              </form>
            )}
            {profileMessage && <p className="sponsor-feedback" role="status">{profileMessage}</p>}

            {workspace?.profile && <form className="product-workspace-form sponsor-form sponsor-contribution-form" onSubmit={(event) => void handleSubmitRequest(event)}>
              <div className="sponsor-form-head">
                <h3>Submit a contribution</h3>
                <p>Share what you are funding. A reviewer checks it before it appears in the showcase.</p>
              </div>
              <div className="sponsor-form-pair">
                <label htmlFor="sponsor-support-type">Support type
                  <select id="sponsor-support-type" name="supportType" required value={supportType} disabled={requestDisabled}
                    onChange={(event) => setSupportType(event.target.value as SponsorSupportType)}>
                    {sponsorSupportTypes.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
                  </select>
                </label>
                <label htmlFor="sponsor-target-country">Target recipient country
                  <select id="sponsor-target-country" name="targetCountry" required value={targetCountry} disabled={requestDisabled}
                    onChange={(event) => setTargetCountry(event.target.value)}>
                    {recipientCountries.map((entry) => <option key={entry.value} value={entry.value} disabled={entry.value !== 'Nigeria'}>{entry.label}</option>)}
                  </select>
                </label>
              </div>
              <label htmlFor="sponsor-item">Item or programme
                <input id="sponsor-item" name="itemTitle" required minLength={2} maxLength={120} value={itemTitle}
                  disabled={requestDisabled} onChange={(event) => setItemTitle(event.target.value)} placeholder="e.g. Mathematics textbooks"/>
              </label>
              <label htmlFor="sponsor-quantity">Quantity
                <input id="sponsor-quantity" name="quantity" required minLength={1} maxLength={60} value={quantity}
                  disabled={requestDisabled} onChange={(event) => setQuantity(event.target.value)} placeholder="e.g. 40 packs"/>
              </label>
              <div className="sponsor-institution-block">
                <span className="sponsor-field-label">School or institution</span>
                <div className="sponsor-mode-toggle" role="group" aria-label="School or institution entry">
                  <button type="button" aria-pressed={institutionMode === 'directory'} disabled={requestDisabled}
                    onClick={() => { setInstitutionMode('directory'); setManualInstitutionName(''); setStateName(''); }}>Choose directory</button>
                  <button type="button" aria-pressed={institutionMode === 'manual'} disabled={requestDisabled}
                    onClick={() => { setInstitutionMode('manual'); setInstitutionId(''); setInstitutionSearch(''); setStateName(''); }}>Enter manually</button>
                </div>
                {institutionMode === 'directory' ? <>
                  <label htmlFor="sponsor-institution-search">Search schools or institutions
                    <input id="sponsor-institution-search" type="search" value={institutionSearch} disabled={requestDisabled}
                      onChange={(event) => setInstitutionSearch(event.target.value)} placeholder="Search by school or state"/>
                  </label>
                  <label htmlFor="sponsor-institution">School or institution
                    <select id="sponsor-institution" name="institutionId" required value={institutionId} disabled={requestDisabled || institutions.length === 0}
                      onChange={(event) => { setInstitutionId(event.target.value); const chosen = institutions.find((entry) => entry.id === event.target.value); setStateName(chosen?.state_name ?? ''); }}>
                      <option value="">{institutions.length ? (displayedInstitutions.length ? 'Choose a school or institution' : 'No schools match this search') : 'No directory schools available'}</option>
                      {displayedInstitutions.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{entry.state_name ? ` · ${entry.state_name}` : ''}</option>)}
                    </select>
                  </label>
                  {institutionsError && <div className="product-status-message error sponsor-directory-error" role="alert">
                    <span>{institutionsError}</span>
                    <button type="button" className="text-button" onClick={() => setWorkspaceRevision((value) => value + 1)}>Reload directory</button>
                  </div>}
                </> : <label htmlFor="sponsor-manual-institution">School or institution
                  <input id="sponsor-manual-institution" name="manualInstitutionName" required minLength={2} maxLength={160}
                    value={manualInstitutionName} disabled={requestDisabled}
                    onChange={(event) => setManualInstitutionName(event.target.value)} placeholder="Full school or institution name"/>
                </label>}
                <label htmlFor="sponsor-state">State
                  <select id="sponsor-state" name="stateName" required value={stateName} disabled={requestDisabled || (institutionMode === 'directory' && Boolean(selectedInstitution?.state_name))}
                    onChange={(event) => setStateName(event.target.value)}>
                    <option value="">Choose a state</option>
                    {nigerianStates.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
                  </select>
                </label>
              </div>
              <div className="sponsor-form-pair sponsor-amount-row">
                <label htmlFor="sponsor-currency">Currency
                  <select id="sponsor-currency" name="currency" required value={currency} disabled={requestDisabled}
                    onChange={(event) => setCurrency(event.target.value as SponsorCurrency)}>
                    {sponsorCurrencies.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
                  </select>
                </label>
                <label htmlFor="sponsor-amount">Amount
                  <input id="sponsor-amount" name="amount" type="number" inputMode="decimal" min="1" max="1000000000" step="0.01"
                    required value={amount} disabled={requestDisabled}
                    onChange={(event) => setAmount(event.target.value)} placeholder="e.g. 150000"/>
                </label>
              </div>
              <label htmlFor="sponsor-note">Note for reviewers (optional)
                <textarea id="sponsor-note" name="note" maxLength={1000} value={note} disabled={requestDisabled}
                  onChange={(event) => setNote(event.target.value)} placeholder="Delivery or verification context. Never published."/>
              </label>
              <div className="sponsor-photo-field">
                <label htmlFor="sponsor-photo">Contribution photo (optional)
                  <input id="sponsor-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={requestDisabled}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      if (!file) { setPhoto(null); return; }
                      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 2097152) {
                        setRequestError('Choose a JPEG, PNG or WebP photo up to 2 MB.'); event.target.value = ''; setPhoto(null); return;
                      }
                      setRequestError(''); setPhoto(file);
                    }}/>
                </label>
                {photo && <span className="sponsor-upload-name">{photo.name} <button type="button" className="text-button" onClick={() => setPhoto(null)}>Remove photo</button></span>}
              </div>
              {requestError && <p className="sponsor-feedback error" role="alert">{requestError}</p>}
              {requestMessage && <p className="sponsor-feedback" role="status">{requestMessage}</p>}
              <button type="submit" className="primary-button sponsor-submit" disabled={requestDisabled}>
                {requestBusy ? 'Sending for review…' : 'Send for review'} <ArrowRight size={15} aria-hidden="true"/>
              </button>
            </form>}

            {workspace?.profile && <section className="sponsor-submissions" aria-labelledby="sponsor-submissions-title">
              <div className="sponsor-section-heading">
                <h3 id="sponsor-submissions-title">My submissions</h3>
                <p>Follow each contribution from review to fulfilment.</p>
              </div>
              {!workspace.requests.length ? <div className="empty-state compact-empty sponsor-state" role="status">
                <div className="empty-illustration"><GraduationCap size={22}/></div>
                <h4>No contributions submitted yet</h4>
                <p>Contributions you submit will appear here with their status.</p>
              </div>
                : <div className="product-list-stack">{workspace.requests.map((request) => (
                  <article className="sponsor-request-row" key={request.id}>
                    <div className="sponsor-request-top">
                      <div>
                        <h4>{request.item_title} · {request.quantity}</h4>
                        <p className="settings-help">{request.institution_name} · {request.state_name}</p>
                      </div>
                      <span className={`sponsor-request-status ${request.status}`}>{statusLabels[request.status]}</span>
                    </div>
                    <div className="sponsor-request-tags">
                      <span className="product-data-pill">{request.support_type}</span>
                      <span className="sponsor-request-amount">{formatAmount(request.estimated_value_kobo, request.currency)}</span>
                    </div>
                    <p className="settings-help">Submitted {new Date(request.created_at).toLocaleDateString()}</p>
                    {request.review_reason && <p className="settings-help">Reviewer note: {request.review_reason}</p>}
                    {request.photo_id ? <PrivatePhoto id={request.id} sponsor/> : null}
                  </article>
                ))}</div>}
            </section>}
          </>}
      </section>
    )}
  </div>;
}
