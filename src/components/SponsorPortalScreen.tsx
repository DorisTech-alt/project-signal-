import HelpDialog from './HelpDialog';
import PrivatePhoto from './PrivatePhoto';
import { uploadAppPhoto } from '../services/messagingApi';
import { fetchInstitutions, type Institution } from '../services/institutionApi';
import {
  createSponsorRequest, fetchSponsorShowcase, getSponsorWorkspace, saveSponsorProfile,
  sponsorCategories, type SponsorShowcaseItem, type SponsorRequestStatus, type SponsorWorkspace,
} from '../services/productApi';
import { formatStatus } from '../lib/presentation';
import { supabase } from '../lib/supabase';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  ArrowRight, CircleHelp, GraduationCap, Info, MapPin, RefreshCw, Search, ShieldCheck,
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
  pending_review: 'Waiting for review',
  approved: 'Approved',
  fulfilled: 'Fulfilled',
  declined: 'Declined',
};

const naira = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(kobo / 100);

export default function SponsorPortalScreen({ user, onAccount }: { user: User | null; onAccount: () => void }) {
  const [helpOpen, setHelpOpen] = useState(false);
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

  const [organisationName, setOrganisationName] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [itemTitle, setItemTitle] = useState('');
  const [quantity, setQuantity] = useState('');
  const [institutionMode, setInstitutionMode] = useState<'directory' | 'manual'>('directory');
  const [institutionId, setInstitutionId] = useState('');
  const [manualInstitutionName, setManualInstitutionName] = useState('');
  const [stateName, setStateName] = useState('');
  const [category, setCategory] = useState('');
  const [estimatedValueNaira, setEstimatedValueNaira] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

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
        setOrganisationName(workspaceResult.value.profile?.organisation_name ?? '');
      } else {
        setWorkspaceError(!navigator.onLine
          ? 'You are offline. Connect to the internet to open your sponsor workspace.'
          : workspaceResult.reason instanceof Error ? workspaceResult.reason.message : 'Your sponsor workspace could not be loaded.');
      }
      if (institutionsResult.status === 'fulfilled') setInstitutions(institutionsResult.value);
      else setInstitutionsError('The institution directory could not be loaded. You can still enter a school name manually.');
    }).finally(() => { if (active) setWorkspaceLoading(false); });
    return () => { active = false; };
  }, [user?.id, workspaceRevision]);

  const showcaseStates = useMemo(() => [...new Set(showcase.map((item) => item.state_name))].sort(), [showcase]);
  const showcaseCategories = useMemo(() => [...new Set(showcase.map((item) => item.category))].sort(), [showcase]);
  const filteredShowcase = useMemo(() => {
    const query = schoolFilter.trim().toLocaleLowerCase();
    return showcase.filter((item) => {
      const matchesSchool = !query || `${item.institution_name} ${item.sponsor_name}`.toLocaleLowerCase().includes(query);
      const matchesState = stateFilter === 'all' || item.state_name === stateFilter;
      const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
      return matchesSchool && matchesState && matchesCategory;
    });
  }, [showcase, schoolFilter, stateFilter, categoryFilter]);
  const clearFilters = () => { setSchoolFilter(''); setStateFilter('all'); setCategoryFilter('all'); };

  const resetRequestForm = () => {
    setItemTitle(''); setQuantity(''); setInstitutionId(''); setManualInstitutionName('');
    setStateName(''); setCategory(''); setEstimatedValueNaira(''); setNote(''); setPhoto(null);
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) { onAccount(); return; }
    setBusy(true); setProfileMessage(''); setError('');
    try {
      const saved = await saveSponsorProfile(organisationName);
      setProfileMessage(`Sponsor profile saved for ${saved.organisation_name}.`);
      setWorkspaceRevision((value) => value + 1);
    } catch (cause) {
      setProfileMessage(cause instanceof Error ? cause.message : 'Your sponsor profile could not be saved.');
    } finally { setBusy(false); }
  };

  const handleSubmitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) { onAccount(); return; }
    setBusy(true); setMessage(''); setError('');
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
        stateName: stateName.trim(), category,
        estimatedValueNaira: estimatedValueNaira.trim(),
        note: note.trim() || null, photoId,
      });
      setMessage(result.message ?? 'Your contribution was sent for review.');
      resetRequestForm();
      setWorkspaceRevision((value) => value + 1);
      setShowcaseRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your contribution could not be submitted.');
    } finally { setBusy(false); }
  };

  const selectedInstitution = institutions.find((entry) => entry.id === institutionId) ?? null;

  return <div className="sponsor-shell">
    <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} topic="sponsor"/>
    <div className="product-section-heading">
      <div className="product-section-label"><span className="product-section-icon"><GraduationCap size={22}/></span><p>Support Nigerian schools in the open</p></div>
      <button type="button" className="text-button" onClick={() => setHelpOpen(true)}><CircleHelp size={17}/> Help</button>
    </div>
    {offline && <div className="product-status-message error" role="status"><Info size={15}/> You are offline. Published contributions may be out of date until you reconnect.</div>}

    <section className="panel product-workspace-panel" aria-label="Sponsored contributions">
      <div className="compact-section-head"><div className="compact-section-head-copy"><span className="eyebrow">SHOWCASE</span><h2>Contributions</h2><p>Reviewed contributions to Nigerian schools.</p></div><div className="compact-section-head-actions"><button type="button" className="icon-button" aria-label="Refresh contributions" title="Refresh contributions" disabled={showcaseLoading} onClick={() => setShowcaseRevision((value) => value + 1)}><RefreshCw size={17}/></button><span className="compact-section-head-icon"><GraduationCap size={20}/></span></div></div>
      <div className="sponsor-country-tabs" role="tablist" aria-label="Country"><button type="button" role="tab" aria-selected="true">Nigeria</button><button type="button" role="tab" aria-selected="false" disabled>Ghana · Coming soon</button><button type="button" role="tab" aria-selected="false" disabled>Kenya · Coming soon</button><button type="button" role="tab" aria-selected="false" disabled>South Africa · Coming soon</button></div>
      <div className="sponsor-filters community-discovery-controls" role="search" aria-label="Filter contributions">
        <label className="community-filter-field"><span>School or sponsor</span><span className="community-search-box"><Search size={15} aria-hidden="true"/><input type="search" aria-label="Search by school or sponsor" placeholder="Search a school or sponsor" value={schoolFilter} onChange={(event) => setSchoolFilter(event.target.value)}/></span></label>
        <label className="community-filter-field"><span>State</span><span className="community-select-box"><select aria-label="Filter contributions by state" value={stateFilter} onChange={(event) => setStateFilter(event.target.value)}><option value="all">All states</option>{showcaseStates.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></span></label>
        <label className="community-filter-field"><span>Category</span><span className="community-select-box"><select aria-label="Filter contributions by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{showcaseCategories.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></span></label>
        <button type="button" className="filter-button" onClick={clearFilters} disabled={!schoolFilter && stateFilter === 'all' && categoryFilter === 'all'}>Clear filters</button>
      </div>
      {!showcaseLoading && !showcaseError && showcase.length > 0 && <p className="community-discovery-count" role="status">Showing {filteredShowcase.length} of {showcase.length} contributions</p>}
      {showcaseLoading ? <div className="product-empty" role="status">Loading contributions…</div>
        : showcaseError ? <div className="product-status-message error" role="alert"><span>Couldn't load contributions. Try again.</span><button type="button" className="outline-button" onClick={() => setShowcaseRevision((value) => value + 1)}>Reload contributions</button></div>
        : showcase.length === 0 ? <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><GraduationCap size={23}/></div><h3>No contributions yet.</h3><p>Approved contributions appear here after review.</p></div>
        : filteredShowcase.length === 0 ? <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><Info size={23}/></div><h3>No contributions match these filters</h3><p>Try another school, state or category.</p><button type="button" className="text-button" onClick={clearFilters}>Clear filters</button></div>
        : <div className="sponsor-showcase-grid">{filteredShowcase.map((item) => <article className="product-data-card sponsor-showcase-card" key={item.id}>
          <SponsorCover id={item.id} description={`Contribution to ${item.institution_name} in ${item.state_name}`}/>
          <div className="sponsor-card-head"><span className="product-data-pill">{item.sponsor_name}</span><span className={`sponsor-status ${item.status}`}>{item.status === 'fulfilled' ? <><ShieldCheck size={13}/> Verified & fulfilled</> : <><ShieldCheck size={13}/> Verified</>}</span></div>
          <h3>{item.item_title} · {item.quantity}</h3>
          <p className="sponsor-meta"><MapPin size={14}/> {item.institution_name} · {item.state_name}</p>
          <p className="sponsor-meta"><span className="product-data-pill">{item.category}</span><span>Estimated value: <b className="sponsor-value">{naira(item.estimated_value_kobo)}</b></span></p>
          <small>{new Date(item.published_at).toLocaleDateString()}{item.fulfilled_at ? ` · Fulfilled ${new Date(item.fulfilled_at).toLocaleDateString()}` : ''}</small>
          {item.has_photo && <PrivatePhoto id={item.id} sponsor/>}
        </article>)}</div>}
    </section>

    <section className="panel product-workspace-panel sponsor-workspace" aria-label="Sponsor workspace">
      <div className="compact-section-head"><div className="compact-section-head-copy"><span className="eyebrow">SPONSORS</span><h2>Your sponsor space</h2><p>Save your organisation and submit a contribution.</p></div>{user && <button type="button" className="outline-button" disabled={workspaceLoading} onClick={() => setWorkspaceRevision((value) => value + 1)}><RefreshCw size={15}/> Refresh</button>}</div>
      {!user ? <div className="empty-state compact-empty"><div className="empty-illustration"><ShieldCheck size={23}/></div><h3>Sign in to sponsor a contribution</h3><p>Verified adult accounts can save a sponsor profile and send contributions for review.</p><button type="button" className="primary-button" onClick={onAccount}>Sign in <ArrowRight size={15}/></button></div>
        : workspaceLoading ? <div className="product-empty" role="status">Loading your sponsor profile and requests…</div>
        : workspaceError ? <div className="product-status-message error" role="alert"><span>Couldn't load your sponsor space. Try again.</span><button type="button" className="outline-button" onClick={() => setWorkspaceRevision((value) => value + 1)}>Reload sponsor space</button></div>
        : <>
          {workspace && !workspace.adultVerified && <div className="product-status-message">Complete independent account verification before sponsoring a contribution. <button type="button" className="text-button" onClick={onAccount}>Open verification</button></div>}
          {message && <div className="product-status-message" role="status">{message}</div>}
          {error && <div className="product-status-message error" role="alert">{error}</div>}
          {institutionsError && <div className="product-status-message error" role="alert">{institutionsError}<button type="button" className="text-button" onClick={() => setWorkspaceRevision((value) => value + 1)}>Retry directory</button></div>}
          <form className="product-workspace-form" onSubmit={(event) => void handleSaveProfile(event)}>
            <h3>Sponsor profile</h3>
            <label htmlFor="sponsor-organisation">Organisation or sponsor name<input id="sponsor-organisation" name="organisationName" required minLength={2} maxLength={120} value={organisationName} onChange={(event) => setOrganisationName(event.target.value)} disabled={busy || !workspace?.adultVerified} placeholder="Your company or organisation"/></label>
            <button type="submit" className="outline-button" disabled={busy || !workspace?.adultVerified || organisationName.trim().length < 2}>{busy ? 'Saving…' : 'Save sponsor profile'}</button>
            {profileMessage && <p className="sponsor-upload-name" role="status">{profileMessage}</p>}
          </form>
          <form className="product-workspace-form" onSubmit={(event) => void handleSubmitRequest(event)}>
            <h3>Submit a contribution</h3>
            <label htmlFor="sponsor-item">Item<input id="sponsor-item" name="itemTitle" required minLength={2} maxLength={120} value={itemTitle} onChange={(event) => setItemTitle(event.target.value)} disabled={busy || !workspace?.adultVerified || !workspace?.profile} placeholder="e.g. Mathematics textbooks"/></label>
            <label htmlFor="sponsor-quantity">Quantity<input id="sponsor-quantity" name="quantity" required minLength={1} maxLength={60} value={quantity} onChange={(event) => setQuantity(event.target.value)} disabled={busy || !workspace?.adultVerified || !workspace?.profile} placeholder="e.g. 40 packs"/></label>
            <label htmlFor="sponsor-institution-mode">Target institution<select id="sponsor-institution-mode" name="institutionMode" value={institutionMode} onChange={(event) => { setInstitutionMode(event.target.value as 'directory' | 'manual'); setInstitutionId(''); setStateName(''); }} disabled={busy || !workspace?.adultVerified || !workspace?.profile}><option value="directory">Choose from the institution directory</option><option value="manual">Enter another school or institution</option></select></label>
            {institutionMode === 'directory' ? <label htmlFor="sponsor-institution">Institution<select id="sponsor-institution" name="institutionId" required value={institutionId} onChange={(event) => { setInstitutionId(event.target.value); const chosen = institutions.find((entry) => entry.id === event.target.value); setStateName(chosen?.state_name ?? ''); }} disabled={busy || !workspace?.adultVerified || !workspace?.profile || institutions.length === 0}><option value="">{institutions.length ? 'Choose an approved institution' : 'No directory institutions available'}</option>{institutions.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{entry.state_name ? ` · ${entry.state_name}` : ''}</option>)}</select></label>
              : <label htmlFor="sponsor-manual-institution">Institution name<input id="sponsor-manual-institution" name="manualInstitutionName" required minLength={2} maxLength={160} value={manualInstitutionName} onChange={(event) => setManualInstitutionName(event.target.value)} disabled={busy || !workspace?.adultVerified || !workspace?.profile} placeholder="Full school or institution name"/></label>}
            <label htmlFor="sponsor-state">Nigerian state<select id="sponsor-state" name="stateName" required value={stateName} onChange={(event) => setStateName(event.target.value)} disabled={busy || !workspace?.adultVerified || !workspace?.profile || (institutionMode === 'directory' && Boolean(selectedInstitution?.state_name))}><option value="">Choose a state</option>{nigerianStates.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
            <label htmlFor="sponsor-category">Category<select id="sponsor-category" name="category" required value={category} onChange={(event) => setCategory(event.target.value)} disabled={busy || !workspace?.adultVerified || !workspace?.profile}><option value="">Choose a category</option>{sponsorCategories.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
            <label htmlFor="sponsor-value">Estimated value in naira<input id="sponsor-value" name="estimatedValueNaira" type="number" inputMode="decimal" min="1" max="1000000000" step="0.01" required value={estimatedValueNaira} onChange={(event) => setEstimatedValueNaira(event.target.value)} disabled={busy || !workspace?.adultVerified || !workspace?.profile} placeholder="e.g. 150000"/></label>
            <label htmlFor="sponsor-note">Private note for reviewers (optional)<textarea id="sponsor-note" name="note" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} disabled={busy || !workspace?.adultVerified || !workspace?.profile} placeholder="Delivery or verification context. This is never published."/></label>
            <div className="sponsor-photo-field"><label htmlFor="sponsor-photo">Contribution photo (optional)<input id="sponsor-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !workspace?.adultVerified || !workspace?.profile} onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              if (!file) { setPhoto(null); return; }
              if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 2097152) { setError('Choose a JPEG, PNG or WebP photo up to 2 MB.'); event.target.value = ''; setPhoto(null); return; }
              setError(''); setPhoto(file);
            }}/></label>{photo && <span className="sponsor-upload-name">{photo.name} <button type="button" className="text-button" onClick={() => setPhoto(null)}>Remove photo</button></span>}</div>
            {!workspace?.profile && <p className="settings-help">Save your sponsor profile above before submitting a contribution.</p>}
            <button type="submit" className="primary-button" disabled={busy || !workspace?.adultVerified || !workspace?.profile}>{busy ? 'Sending securely…' : 'Send for review'} <ArrowRight size={15}/></button>
          </form>
          <div>
            <h3>Your requests</h3>
            {!workspace?.requests.length ? <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><GraduationCap size={22}/></div><h4>No contributions submitted yet</h4><p>Submitted contributions appear here with their review status.</p></div>
              : <div className="product-list-stack">{workspace.requests.map((request) => <article className="sponsor-request-row" key={request.id}>
                <div className="sponsor-request-top"><div><h4>{request.item_title} · {request.quantity}</h4><p className="settings-help">{request.institution_name} · {request.state_name} · {request.category}</p></div><span className={`sponsor-request-status ${request.status}`}>{statusLabels[request.status]}</span></div>
                <p className="settings-help">Estimated value {naira(request.estimated_value_kobo)} · Submitted {new Date(request.created_at).toLocaleDateString()}</p>
                {request.review_reason && <p className="settings-help">Reviewer note: {request.review_reason}</p>}
                {request.photo_id ? <PrivatePhoto id={request.id} sponsor/> : null}
              </article>)}</div>}
          </div>
        </>}
    </section>
    <div className="compact-section-head"><div className="compact-section-head-copy"><span className="eyebrow">REVIEW</span><h2>Checked before publication</h2><p>{formatStatus('pending_review')} means a reviewer is still checking the details.</p></div></div>
  </div>;
}
