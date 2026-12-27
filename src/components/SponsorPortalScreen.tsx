import PrivatePhoto from './PrivatePhoto';
import { fetchSponsorShowcase, type SponsorShowcaseItem } from '../services/productApi';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, GraduationCap, Info, MapPin, RefreshCw, Search, ShieldCheck,
} from 'lucide-react';
import '../styles/sponsor.css';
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

const formatAmount = (minorUnits: number, currency: string) => new Intl.NumberFormat('en-NG', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(minorUnits / 100);

function sponsorSite() {
  const fallback = 'https://sponsor.projectsignal.app/';
  try {
    const url = new URL(import.meta.env.VITE_SPONSOR_SITE_URL || fallback);
    if (url.protocol === 'https:' && !url.username && !url.password && url.origin !== location.origin) return url.href;
  } catch { /* Use the public sponsor site. */ }
  return fallback;
}

export default function SponsorPortalScreen() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [showcase, setShowcase] = useState<SponsorShowcaseItem[]>([]);
  const [showcaseLoading, setShowcaseLoading] = useState(true);
  const [showcaseError, setShowcaseError] = useState('');
  const [showcaseRevision, setShowcaseRevision] = useState(0);
  const [schoolFilter, setSchoolFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  useEffect(() => {
    let active = true;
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
  }, [showcaseRevision, offline]);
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

  return <div className="sponsor-shell">
    {offline && <div className="product-status-message error sponsor-offline" role="status"><Info size={15}/> You are offline. Published contributions may be out of date until you reconnect.</div>}

      <section className="sponsor-panel" aria-label="Verified contributions">
        <div className="sponsor-panel-head">
          <div>
            <h2>Impact Showcase</h2>
            <p>Verified contributions to Nigerian schools.</p>
          </div>
          <div className="sponsor-panel-actions">
            <button type="button" className="icon-button" aria-label="Refresh contributions" title="Refresh contributions"
              disabled={showcaseLoading} onClick={() => setShowcaseRevision((value) => value + 1)}><RefreshCw size={17}/></button>
            <a className="primary-button sponsor-external-link" href={sponsorSite()} target="_blank" rel="noopener noreferrer">Become a sponsor <ArrowRight size={15}/></a>
          </div>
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
          : <div className="sponsor-showcase-grid">{filteredShowcase.map(item => (
            <article className="sponsor-showcase-card" key={item.id}>
              <SponsorCover id={item.id} description={`Contribution to ${item.institution_name} in ${item.state_name}`}/>
              <div className="sponsor-showcase-card-body">
                <div className="sponsor-card-head">
                  <span className="sponsor-card-sponsor">{item.sponsor_name}</span>
                  <span className="sponsor-type-badge">{item.benefactor_type}</span>
                </div>
                <h3>{item.item_title} · {item.quantity}</h3>
                <p className="sponsor-meta"><MapPin size={14} aria-hidden="true"/> {item.institution_name} · {item.state_name}</p>
                <div className="sponsor-card-tags">
                  <span className="product-data-pill">{item.support_type}</span>
                  <span className={`sponsor-status ${item.status}`}>{item.status === 'fulfilled' ? <><ShieldCheck size={13}/> Verified & fulfilled</> : <><ShieldCheck size={13}/> Verified</>}</span>
                </div>
                <div className="sponsor-card-foot">
                  <span>Worth <b className="sponsor-value">{formatAmount(item.estimated_value_kobo, item.currency)}</b></span>
                  <small>{new Date(item.published_at).toLocaleDateString()}{item.fulfilled_at ? ` · Fulfilled ${new Date(item.fulfilled_at).toLocaleDateString()}` : ''}</small>
                </div>
                {item.has_photo && <PrivatePhoto id={item.id} sponsor/>}
              </div>
            </article>
          ))} </div>}
      </section>
  </div>;
}
