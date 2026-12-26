import HelpDialog from './HelpDialog';
import { productAreaCopy, type ProductArea } from './productHelp';
import PrivatePhoto from './PrivatePhoto';
import SponsoredFeedCard from './SponsoredFeedCard';
import { placeFeedAds, useFeedAds } from '../lib/feedAds';
import {uploadAppPhoto} from '../services/messagingApi';
import {isAndroidDevice} from '../lib/deviceNotifications';
import { formatStatus } from '../lib/presentation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { ArrowLeft, ArrowRight, Flag, CircleHelp, Store, UsersRound, MessageCircle, Newspaper, Sparkles, Clock3, ClipboardCheck, WalletCards, ShieldCheck, Search, ChevronDown } from 'lucide-react';
import { submitReport, type ReportTargetType, type ReportReasonCode } from '../services/reportApi';
import { fetchServices, fetchServiceReviews, fetchMyServiceListings, fetchMyServiceInquiries, fetchCommunities, fetchMyMemberships, fetchMyCommunityOccupationAccess, type CommunityOccupationAccess, type CommunityMembership, fetchCommunityPosts, fetchNews, getNewsReporterState, applyNewsReporter, type NewsReporterState, fetchEarningCampaigns, fetchCryptoCampaigns, fetchMyApplications, fetchMyRewards, fetchRewardBalance, fetchPayoutDestinations, type RewardBalance, type PayoutDestination, fetchMyPayoutRequests, fetchMyNewsSubmissions, fetchMyBlockedUsers, productAction, type HistoryCursor, type ServiceListing, type ServiceReview, type ServiceInquiry, type Community, type CommunityPost, type NewsArticle, type EarningCampaign, type CryptoCampaign, type CampaignApplication, type RewardEntry, type PayoutRequest, type NewsSubmission, type BlockedUser } from '../services/productApi';
const communityVisuals: Record<string, { src: string; alt: string }> = {
  'signal-service-community': { src: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1200&q=85', alt: 'Small business team planning work together' },
  'home-repairs-trades': { src: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=85', alt: 'Building plans and construction work' },
  'learning-training': { src: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1200&q=85', alt: 'Students learning and training together' },
  'events-party-services': { src: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=85', alt: 'Decorated event venue ready for guests' },
  'transport-delivery': { src: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=1200&q=85', alt: 'Vehicle on the road for transport work' },
  'food-catering': { src: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=85', alt: 'Freshly prepared food for catering' },
  'technology-phone-repairs': { src: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=85', alt: 'Technology team working with computers' },
  'personal-care-beauty': { src: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=85', alt: 'Beauty and personal care tools' },
  'other-local-services': { src: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1200&q=85', alt: 'Bright office for local service businesses' },
};
function communityVisual(slug: string) { return communityVisuals[slug] ?? communityVisuals['other-local-services']; }
function CommunityCover({ visual, className = '' }: { visual: { src: string; alt: string }; className?: string }) {
  const [failed, setFailed] = useState(false);
  return <span className={`community-cover-frame ${className}`.trim()} role={failed ? 'img' : undefined} aria-label={failed ? visual.alt : undefined}>
    <span className="community-cover-fallback" aria-hidden="true"><UsersRound size={24}/></span>
    <img className={`community-cover-image${failed ? ' is-failed' : ''}`} src={visual.src} alt={visual.alt} loading="lazy" onError={() => setFailed(true)}/>
  </span>;
}

export default function ProductAreaScreen({ area, user, onAccount, onArea }: { area: ProductArea; user: User | null; onAccount: () => void; onArea: (area: ProductArea) => void }) {
  const copy = productAreaCopy[area];
  const [helpOpen, setHelpOpen] = useState(false);
  const [sectionReady, setSectionReady] = useState(false);
  const loadId = useRef(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [services, setServices] = useState<ServiceListing[]>([]);
  const [ownedServices,setOwnedServices]=useState<ServiceListing[]>([]);
  const [serviceReviews, setServiceReviews] = useState<ServiceReview[]>([]);
  const [serviceInquiries, setServiceInquiries] = useState<ServiceInquiry[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [communities, setCommunities] = useState<Community[]>([]);
  const [communitySearch, setCommunitySearch] = useState('');
  const [communityCategory, setCommunityCategory] = useState('all');
  const [communityFeedSort, setCommunityFeedSort] = useState<'newest' | 'oldest'>('newest');
  const [communityPostSearch, setCommunityPostSearch] = useState('');
  const [communityPostDraft, setCommunityPostDraft] = useState('');
  const [communityFeedRefreshing, setCommunityFeedRefreshing] = useState(false);
  const [memberships, setMemberships] = useState<CommunityMembership[]>([]);
  const [occupationAccess, setOccupationAccess] = useState<CommunityOccupationAccess | null>(null);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [newsPhotoId,setNewsPhotoId]=useState('');
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [reporterState, setReporterState] = useState<NewsReporterState | null>(null);
  const [reporterMessage, setReporterMessage] = useState('');
  const [selectedNewsId, setSelectedNewsId] = useState('');
  const [newsSubmissions, setNewsSubmissions] = useState<NewsSubmission[]>([]);
  const [olderServices,setOlderServices]=useState(false),[olderNews,setOlderNews]=useState(false),[historyBusy,setHistoryBusy]=useState(false);
  const [campaigns, setCampaigns] = useState<EarningCampaign[]>([]);
  const [applications, setApplications] = useState<CampaignApplication[]>([]);
  const [rewards, setRewards] = useState<RewardEntry[]>([]);
  const [balance, setBalance] = useState<RewardBalance | null>(null);
  const [destinations, setDestinations] = useState<PayoutDestination[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [staffQueue, setStaffQueue] = useState<Record<string, any> | null>(null);
  const [cryptoCampaigns, setCryptoCampaigns] = useState<CryptoCampaign[]>([]);
  const [selectedCommunityId, setSelectedCommunityId] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [adultVerified, setAdultVerified] = useState(false);
  const [selectedReport, setSelectedReport] = useState<{ targetType: ReportTargetType; targetId: string; title: string } | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReasonCode>('other');
  const [reportDetails, setReportDetails] = useState('');
  // Native in-feed sponsor cards appear only in the News and Earn browse lists.
  // Detail screens, application forms, rewards, payouts and Crypto stay ad-free.
  const newsAds = useFeedAds('news', user, { enabled: area === 'news' && !selectedNewsId });
  const marketAds = useFeedAds('markets', user, { enabled: area === 'earn' && !selectedCampaignId });

  const load = async () => {
    const id = ++loadId.current;
    setLoading(true); setSectionReady(false); setErrorMessage(''); setStaffQueue(null); setAdultVerified(false); setHistoryBusy(false);
    setServices([]); setOwnedServices([]); setOlderServices(false); setOlderNews(false); setServiceReviews([]); setServiceInquiries([]); setCommunities([]); setMemberships([]); setOccupationAccess(null); setPosts([]);
    setNews([]); setNewsSubmissions([]); setReporterState(null); setReporterMessage(''); setCampaigns([]); setApplications([]); setRewards([]); setPayouts([]); setBalance(null); setDestinations([]); setCryptoCampaigns([]); setBlockedUsers([]);
    const tasks: { name: string; primary: boolean; run: () => Promise<unknown>; apply: (value: any) => void }[] = [];
    const add = <T,>(name: string, run: () => Promise<T>, apply: (value: T) => void, primary = false) => tasks.push({ name, run, apply, primary });
    if (area === 'services') {
      add('Services', fetchServices, setServices, true);
      add('Reviews', fetchServiceReviews, setServiceReviews);
      if (user) { add('Your listings', fetchMyServiceListings, setOwnedServices); add('Your inquiries', fetchMyServiceInquiries, setServiceInquiries); }
    }
    if (area === 'communities') {
      add('Communities', fetchCommunities, setCommunities, true);
      if (user) { add('Your memberships', fetchMyMemberships, setMemberships); add('Trade group access', fetchMyCommunityOccupationAccess, setOccupationAccess); add('Community posts', fetchCommunityPosts, setPosts); add('Blocked accounts', fetchMyBlockedUsers, setBlockedUsers); }
    }
    if (area === 'news') { add('News', fetchNews, setNews, true); if (user) { add('Reporter status', getNewsReporterState, setReporterState); add('Your submissions', fetchMyNewsSubmissions, setNewsSubmissions); } }
    if (area === 'communities' && user) add('Reporter status', getNewsReporterState, setReporterState);
    if (area === 'earn' && user) {
      add('Campaigns', fetchEarningCampaigns, setCampaigns, true); add('Your applications', fetchMyApplications, setApplications);
      add('Rewards', fetchMyRewards, setRewards); add('Withdrawals', fetchMyPayoutRequests, setPayouts);
      add('Available balance', fetchRewardBalance, setBalance); add('Payment accounts', fetchPayoutDestinations, setDestinations);
    }
    if (area === 'crypto') add('Campaign links', fetchCryptoCampaigns, setCryptoCampaigns, true);
    if (user) {
      add('Verification', () => productAction<{data:{adultVerified:boolean}}>({action:'get_my_age_status'}), result => setAdultVerified(result.data.adultVerified));
      // Review queues are optional: ordinary members are expected to be denied.
      add('Staff tools', async () => { try { const result = await productAction<{data:Record<string,any>}>({action:'get_product_review_queue'}); return result.data; } catch { return null; } }, setStaffQueue);
    }
    const results = await Promise.allSettled(tasks.map(task => task.run()));
    if (id !== loadId.current) return;
    const failures: string[] = [];
    results.forEach((result, index) => {
      const task = tasks[index];
      if (result.status === 'fulfilled') { task.apply(result.value); if (task.primary) setSectionReady(true); if(task.name==='Your listings')setOlderServices(Array.isArray(result.value)&&result.value.length===30); if(task.name==='Your submissions')setOlderNews(Array.isArray(result.value)&&result.value.length===30); }
      else failures.push(`${task.name}: ${result.reason instanceof Error ? result.reason.message : 'Could not load. Please try again.'}`);
    });
    setErrorMessage(failures.join(' ')); setLoading(false);
  };
  useEffect(() => { void load(); return () => { ++loadId.current; }; }, [area, user?.id]);
  const loadOlderHistory=async(kind:'services'|'news')=>{
    if(historyBusy)return;
    const rows=kind==='services'?ownedServices:newsSubmissions;
    const cursor:HistoryCursor|undefined=rows.length?rows[rows.length-1]:undefined;
    if(!cursor)return;
    const stamp=loadId.current;setHistoryBusy(true);
    try{
      if(stamp!==loadId.current)return;
      if(kind==='services'){
        const next=await fetchMyServiceListings(cursor);
        if(stamp!==loadId.current)return;
        setOwnedServices(current=>[...current,...next.filter(row=>!current.some(existing=>existing.id===row.id))]);setOlderServices(next.length===30);
      }else{
        const next=await fetchMyNewsSubmissions(cursor);
        if(stamp!==loadId.current)return;
        setNewsSubmissions(current=>[...current,...next.filter(row=>!current.some(existing=>existing.id===row.id))]);setOlderNews(next.length===30);
      }
    }catch(error){if(stamp===loadId.current)setErrorMessage(error instanceof Error?error.message:'Older history could not be loaded.');}
    finally{if(stamp===loadId.current)setHistoryBusy(false);}
  };
  const submitAction = async (event: FormEvent<HTMLFormElement>, action: string, extras: Record<string, unknown> = {}) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const values: Record<string, unknown> = { action, ...extras };
    formData.forEach((value, key) => { values[key] = String(value).trim(); });
    setBusy(true); setMessage(''); setErrorMessage('');
    try {
      if(action==='submit_news'){values.photoId=newsPhotoId||null;if(reporterState?.accountType!=='student')values.audience='regular';}
      const result = await productAction<{ message?: string; data?: { id?: string; status?: string } }>(values);
      setMessage(result?.message ?? 'Saved successfully.');
      form.reset();
      if(action==='create_community_post')setCommunityPostDraft('');
      if(action==='submit_news')setNewsPhotoId('');
      await load();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The request could not be completed.');
    } finally { setBusy(false); }
  };
  const handleApplyReporter = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const note = String(new FormData(form).get('note') ?? '').trim();
    setBusy(true); setReporterMessage('');
    try {
      const result = await applyNewsReporter(note || undefined);
      setReporterMessage(result.message ?? 'Your reporter application was sent for review.');
      form.reset();
      await load();
    } catch (error) {
      setReporterMessage(error instanceof Error ? error.message : 'Your reporter application could not be submitted.');
    } finally { setBusy(false); }
  };
  const staffDecision = async (payload: Record<string, unknown>, promptLabel: string, fallback: string) => {
    const reason = window.prompt(promptLabel, fallback);
    if (reason === null) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5) { setErrorMessage('Please enter a reason of at least five characters.'); return; }
    await runAction({ ...payload, reason: trimmed }, 'The review decision was saved and recorded.');
  };
  const runAction = async (payload: Record<string, unknown>, success: string, afterSuccess?: () => void) => {
    setBusy(true); setMessage(''); setErrorMessage('');
    try { await productAction(payload); setMessage(success); await load(); afterSuccess?.(); }
    catch (error) { setErrorMessage(error instanceof Error ? error.message : 'The request could not be completed.'); }
    finally { setBusy(false); }
  };
  const joinCommunity = async (community: Community) => {
    if (busy) return;
    setBusy(true); setMessage(''); setErrorMessage('');
    try {
      const result = await productAction<{data:{status:string}}>({action:'join_community',communityId:community.id});
      if (result.data?.status !== 'active') throw new Error('The server did not confirm your membership. Please try again.');
      setMemberships(current => [...current.filter(item => item.community_id !== community.id), {community_id:community.id,status:'active'}]);
      setSelectedCommunityId(community.id);
      setMessage(`You joined ${community.name}.`);
      try { setPosts(await fetchCommunityPosts()); }
      catch { setErrorMessage(`You joined ${community.name}, but its posts could not be loaded. Please retry the group. Your membership is saved.`); }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The community could not be joined. Please try again.');
    } finally { setBusy(false); }
  };
  const naira = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(kobo / 100);
  const selectedCommunity = communities.find(community => community.id === selectedCommunityId) ?? null;
  const normalizedCommunitySearch = communitySearch.trim().toLocaleLowerCase();
  const communityCategories = [...new Set(communities.map(community => community.category_key).filter(Boolean))].sort((a,b) => a.localeCompare(b));
  const filteredCommunities = communities.filter(community => {
    const matchesCategory = communityCategory === 'all' || community.category_key === communityCategory;
    const searchable = `${community.name} ${community.description} ${community.category_key} ${community.slug}`.toLocaleLowerCase();
    return matchesCategory && (!normalizedCommunitySearch || searchable.includes(normalizedCommunitySearch));
  });
  const selectedService = services.find(service => service.id === selectedServiceId) ?? null;
  const audienceNews = news.filter(item => reporterState?.accountType === 'student' || item.audience !== 'student');
  const selectedNews = audienceNews.find(article => article.id === selectedNewsId) ?? news.find(article => article.id === selectedNewsId) ?? null;
  useEffect(() => { if (selectedNewsId) { window.scrollTo({top:0,behavior:'instant'}); document.getElementById('news-detail-title')?.focus({preventScroll:true}); } }, [selectedNewsId]);
  const selectedCampaign = campaigns.find(campaign => campaign.id === selectedCampaignId) ?? null;
  useEffect(() => { if (selectedCampaignId) { window.scrollTo({top:0,behavior:'instant'}); document.getElementById('earn-campaign-detail-title')?.focus({preventScroll:true}); } }, [selectedCampaignId]);
  useEffect(() => { if (selectedServiceId) { window.scrollTo({top:0,behavior:'instant'}); document.getElementById('service-detail-title')?.focus({preventScroll:true}); } }, [selectedServiceId]);
  const selectedCommunityPosts = posts.filter(post => post.community_id === selectedCommunityId).sort((a, b) => communityFeedSort === 'newest' ? new Date(b.created_at).getTime() - new Date(a.created_at).getTime() : new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const normalizedCommunityPostSearch = communityPostSearch.trim().toLocaleLowerCase();
  const filteredCommunityPosts = selectedCommunityPosts.filter(post => !normalizedCommunityPostSearch || `${post.author_name ?? ''} ${post.body}`.toLocaleLowerCase().includes(normalizedCommunityPostSearch));
  const refreshCommunityFeed = async () => {
    if (communityFeedRefreshing) return;
    setCommunityFeedRefreshing(true);
    try {
      setPosts(await fetchCommunityPosts());
      setMessage('Group discussions are up to date.');
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Group discussions could not be refreshed.');
    } finally {
      setCommunityFeedRefreshing(false);
    }
  };
  useEffect(() => { if (selectedCommunityId) { window.scrollTo({top:0,behavior:'instant'}); document.getElementById('community-channel-title')?.focus({preventScroll:true}); } }, [selectedCommunityId]);
  const openReport = (targetType: ReportTargetType, targetId: string, title: string) => { if (!user) { setErrorMessage('Sign in before reporting content.'); onAccount(); return; } setSelectedReport({ targetType, targetId, title }); setReportReason('other'); setReportDetails(''); setMessage(''); setErrorMessage(''); };
  const sendReport = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!selectedReport) return; setReportBusy(true); setMessage(''); setErrorMessage(''); try { await submitReport({ targetType: selectedReport.targetType, targetId: selectedReport.targetId, reasonCode: reportReason, details: reportDetails.trim() }); setMessage('Thanks. Your report has been sent to the review team.'); setSelectedReport(null); setReportDetails(''); } catch (error) { setErrorMessage(error instanceof Error ? error.message : 'The report could not be sent.'); } finally { setReportBusy(false); } };

  return <div className="product-area-layout">
    <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} topic={area}/>
    {area === 'services'
      ? <div className="product-area-compact-help"><button type="button" className="text-button" onClick={() => setHelpOpen(true)}><CircleHelp size={16}/> Help</button></div>
      : <section className="product-section-heading"><div className="product-section-label"><span className="product-section-icon">{copy.icon}</span><p>{area === 'communities' ? 'Connect with people in your field' : area === 'news' ? 'Latest stories and updates' : area === 'earn' ? 'Browse paid surveys and testing' : 'Browse official campaign links'}</p></div><button type="button" className="text-button" onClick={() => setHelpOpen(true)}><CircleHelp size={17}/> Help</button></section>}
    {message && <div className="product-status-message" role="status">{message}</div>}
    {errorMessage && <div className="product-status-message error" role="alert">{errorMessage}<button type="button" className="outline-button" disabled={loading} onClick={() => void load()}>Retry</button></div>}
    {user && !adultVerified && area !== 'services' && <div className="product-status-message">Complete account verification before posting, messaging, applying to campaigns or requesting payouts.</div>}
    {!loading && area === 'earn' && !user && <SignInPrompt onAccount={onAccount}/>}
    {loading && <div className="product-empty" role="status">Loading this section…</div>}
    {!loading && sectionReady && area === 'services' && <div className="product-workspace">
      {selectedService ? <>
        <section className="panel product-workspace-panel service-detail-hero">
          <button type="button" className="text-button service-detail-back" onClick={() => setSelectedServiceId('')}><ArrowLeft size={16}/> All services</button>
          <div className="service-detail-meta"><span className="product-data-pill">{selectedService.category_key}</span><span className="product-data-pill">{selectedService.broad_area}</span><span className="product-data-pill">Reviewed listing</span></div>
          <h2 id="service-detail-title" tabIndex={-1}>{selectedService.business_name}</h2>
          <p className="service-detail-description">{selectedService.description}</p>
          {selectedService.price_note && <div className="service-price-note"><b>Price guide</b><span>{selectedService.price_note}</span></div>}
          <div className="service-detail-safety"><MessageCircle size={17}/><p>Keep your first conversation in Project Signal. Don't share passwords, one-time codes or payment details with a provider.</p></div>
          <div className="service-detail-actions">
            {user && adultVerified ? <button type="button" className="primary-button" onClick={() => document.getElementById('service-inquiry-message')?.focus()}>Ask this provider <ArrowRight size={15}/></button>
            : user ? <button type="button" className="primary-button" onClick={onAccount}>Verify account to contact provider</button>
            : <button type="button" className="primary-button" onClick={onAccount}>Sign in to contact provider</button>}
            <button type="button" className="text-button" onClick={() => openReport('service_listing',selectedService.id,selectedService.business_name)}><Flag size={13}/> Report listing</button>
          </div>
        </section>
        <section className="panel product-workspace-panel service-detail-reviews">
          <div className="community-channel-section-heading"><div><h3>Customer reviews</h3><p>Reviews are checked before they appear publicly.</p></div><span className="product-data-pill">{serviceReviews.filter(review => review.listing_id === selectedService.id).length} reviews</span></div>
          {serviceReviews.filter(review => review.listing_id === selectedService.id).length ? <div className="product-list-stack">{serviceReviews.filter(review => review.listing_id === selectedService.id).map(review => <article className="product-list-row" key={review.id}><div><p className="service-review-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</p><p>{review.review_text}</p><time>{new Date(review.created_at).toLocaleDateString()}</time></div><span className="product-data-pill">Reviewed</span></article>)}</div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><MessageCircle size={23}/></div><h4>No reviews yet</h4><p>Verified customers can leave a review after completing an inquiry.</p></div>}
        </section>
        {user && adultVerified && <section className="panel product-workspace-panel service-inquiry-panel">
          <h3>Message the provider</h3><p>Describe what you need and ask a clear question. Your inquiry stays private in the app.</p>
          <form className="product-workspace-form" onSubmit={e => void submitAction(e,'create_service_inquiry',{listingId:selectedService.id})}>
            <label>Your message<textarea id="service-inquiry-message" name="message" required minLength={8} maxLength={2000} placeholder="Hi, I'm interested in your service. Could you tell me more about…"/></label>
            <div className="service-inquiry-actions"><button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Send private inquiry'} <ArrowRight size={15}/></button><button type="button" className="text-button" onClick={() => setSelectedServiceId('')}>Cancel</button></div>
          </form>
        </section>}        {user && serviceInquiries.filter(inquiry => inquiry.listing_id === selectedService.id).length > 0 && <section className="panel product-workspace-panel service-detail-conversation">
          <h3>Your conversation with this provider</h3>
          {serviceInquiries.filter(inquiry => inquiry.listing_id === selectedService.id).map(inquiry => <article className="service-conversation-thread" key={inquiry.id}>
            <div className="product-data-meta"><span className="product-data-pill">{formatStatus(inquiry.status)}</span><span>{inquiry.subject}</span></div>
            {inquiry.messages.map(item => <p className="service-message-bubble" key={item.id}><b>{item.sender_id === user.id ? 'You' : 'Provider'}:</b> {item.body}</p>)}
            {adultVerified && ['open','accepted'].includes(inquiry.status) && <form className="product-workspace-form" onSubmit={event => void submitAction(event,'send_service_message',{inquiryId:inquiry.id})}><label>Reply<textarea name="message" required minLength={1} maxLength={2000}/></label><button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Send reply'}</button></form>}
          </article>)}
        </section>}

      </> : <>
        <section className="panel product-workspace-panel">{services.length ? <div className="product-workspace-grid">{services.map(item => <article className="product-data-card service-directory-card" key={item.id}><div className="product-data-meta"><span className="product-data-pill">{item.category_key}</span><span>{item.broad_area}</span></div><h3>{item.business_name}</h3><p>{item.description}</p>{item.price_note && <p><b>Price guide:</b> {item.price_note}</p>}{serviceReviews.filter(r => r.listing_id === item.id).slice(0,1).map(r => <p key={r.id}><b>{'★'.repeat(r.rating)}</b> {r.review_text}</p>)}<button type="button" className="primary-button" onClick={() => setSelectedServiceId(item.id)}>View service <ArrowRight size={15}/></button></article>)}</div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><Store size={23}/></div><h4>No approved services yet</h4><p>Listings appear here after review. You can submit a service below.</p></div>}</section>
        {user&&ownedServices.length>0&&<section className="panel product-workspace-panel"><h3>Your service listings</h3><p>Changes to public listings return to review before appearing again. Withdrawal removes the listing from public browsing without deleting its history.</p><div className="product-list-stack">{ownedServices.map(item=><article className="product-data-card" key={item.id}><div className="product-data-meta"><span className="product-data-pill">{formatStatus(item.status)}</span><span>{item.category_key} · {item.broad_area}</span></div><h4>{item.business_name}</h4>{item.review_reason&&<p>Reviewer note: {item.review_reason}</p>}{item.status!=='withdrawn'&&item.status!=='suspended'&&<><form className="product-workspace-form" onSubmit={event=>void submitAction(event,'manage_owned_service_listing',{id:item.id,mode:'edit'})}><label>Business or service name<input name="businessName" required minLength={2} maxLength={120} defaultValue={item.business_name}/></label><label>Category<select name="category" required defaultValue={item.category_key}>{['Home repairs','Learning','Events','Transport','Food','Technology','Personal services','Other'].map(category=><option key={category}>{category}</option>)}</select></label><label>What do you offer?<textarea name="description" required minLength={20} maxLength={1600} defaultValue={item.description}/></label><label>Broad area<input name="area" required minLength={2} maxLength={80} defaultValue={item.broad_area}/></label><label>Price guide<input name="priceNote" maxLength={160} defaultValue={item.price_note??''}/></label><button className="primary-button" disabled={busy}>Save changes and send for review</button></form><button type="button" className="text-button" disabled={busy} onClick={()=>{if(window.confirm('Withdraw this service listing? It will no longer appear in public browsing.'))void runAction({action:'manage_owned_service_listing',id:item.id,mode:'withdraw'},'Your service listing has been withdrawn.');}}>Withdraw listing</button></>}</article>)}</div>{olderServices&&<button type="button" className="outline-button" disabled={historyBusy} onClick={()=>void loadOlderHistory('services')}>{historyBusy?'Loading…':'Load older listings'}</button>}</section>}
        <section className="panel product-workspace-panel"><h3>List your service</h3>{user && adultVerified ? <form className="product-workspace-form" onSubmit={e => void submitAction(e, 'create_service_listing')}><label>Business or service name<input name="businessName" required minLength={2} maxLength={120} /></label><label>Category<select name="category" required defaultValue=""><option value="" disabled>Choose a category</option>{['Home repairs','Learning','Events','Transport','Food','Technology','Personal services','Other'].map(x => <option key={x}>{x}</option>)}</select></label><label>What do you offer?<textarea name="description" required minLength={20} maxLength={1600}/></label><label>Broad area, such as Yaba or Ikeja<input name="area" required minLength={2} maxLength={80}/></label><label>Price guide (optional)<input name="priceNote" maxLength={160} placeholder="e.g. Prices depend on the job"/></label><button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Send for review'} <ArrowRight size={15}/></button></form> : user ? <div className="product-empty">Service listings are locked until your account has been independently age-verified.</div> : <SignInPrompt onAccount={onAccount}/>}</section>
        {user && <section className="panel product-workspace-panel"><h3>Service messages</h3><p>Messages stay in the app. If you block someone, new messages between you will be stopped.</p>{serviceInquiries.length ? <div className="product-list-stack">{serviceInquiries.map(inquiry => <article className="product-data-card" key={inquiry.id}><div className="product-data-meta"><span className="product-data-pill">{formatStatus(inquiry.status)}</span><span>{inquiry.listing_name}</span></div><h3>{inquiry.subject}</h3>{inquiry.messages.map(m => <p key={m.id}><b>{m.sender_id === user?.id ? 'You' : 'Other participant'}:</b> {m.body}</p>)}{adultVerified && ['open','accepted'].includes(inquiry.status) && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'send_service_message',{inquiryId:inquiry.id})}><label>Reply<textarea name="message" required minLength={1} maxLength={2000}/></label><button className="primary-button" disabled={busy}>Send reply</button></form>}{adultVerified && inquiry.provider_id === user?.id && inquiry.status === 'open' && <button type="button" className="primary-button" disabled={busy} onClick={() => void runAction({action:'update_service_inquiry_status',inquiryId:inquiry.id,status:'accepted'},'You accepted the inquiry.')}>Accept inquiry</button>}{adultVerified && inquiry.requester_id === user?.id && inquiry.status === 'accepted' && <button type="button" className="primary-button" disabled={busy} onClick={() => void runAction({action:'update_service_inquiry_status',inquiryId:inquiry.id,status:'completed'},'Marked as completed. You can now leave an eligible review.')}>Mark completed</button>}{inquiry.requester_id === user?.id && inquiry.status === 'completed' && inquiry.has_review && <span className="product-data-pill">Review sent for moderation</span>}{adultVerified && inquiry.requester_id === user?.id && inquiry.status === 'completed' && !inquiry.has_review && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'submit_service_review',{listingId:inquiry.listing_id,inquiryId:inquiry.id})}><label>Rating<select name="rating" required defaultValue="5"><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Okay</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label><label>Your review<textarea name="reviewText" required minLength={8} maxLength={800}/></label><button className="primary-button" disabled={busy}>Send review for moderation</button></form>}</article>)}</div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><MessageCircle size={23}/></div><h4>No service conversations yet</h4><p>When you ask a provider about a listing, your private messages and replies will appear here.</p></div>}</section>}
      </>}
    </div>}
    {!loading && sectionReady && area === 'communities' && <div className="product-workspace community-workspace">
      {selectedCommunity ? <>
        <section className="panel product-workspace-panel community-channel-hero">
          <CommunityCover className="community-channel-cover" visual={communityVisual(selectedCommunity.slug)}/>
          <button type="button" className="text-button community-back" onClick={() => setSelectedCommunityId('')}><ArrowLeft size={16}/> All communities</button>
          <div className="community-channel-meta"><span className="product-data-pill">{selectedCommunity.category_key}</span><span className="product-data-pill">{selectedCommunity.access_type === 'open' ? 'Open community' : 'Work-verified group'}</span><span className="product-data-pill">You are a member</span></div>
          <h2 id="community-channel-title" tabIndex={-1}>{selectedCommunity.name}</h2>
          <p>{selectedCommunity.description}</p>
          <details className="community-channel-rules"><summary>Read community rules</summary><p>{selectedCommunity.rules}</p></details>
          <div className="community-channel-actions">
            <button type="button" className="outline-button" disabled={busy} onClick={() => void runAction({action:'leave_community',communityId:selectedCommunity.id},'You left this community.',() => setSelectedCommunityId(''))}>Leave group</button>
            <button type="button" className="text-button" onClick={() => openReport('community',selectedCommunity.id,selectedCommunity.name)}><Flag size={13}/> Report community</button>
          </div>
        </section>
        <section className="panel product-workspace-panel community-channel-feed">
          <div className="community-channel-section-heading"><div><h3>Group discussions</h3><p>Posts shared by people in {selectedCommunity.name}.</p></div><div className="community-feed-tools"><span className="product-data-pill">{filteredCommunityPosts.length} of {selectedCommunityPosts.length} posts</span><label className="community-feed-sort"><span>Sort</span><span className="community-select-box community-sort-select"><select aria-label="Sort group discussions" value={communityFeedSort} onChange={event => setCommunityFeedSort(event.target.value as 'newest' | 'oldest')}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select><ChevronDown size={15} aria-hidden="true"/></span></label><button type="button" className="outline-button community-feed-refresh" disabled={communityFeedRefreshing || loading} onClick={() => void refreshCommunityFeed()}>{communityFeedRefreshing ? 'Refreshing…' : 'Refresh feed'}</button></div></div>
          <div className="community-post-search" role="search" aria-label="Search group discussions"><label className="community-filter-field"><span>Search discussions</span><span className="community-search-box"><Search size={16} aria-hidden="true"/><input type="search" aria-label="Search discussions" placeholder="Search posts or members" value={communityPostSearch} onChange={event => setCommunityPostSearch(event.target.value)}/></span></label></div>
          {filteredCommunityPosts.length ? <div className="product-list-stack">{filteredCommunityPosts.map(post => <article className="product-list-row community-post-row" key={post.id}><div><h4>{post.author_name || 'Community member'}</h4><p className="community-post-date">{new Date(post.created_at).toLocaleString()}</p><p>{post.body}</p><div className="community-post-actions"><button type="button" className="text-button" onClick={() => openReport('community_post',post.id,`Post in ${post.community_slug}`)}><Flag size={13}/> Report post</button>{!post.is_own && <button type="button" className="text-button" disabled={busy} onClick={() => void runAction({action:'block_user_from_post',postId:post.id},'Member blocked.')}>Block member</button>}</div></div><span className="product-data-pill">Published</span></article>)}</div> : <div className="empty-state compact-empty community-channel-empty" role="status"><div className="empty-illustration"><MessageCircle size={23}/></div><h4>{selectedCommunityPosts.length ? 'No discussions match your search' : 'No posts in this group yet'}</h4><p>{selectedCommunityPosts.length ? 'Try another word or search for a member name.' : 'Start a useful discussion or share an update with this community.'}</p>{communityPostSearch && <button type="button" className="text-button" onClick={() => setCommunityPostSearch('')}>Clear search</button>}</div>}
        </section>
        {user && adultVerified && <section className="panel product-workspace-panel community-channel-compose">
          <h3>Start a conversation</h3><p>Keep posts respectful and avoid sharing private details about yourself or other people.</p>
          <form className="product-workspace-form" onSubmit={e => void submitAction(e,'create_community_post',{communityId:selectedCommunity.id})}>
            <label>Your message<textarea name="body" required minLength={1} maxLength={2400} value={communityPostDraft} onChange={event => setCommunityPostDraft(event.target.value)} placeholder="Share a useful idea, question or update with this community."/></label>
            {communityPostDraft.length >= 2200 && <p className="community-composer-count" aria-live="polite">{communityPostDraft.length.toLocaleString()} / 2,400 characters</p>}
            <button className="primary-button" disabled={busy || !communityPostDraft.trim()}>{busy ? 'Posting…' : 'Post to community'} <ArrowRight size={15}/></button>
          </form>
        </section>}
      </> : <>
        <section className="panel product-workspace-panel community-directory">
          <div className="community-discovery-controls" role="search" aria-label="Find a group">
            <label className="community-filter-field"><span>Search groups</span><span className="community-search-box"><Search size={16} aria-hidden="true"/><input type="search" aria-label="Search groups" value={communitySearch} onChange={event => setCommunitySearch(event.target.value)} placeholder="Search groups or topics"/></span></label>
            <div className="community-filter-field" role="group" aria-label="Filter groups by category"><span>Category</span><div className="community-category-chips"><button type="button" className="community-category-chip" aria-pressed={communityCategory === 'all'} onClick={() => setCommunityCategory('all')}>All categories</button>{communityCategories.map(category => <button type="button" key={category} className="community-category-chip" aria-pressed={communityCategory === category} onClick={() => setCommunityCategory(category)}>{category}</button>)}</div></div>
            <p className="community-discovery-count" role="status">Showing {filteredCommunities.length} of {communities.length} groups</p>
          </div>
          {filteredCommunities.length ? <div className="product-workspace-grid community-directory-grid">{filteredCommunities.map(c => {
            const membership = memberships.find(m => m.community_id === c.id);
            const request = occupationAccess?.requests?.find(r => r.community_id === c.id);
            const isProfessional = c.access_type === 'occupation_verified';
            const isReportersGroup = c.access_type === 'news_reporter_verified';
            const restrictedMembership = ['muted','removed','banned'].includes(membership?.status ?? '');
            return <article className="product-data-card community-directory-card" key={c.id}>
              <div className="community-directory-top">
                <CommunityCover className="community-directory-cover" visual={communityVisual(c.slug)}/>
                <div className="community-directory-copy">
                  <h3>{c.name}</h3>
                  <p className="community-directory-description">{c.description}</p>
                </div>
              </div>
              <div className="product-data-meta community-directory-badges"><span className="product-data-pill">{c.category_key}</span><span className="product-data-pill">{isReportersGroup ? 'Approved reporters' : isProfessional ? 'Work verification required' : 'Open community'}</span></div>
              <details className="community-directory-rules"><summary>Group rules</summary><p>{c.rules}</p></details>
              {user ? <div className="community-directory-actions">
                <span className="product-data-pill">{membership?.status === 'active' ? 'Member' : membership?.status === 'muted' ? 'Posting restricted' : membership?.status === 'banned' ? 'Removed from group' : membership?.status === 'removed' ? 'Access removed' : request?.status === 'pending' ? 'Waiting for review' : request?.status === 'rejected' ? 'Request declined' : request?.status === 'revoked' ? 'Work verification expired' : request?.status === 'approved' ? 'Approved to join' : 'Not joined'}</span>
                {membership?.status === 'active' ? <button type="button" className="primary-button" onClick={() => setSelectedCommunityId(c.id)}>Open group <ArrowRight size={15}/></button>
                : restrictedMembership ? <span className="settings-help">Contact a moderator if you think this is a mistake.</span>
                : isReportersGroup ? reporterState?.status === 'approved'
                  ? <button type="button" className="primary-button" disabled={busy || !adultVerified} onClick={() => void joinCommunity(c)}>Join Reporters group</button>
                  : <span className="settings-help">For approved reporters</span>
                : !isProfessional ? <button type="button" className="primary-button" disabled={busy || !adultVerified} onClick={() => adultVerified ? void joinCommunity(c) : onAccount()}>{adultVerified ? 'Join community' : 'Verify account to join'}</button>
                : request?.status === 'approved' ? <button type="button" className="primary-button" disabled={busy || !adultVerified || !occupationAccess?.eligible} onClick={() => void joinCommunity(c)}>Join group</button>
                : request?.status === 'pending' ? <span className="settings-help">Your request is waiting for a moderator.</span>
                : !occupationAccess?.eligible ? <button type="button" className="primary-button" onClick={() => onAccount()}>Verify your work first</button>
                : <button type="button" className="primary-button" disabled={busy || !adultVerified} onClick={() => void runAction({ action: 'request_community_occupation_access', communityId: c.id }, `Your request to join ${c.name} has been sent.`)}>{request?.status === 'rejected' || request?.status === 'revoked' ? 'Request access again' : 'Request to join'}</button>}
              </div> : <button type="button" className="primary-button" onClick={onAccount}>Sign in to join</button>}
              {isProfessional && request?.status === 'rejected' && request.review_reason && <p className="settings-help">Reason: {request.review_reason}</p>}
              {isProfessional && request?.status === 'revoked' && <p className="settings-help">Your group access was removed because your work verification is no longer active. Complete verification again before requesting access.</p>}
              {user && <button type="button" className="text-button community-directory-report" onClick={() => openReport('community',c.id,c.name)}><Flag size={12}/> Report group</button>}
            </article>;
          })}</div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><UsersRound size={23}/></div><h4>{communities.length ? 'No groups match your search' : 'No communities available yet'}</h4><p>{communities.length ? 'Try another name or choose a different category.' : 'Community groups will appear here when they are published. Check back for new groups.'}</p>{(communitySearch || communityCategory !== 'all') && <button type="button" className="text-button" onClick={() => { setCommunitySearch(''); setCommunityCategory('all'); }}>Clear filters</button>}</div>}
        </section>
        {user && !adultVerified && <div className="product-empty">Complete account verification in Profile before joining a group or posting. You can still read the rules and report harmful content.</div>}
        {user && blockedUsers.length > 0 && <section className="panel product-workspace-panel"><h3>Blocked members</h3><p>Blocked members are hidden from the feeds covered by this setting. Unblocking allows their content to appear again.</p>{blockedUsers.map(blocked => <article className="product-list-row" key={blocked.blocked_id}><div><h4>Member {blocked.blocked_id.slice(0,8)}</h4><p>Blocked {new Date(blocked.created_at).toLocaleDateString()}</p></div><button type="button" className="text-button" disabled={busy} onClick={() => void runAction({action:'unblock_user',userId:blocked.blocked_id},'Member unblocked.')}>Unblock</button></article>)}</section>}
        {user && adultVerified && staffQueue?.roles?.some((role: string) => ['community_moderator','admin'].includes(role)) && <section className="panel product-workspace-panel"><h3>Create a community draft</h3><p>Another moderator must review and publish the draft before people can join.</p><form className="product-workspace-form" onSubmit={e => void submitAction(e,'create_community')}><label>Community name<input name="name" required minLength={3} maxLength={100}/></label><label>Short address<input name="slug" required minLength={3} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="e.g. lagos-designers"/></label><label>Category<input name="category" required minLength={2} maxLength={80}/></label><label>Description<textarea name="description" required minLength={20} maxLength={800}/></label><label>Rules<textarea name="rules" required minLength={20} maxLength={2400}/></label><button className="primary-button" disabled={busy}>Save draft</button></form></section>}
      </>}
    </div>}
    {!loading && sectionReady && area === 'news' && <div className="product-workspace news-workspace">
      <section className="panel product-workspace-panel news-feed-panel">
        {selectedNews ? <>
          <button type="button" className="text-button news-detail-back" onClick={() => setSelectedNewsId('')}><ArrowLeft size={16}/> All stories</button>
          <article className="news-detail-shell">
            <header className="news-detail-header">
              <div className="news-detail-kicker"><span><Newspaper size={14}/></span> PROJECT SIGNAL NEWS</div>
              <div className="news-detail-meta"><span className="product-data-pill">{selectedNews.category_key}</span><time dateTime={selectedNews.published_at}>{new Date(selectedNews.published_at).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})}</time><span className={`news-status-tag status-${selectedNews.status}`}>{selectedNews.status === 'retracted' ? 'Retracted' : selectedNews.status === 'corrected' ? 'Corrected' : 'Published'}</span></div>
              <h2 id="news-detail-title" tabIndex={-1}>{selectedNews.title}</h2>
              <div className="news-detail-rule"><span/></div>
            </header>
            {selectedNews.status === 'retracted' ? <div className="news-retraction-notice"><ShieldCheck size={18}/><div><b>Story withdrawn</b><p>{selectedNews.retraction_note || 'This story has been withdrawn by the editorial team.'}</p></div></div> : <>
              {selectedNews.status === 'corrected' && <div className="news-correction-notice"><ShieldCheck size={17}/><p><b>Correction notice</b> This story has been updated since publication.</p></div>}
              {user && selectedNews.has_photo && <div className="news-detail-photo"><PrivatePhoto id={selectedNews.id} article/></div>}
              <div className="news-detail-body">{selectedNews.body.split(/\n{2,}/).map((paragraph,index)=><p key={index}>{paragraph}</p>)}</div>
              {selectedNews.source_url && <a className="news-source-link" href={selectedNews.source_url} target="_blank" rel="noopener noreferrer">View original source <ArrowRight size={15}/></a>}
            </>}
            <div className="news-detail-footer">
              <span><ShieldCheck size={15}/> Editorially reviewed</span>
              {user && <button type="button" className="text-button" onClick={() => openReport('news_article',selectedNews.id,selectedNews.title)}><Flag size={13}/> Report story</button>}
            </div>
          </article>
          {user && staffQueue?.roles?.some((role: string) => ['editor','admin'].includes(role)) && selectedNews.status !== 'retracted' && <section className="panel product-workspace-panel news-editor-tools"><h3>Editorial actions</h3><form className="product-workspace-form" onSubmit={e => void submitAction(e,'revise_news_article',{id:selectedNews.id,revisionType:'correction'})}><label>Corrected headline<input name="title" required minLength={8} maxLength={180} defaultValue={selectedNews.title}/></label><label>Corrected story<textarea name="body" required minLength={40} maxLength={8000} defaultValue={selectedNews.body}/></label><label>Reason for correction<textarea name="reason" required minLength={8} maxLength={1000}/></label><button className="primary-button" disabled={busy}>Publish correction</button></form><form className="product-workspace-form" onSubmit={e => void submitAction(e,'revise_news_article',{id:selectedNews.id,revisionType:'retraction'})}><label>Reason to retract<textarea name="reason" required minLength={8} maxLength={1000}/></label><button className="text-button" disabled={busy}>Retract story</button></form></section>}
        </> : <>
          <div className="compact-section-head"><div className="compact-section-head-copy"><span className="eyebrow">NEWS</span><h2>Reviewed news</h2><p>Stories checked by editors.</p></div><span className="compact-section-head-icon"><Newspaper size={20}/></span></div>
          {audienceNews.length ? <div className="news-story-grid">{placeFeedAds(audienceNews, newsAds).map(entry => entry.type === 'item' ? <article className="news-story-card" key={entry.item.id}>
            <div className="news-story-card-top"><span className="product-data-pill">{entry.item.category_key}</span><span className="product-data-pill">{entry.item.audience === 'student' ? 'Student news' : 'Regular news'}</span><time dateTime={entry.item.published_at}>{new Date(entry.item.published_at).toLocaleDateString()}</time></div>
            <h3>{entry.item.title}</h3>
            <p>{entry.item.status === 'retracted' ? entry.item.retraction_note || 'This story has been withdrawn.' : entry.item.body.slice(0,210) + (entry.item.body.length>210?'…':'')}</p>
            <div className="news-story-card-footer"><span className={`news-status-tag status-${entry.item.status}`}>{entry.item.status === 'retracted' ? 'Retracted' : entry.item.status === 'corrected' ? 'Corrected' : 'Published'}</span><button type="button" className="primary-button" onClick={() => setSelectedNewsId(entry.item.id)}>Read story <ArrowRight size={15}/></button></div>
          </article> : <SponsoredFeedCard key={entry.key} ad={entry.ad}/>)} </div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><Newspaper size={23}/></div><h4>No reviewed stories yet</h4><p>Stories appear here after editorial review.</p></div>}
        </>}
      </section>
      <section className="panel product-workspace-panel news-submit-panel">
        <div className="section-title-line"><div><span className="eyebrow">REPORTERS</span><h3>{reporterState?.status === 'approved' ? 'Send a story for review' : 'Become a news reporter'}</h3><p>{reporterState?.status === 'approved' ? 'Approved reporters submit stories for editorial review.' : 'News is read-only unless your reporter application is approved.'}</p></div>{reporterState?.status === 'approved' && <button type="button" className="text-button" onClick={() => onArea('communities')}>Reporters group <ArrowRight size={14}/></button>}</div>
        {reporterMessage && <p className="product-status-message" role="status">{reporterMessage}</p>}
        {!user ? <SignInPrompt onAccount={onAccount}/>
          : !adultVerified ? <div className="product-empty">Complete independent account verification before applying as a reporter.</div>
          : reporterState?.status === 'approved' ? <form className="product-workspace-form" onSubmit={e => void submitAction(e, 'submit_news')}>
            <label>Headline<input name="title" required minLength={8} maxLength={180}/></label>
            <label>Category<select name="category" required defaultValue=""><option value="" disabled>Choose a category</option>{['Community','Education','Business','Public services','Technology','Other'].map(x => <option key={x}>{x}</option>)}</select></label>
            {reporterState.accountType === 'student' && <label htmlFor="news-audience">Audience<select id="news-audience" name="audience" defaultValue="regular"><option value="regular">Regular news</option><option value="student">Student news</option></select></label>}
            <label>Story<textarea name="body" required minLength={40} maxLength={8000}/></label>
            <label>Source link (HTTPS, optional)<input name="sourceUrl" type="url" placeholder="https://…"/></label>
            <label>Story photo (optional)<input aria-label="Story photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file||busy)return;setBusy(true);setErrorMessage('');void uploadAppPhoto(file,{purpose:'news'}).then(id=>{setNewsPhotoId(id);setMessage('Photo attached privately for editorial review.');}).catch(err=>setErrorMessage(err instanceof Error?err.message:'Photo upload failed.')).finally(()=>setBusy(false));}}/></label>
            {newsPhotoId&&<button type="button" className="text-button" disabled={busy} onClick={()=>setNewsPhotoId('')}>Remove attached photo</button>}
            <button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Send to editors'} <ArrowRight size={15}/></button>
          </form>
          : reporterState?.status === 'pending_review' ? <div className="product-empty" role="status">Your reporter application is waiting for review.</div>
          : <form className="product-workspace-form" onSubmit={e => void handleApplyReporter(e)}>
            {reporterState?.status === 'rejected' && reporterState.reviewReason && <p className="settings-help">Reviewer note: {reporterState.reviewReason}</p>}
            <label htmlFor="reporter-application-note">Why do you want to report? (optional)<textarea id="reporter-application-note" name="note" maxLength={1000} placeholder="Share the local topics you can cover responsibly."/></label>
            <button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Apply to become a reporter'} <ArrowRight size={15}/></button>
          </form>}
      </section>
      {user && newsSubmissions.length > 0 && <section className="panel product-workspace-panel"><h3>Your submissions</h3><div className="product-list-stack">{newsSubmissions.map(item => <article className="product-data-card" key={item.id}><div className="product-data-meta"><span className="product-data-pill">{formatStatus(item.status)}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></div><h4>{item.proposed_title}</h4><p>{item.reviewer_reason || 'No editor note yet.'}</p>{item.status==='needs_changes'&&adultVerified&&<form className="product-workspace-form" onSubmit={event=>void submitAction(event,'resubmit_news_submission',{id:item.id})}><p>Update the requested details below. The revised story returns to editorial review; it is not published automatically.</p><label>Headline<input name="title" required minLength={8} maxLength={180} defaultValue={item.proposed_title}/></label><label>Category<select name="category" required defaultValue={item.category_key}>{['Community','Education','Business','Public services','Technology','Other'].map(category=><option key={category}>{category}</option>)}</select></label><label>Story<textarea name="body" required minLength={40} maxLength={8000} defaultValue={item.body}/></label><label>Source link (HTTPS, optional)<input name="sourceUrl" type="url" defaultValue={item.source_url??''}/></label><button className="primary-button" disabled={busy}>Resubmit revised story</button></form>}</article>)}</div>{olderNews&&<button type="button" className="outline-button" disabled={historyBusy} onClick={()=>void loadOlderHistory('news')}>{historyBusy?'Loading…':'Load older submissions'}</button>}</section>}
    </div>}
    {!loading && sectionReady && area === 'earn' && <div className="product-workspace earn-workspace">
      {!user ? <section className="panel product-workspace-panel earn-panel"><h3>Sign in to continue</h3><p>Campaign applications, evidence, approved rewards and payout requests are private to your account.</p><SignInPrompt onAccount={onAccount}/></section> : <>
        <section className="compact-section-head earn-compact-head"><div className="compact-section-head-copy"><span className="eyebrow">EARN</span><h2>Your dashboard</h2><p>Campaigns, applications and approved rewards.</p></div><span className="compact-section-head-icon"><WalletCards size={20}/></span></section>
        <div className="earn-stat-grid earn-compact-stats"><article className="earn-stat-card"><span>Open campaigns</span><strong>{campaigns.length}</strong></article><article className="earn-stat-card"><span>Active applications</span><strong>{applications.length}</strong></article><article className="earn-stat-card"><span>Approved rewards</span><strong>{balance ? naira(balance.available_kobo) : '—'}</strong></article></div>
        {!adultVerified && <div className="product-status-message">Verify your account to apply or withdraw.</div>}
        <section className="panel product-workspace-panel earn-panel earn-campaigns">
          {selectedCampaign ? <>
            <button type="button" className="text-button earn-detail-back" onClick={() => setSelectedCampaignId('')}><ArrowLeft size={16}/> All campaigns</button>
            <div className="earn-detail-shell">
              <div className="earn-detail-ambient" aria-hidden="true"><span/><span/><span/></div>
              <header className="earn-detail-hero">
                <div className="earn-detail-hero-copy">
                  <div className="earn-detail-kicker"><span><Sparkles size={14}/></span> FUNDED OPPORTUNITY <i/></div>
                  <span className="earn-detail-type">{selectedCampaign.campaign_type.replaceAll('_',' ')}</span>
                  <h3 id="earn-campaign-detail-title" tabIndex={-1}>{selectedCampaign.title}</h3>
                  <p>{selectedCampaign.description}</p>
                  <div className="earn-detail-chips"><span><Clock3 size={14}/> Closes {new Date(selectedCampaign.ends_at).toLocaleDateString()}</span><span><ClipboardCheck size={14}/> Review required</span></div>
                </div>
                <aside className="earn-reward-spotlight">
                  <div className="earn-reward-icon"><WalletCards size={21}/></div>
                  <span>REWARD PER APPROVED TASK</span>
                  <strong>{naira(selectedCampaign.reward_kobo)}</strong>
                  <small>Released only after work is reviewed and approved.</small>
                  <div className="earn-reward-shimmer" aria-hidden="true"/>
                </aside>
              </header>
              <div className="earn-detail-section-heading"><div><span>BEFORE YOU APPLY</span><h4>Know what’s expected</h4></div><span className="earn-detail-step">01 — 03</span></div>
              <div className="earn-detail-facts">
                <article className="earn-detail-fact-card"><span className="earn-fact-icon"><UsersRound size={17}/></span><div><b>Who can take part</b><p>{selectedCampaign.eligibility}</p></div></article>
                <article className="earn-detail-fact-card"><span className="earn-fact-icon"><ClipboardCheck size={17}/></span><div><b>Evidence to submit</b><p>{selectedCampaign.evidence_instructions}</p></div></article>
                <article className="earn-detail-fact-card"><span className="earn-fact-icon"><ShieldCheck size={17}/></span><div><b>How rewards work</b><p>Your submission is reviewed against the campaign requirements. Only approved work qualifies for the stated reward.</p></div></article>
              </div>
              <div className="earn-detail-notice"><ShieldCheck size={17}/><p><b>Keep it clear and safe.</b> Read every requirement before starting. Applying does not guarantee acceptance or payment. Never pay a fee or share passwords, one-time codes or wallet recovery phrases to take part.</p></div>
              <div className="earn-detail-actions">
                <div className="earn-detail-action-copy"><b>{applications.some(a => a.campaign_id === selectedCampaign.id) ? 'You’re already in the queue' : adultVerified ? 'Ready to take part?' : 'Verification needed'}</b><small>{applications.some(a => a.campaign_id === selectedCampaign.id) ? 'Follow your application status in My activity.' : adultVerified ? 'Submit your application when you’re ready.' : 'Complete independent adult verification before applying.'}</small></div>
                {applications.some(a => a.campaign_id === selectedCampaign.id) ? <span className="product-data-pill">Already applied</span> : <button type="button" className="primary-button earn-apply-button" disabled={busy || !adultVerified} onClick={() => void runAction({ action: 'apply_campaign', campaignId: selectedCampaign.id, over18: true }, 'Application received. Check My activity for the next step.')}>Apply to take part <ArrowRight size={16}/></button>}
              </div>
              <button type="button" className="text-button earn-report-button" onClick={() => openReport('earning_campaign',selectedCampaign.id,selectedCampaign.title)}><Flag size={13}/> Report campaign</button>
            </div>
          </> : <>
            <h3>Funded campaigns</h3>
            <p>Open a campaign to review its requirements, reward terms and evidence instructions before applying.</p>
            {campaigns.length ? <div className="product-workspace-grid">{placeFeedAds(campaigns, marketAds).map(entry => entry.type === 'item' ? <article className="product-data-card" key={entry.item.id}><div className="product-data-meta"><span className="product-data-pill">{entry.item.campaign_type.replaceAll('_',' ')}</span><time dateTime={entry.item.ends_at}>Closes {new Date(entry.item.ends_at).toLocaleDateString()}</time></div><h3>{entry.item.title}</h3><p>{entry.item.description}</p><p><b>Reward:</b> {naira(entry.item.reward_kobo)} for approved work.</p>{applications.some(a => a.campaign_id === entry.item.id) ? <span className="product-data-pill">Already applied</span> : <span className="product-data-pill">Open for applications</span>}<button type="button" className="primary-button" onClick={() => setSelectedCampaignId(entry.item.id)}>View campaign <ArrowRight size={15}/></button></article> : <SponsoredFeedCard key={entry.key} ad={entry.ad}/>)} </div> : <div className="product-empty">There are no open, fully funded campaigns right now.</div>}
          </>}
          <div className="product-status-message">{adultVerified ? 'Adult eligibility is verified for this account.' : 'Adult verification is required to apply. A self-confirmation checkbox is not enough.'}</div>
        </section>
        <section className="panel product-workspace-panel earn-panel earn-propose"><h3>Propose an earning campaign</h3><p>Rewards are not guaranteed income.</p>{adultVerified ? <form className="product-workspace-form" onSubmit={e => void submitAction(e,'create_campaign')}><label>Campaign title<input name="title" required minLength={8} maxLength={140}/></label><label>Type<select name="campaignType" required defaultValue=""><option value="" disabled>Choose a type</option><option value="survey">Survey</option><option value="app_test">App testing</option><option value="website_test">Website testing</option><option value="game_test">Game testing</option></select></label><label>Description<textarea name="description" required minLength={30} maxLength={3000}/></label><label>Who can take part?<textarea name="eligibility" required minLength={10} maxLength={1000}/></label><label>What evidence is required?<textarea name="evidenceInstructions" required minLength={10} maxLength={1200}/></label><div className="product-workspace-grid"><label>Reward per approved task (NGN)<input name="rewardNaira" type="number" min="1" step="0.01" required/></label><label>Total budget (NGN)<input name="budgetNaira" type="number" min="1" step="0.01" required/></label></div><label>Maximum participants<input name="maxParticipants" type="number" min="1" max="100000" step="1" required/></label><label>Deadline<input name="endsAt" type="datetime-local" required/></label><button className="primary-button" disabled={busy}>Save campaign draft</button></form> : <div className="product-empty">Campaign creation is locked until adult eligibility is independently verified.</div>}</section>
        <section className="panel product-workspace-panel earn-panel earn-activity"><h3>My activity</h3>{applications.length ? <div className="product-list-stack">{applications.map(a => <article className="product-data-card" key={a.id}><div className="product-data-meta"><span className="product-data-pill">{formatStatus(a.status)}</span><time dateTime={a.applied_at}>{new Date(a.applied_at).toLocaleDateString()}</time></div><p>{a.review_reason || 'No review note yet.'}</p>{['declined','evidence_declined'].includes(a.status) && !a.has_appeal && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'submit_campaign_appeal',{applicationId:a.id})}><label>Ask for a review of this decision<textarea name="reason" required minLength={20} maxLength={1600} placeholder="Explain what you think was missed and include relevant context."/></label><button className="primary-button" disabled={busy}>Submit appeal</button></form>}{a.has_appeal && <span className="product-data-pill">Appeal already submitted</span>}{['accepted','in_progress','evidence_declined'].includes(a.status) && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'submit_campaign_evidence',{applicationId:a.id})}><label>Evidence details<textarea name="evidenceText" maxLength={3000} placeholder="Describe what you completed"/></label><label>Evidence link (HTTPS, optional)<input name="evidenceUrl" type="url" placeholder="https://…"/></label><button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Submit evidence'}</button></form>}</article>)}</div> : <div className="product-empty">You have not applied to a campaign yet.</div>}</section>
        <section className="panel product-workspace-panel earn-panel earn-rewards"><h3>Available rewards</h3><div className="product-ledger-total">{balance ? naira(balance.available_kobo) : 'Unavailable'}</div>{rewards.length > 0 ? <div className="product-list-stack">{rewards.slice(0,10).map(r => <article className="product-list-row" key={r.id}><div><h4>{formatStatus(r.entry_type)}</h4><p>{r.note || r.reference} · <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleDateString()}</time></p></div><span className="product-data-pill">{naira(r.amount_kobo)}</span></article>)}</div> : <div className="product-empty">No approved reward entries yet. Rewards are added after completed work has been reviewed.</div>}<form className="product-workspace-form" onSubmit={e => void submitAction(e,'request_payout')}><label>Withdrawal amount in naira<input name="amountNaira" type="number" min="100" max={balance ? Math.floor(balance.available_kobo / 100) : undefined} step="1" required/></label><label>Payout destination<select aria-label="Payout destination" name="destinationRef" required defaultValue=""><option value="" disabled>Select a verified destination</option>{destinations.map(d => <option key={d.id} value={d.provider_ref}>{d.masked_label}</option>)}</select></label>{!destinations.length && <p>No verified payout destination is available. Finance must review and add your destination before you can withdraw.</p>}<div className="product-status-message">{adultVerified ? 'Adult eligibility is verified for this account.' : 'Payout requests remain locked until adult eligibility is independently verified.'}</div><button className="primary-button" disabled={busy || !adultVerified || !destinations.length || !balance || balance.available_kobo < 10000}>{busy ? 'Sending…' : 'Request withdrawal'} <ArrowRight size={15}/></button></form>{payouts.length > 0 ? <div className="product-list-stack">{payouts.map(p => <article className="product-list-row" key={p.id}><div><h4>{naira(p.amount_kobo)}</h4><p>{p.review_reason || 'Waiting for the finance team.'}</p></div><span className="product-data-pill">{formatStatus(p.status)}</span></article>)}</div> : <div className="product-empty">No payout requests yet. Any request you submit will appear here with its review status.</div>}</section>
      </>}
    </div>}
    {!loading && sectionReady && area === 'crypto' && <section className="panel product-workspace-panel"><h3>Official campaign links</h3><p>Never share a recovery phrase or pay a claim fee.</p>{cryptoCampaigns.length ? <div className="product-workspace-grid">{cryptoCampaigns.map(c => <article className="product-data-card" key={c.id}><div className="product-data-meta"><span className="product-data-pill">Reviewed {new Date(c.reviewed_at).toLocaleDateString()}</span>{c.expires_at && <span>Expires {new Date(c.expires_at).toLocaleDateString()}</span>}</div><h3>{c.title}</h3><p>{c.summary}</p><p><b>Known risks:</b> {c.risk_notes}</p><p><b>Official domain:</b> {c.official_domain}</p><a href={c.official_url} target="_blank" rel="noopener noreferrer nofollow">Open official source <ArrowRight size={13}/></a>{user && <button type="button" className="text-button" onClick={() => openReport('crypto_campaign',c.id,c.title)}><Flag size={13}/> Report link</button>}{user && staffQueue?.roles?.some((role: string) => ['editor','moderator','admin'].includes(role)) && <div className="product-data-meta"><button type="button" className="text-button" onClick={() => void runAction({action:'set_crypto_campaign_status',id:c.id,status:'paused'},'Campaign link paused.')}>Pause link</button><button type="button" className="text-button" onClick={() => void runAction({action:'set_crypto_campaign_status',id:c.id,status:'retired'},'Campaign link retired.')}>Retire link</button></div>}</article>)}</div> : <div className="product-empty">No approved campaign links yet.</div>}{user && staffQueue?.roles?.some((role: string) => ['editor','moderator','admin'].includes(role)) && <section className="product-workspace-panel"><h3>Add an official link (draft)</h3><form className="product-workspace-form" onSubmit={e => void submitAction(e,'create_crypto_campaign')}><label>Campaign title<input name="title" required minLength={8} maxLength={140}/></label><label>Summary<textarea name="summary" required minLength={20} maxLength={1600}/></label><label>Official HTTPS link<input name="officialUrl" type="url" required placeholder="https://official.example"/></label><label>Risk notes<textarea name="riskNotes" required minLength={20} maxLength={1200}/></label><label>Expiry (optional)<input name="expiresAt" type="date"/></label><button className="primary-button" disabled={busy}>Save draft for review</button></form></section>}{Array.isArray(staffQueue?.cryptoCampaigns) && staffQueue.cryptoCampaigns.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>Review link: {item.title}</h4><p>{item.official_domain} · {item.official_url}</p><p>{item.risk_notes}</p><button type="button" className="primary-button" disabled={busy} onClick={() => void runAction({action:'set_crypto_campaign_status',id:item.id,status:'published'},'Official link published after review.')}>Publish reviewed link</button></div></article>)}</section>}
    {!isAndroidDevice() && staffQueue && Array.isArray(staffQueue.roles) && staffQueue.roles.some((role: string) => ['admin','moderator','editor','community_moderator','campaign_reviewer','finance_reviewer'].includes(role)) && <section className="panel product-workspace-panel"><h3>Staff review desk</h3><p>Only assigned roles can complete these actions. Every decision needs a reason and is recorded for later review.</p>
      {Array.isArray(staffQueue.serviceListings) && staffQueue.serviceListings.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>{item.business_name}</h4><p>{item.category_key} · {item.broad_area} · {item.description}</p><div className="product-data-meta"><button type="button" className="primary-button" disabled={busy} onClick={() => void staffDecision({action:'review_service_listing',id:item.id,decision:'approve'},'Reason for approving this service','Reviewed against the listing rules.')}>Approve</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_service_listing',id:item.id,decision:'reject'},'Reason for rejecting this service','Does not meet the listing rules.')}>Reject</button></div></div></article>)}
      {Array.isArray(staffQueue.serviceReviews) && staffQueue.serviceReviews.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>Review · {item.rating}/5</h4><p>{item.review_text}</p><div className="product-data-meta"><button type="button" className="primary-button" disabled={busy} onClick={() => void staffDecision({action:'review_service_review',reviewId:item.id,decision:'approve'},'Reason for publishing this review','Review checked against community rules.')}>Publish review</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_service_review',reviewId:item.id,decision:'reject'},'Reason for rejecting this review','Review does not meet the review rules.')}>Reject review</button></div></div></article>)}
      {Array.isArray(staffQueue.communities) && staffQueue.communities.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>Community draft: {item.name}</h4><p>{item.description}</p><details><summary>Review rules</summary><p>{item.rules}</p></details><button type="button" className="primary-button" disabled={busy} onClick={() => void runAction({action:'publish_community',id:item.id},'Community published.')}>Publish community</button></div></article>)}
      {Array.isArray(staffQueue.newsSubmissions) && staffQueue.newsSubmissions.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>News: {item.proposed_title}</h4><p>{item.body}</p>{item.photo_id&&<PrivatePhoto id={item.photo_id}/>} {item.source_url && <a href={item.source_url} target="_blank" rel="noopener noreferrer nofollow">Review source</a>}<div className="product-data-meta"><button type="button" className="primary-button" disabled={busy} onClick={() => void staffDecision({action:'review_news_submission',id:item.id,decision:'approve'},'Reason for approval','Source checked and story reviewed.')}>Publish</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_news_submission',id:item.id,decision:'needs_changes'},'What needs changing?','Please add clearer sourcing or context.')}>Request changes</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_news_submission',id:item.id,decision:'reject'},'Reason for rejection','Could not verify the story.')}>Reject</button></div></div></article>)}
      {Array.isArray(staffQueue.campaigns) && staffQueue.campaigns.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>Campaign: {item.title}</h4><p>Status: {formatStatus(item.status)} · Funding: {item.funding_status} · Budget: {naira(item.budget_kobo)}</p>{item.funding_status !== 'confirmed' && staffQueue.roles.some((role: string) => ['admin','finance_reviewer'].includes(role)) && <form className="product-workspace-form" onSubmit={e => { e.preventDefault(); const fd = new FormData(e.currentTarget); void runAction({action:'confirm_campaign_funding',campaignId:item.id,fundedNaira:fd.get('fundedNaira'),reference:fd.get('reference')},'Funding marked confirmed. It still needs campaign approval before anyone can apply.'); }}><label>Amount independently reconciled (NGN)<input name="fundedNaira" type="number" min="1" step="0.01" required/></label><label>Verified transfer/reference<input name="reference" minLength={8} maxLength={240} required/></label><button className="primary-button" disabled={busy}>Confirm reconciled funding</button></form>}<div className="product-data-meta"><button type="button" className="primary-button" disabled={busy || item.funding_status !== 'confirmed'} onClick={() => void staffDecision({action:'review_earning_campaign',campaignId:item.id,decision:'approve'},'Reason for approving this campaign','Budget and eligibility reviewed.')}>Approve campaign</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_earning_campaign',campaignId:item.id,decision:'pause'},'Reason for pausing this campaign','Needs more checks.')}>Pause</button></div></div></article>)}
      {Array.isArray(staffQueue.applications) && staffQueue.applications.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>Application · {item.id.slice(0,8)}</h4><p>Status: {formatStatus(item.status)} · Applied {new Date(item.applied_at).toLocaleDateString()}</p>{item.status === 'submitted' && <><p><b>Evidence:</b> {item.evidence_text || 'No written note supplied.'}</p>{item.evidence_url && <a href={item.evidence_url} target="_blank" rel="noopener noreferrer nofollow">Open submitted evidence</a>}</>}<div className="product-data-meta">{item.status === 'applied' && <><button type="button" className="primary-button" disabled={busy} onClick={() => void staffDecision({action:'review_campaign_application',applicationId:item.id,decision:'accept'},'Reason for accepting this participant','Eligibility checked.')}>Accept</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_campaign_application',applicationId:item.id,decision:'decline'},'Reason for declining this participant','Does not meet campaign criteria.')}>Decline</button></>}{item.status === 'submitted' && <><button type="button" className="primary-button" disabled={busy} onClick={() => void staffDecision({action:'review_campaign_evidence',applicationId:item.id,decision:'approve'},'Reason for approving evidence','Evidence meets the stated requirements.')}>Approve evidence</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_campaign_evidence',applicationId:item.id,decision:'decline'},'Reason for declining evidence','Evidence does not meet the stated requirements.')}>Decline evidence</button></>}</div></div></article>)}
      {Array.isArray(staffQueue.appeals) && staffQueue.appeals.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>Campaign appeal · {item.appeal_stage}</h4><p>{item.reason}</p><div className="product-data-meta"><button type="button" className="primary-button" disabled={busy} onClick={() => void staffDecision({action:'review_campaign_appeal',appealId:item.id,decision:'accept'},'Reason for accepting this appeal','The appeal raised a valid concern.')}>Accept appeal</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_campaign_appeal',appealId:item.id,decision:'reject'},'Reason for rejecting this appeal','The original decision remains supported.')}>Reject appeal</button></div></div></article>)}
      {area === 'communities' && Array.isArray(staffQueue.communityPosts) && staffQueue.communityPosts.map((item: any) => <article className="product-data-card" key={item.id}><h4>Community post</h4><p>{item.body}</p><span className="product-data-pill">{formatStatus(item.status)}</span><div className="product-data-meta"><button type="button" className="text-button" disabled={busy || item.author_id === user?.id} onClick={() => void staffDecision({action:'moderate_community_post',postId:item.id,decision:item.status === 'hidden' ? 'restore' : 'hide'},'Moderation reason','')}>{item.status === 'hidden' ? 'Restore post' : 'Hide post'}</button><button type="button" className="text-button" disabled={busy || item.author_id === user?.id} onClick={() => void staffDecision({action:'moderate_community_post',postId:item.id,decision:'remove'},'Reason for removing this post','')}>Remove post</button></div></article>)}
      {area === 'communities' && Array.isArray(staffQueue.communityOccupationRequests) && staffQueue.communityOccupationRequests.map((item: any) => <article className="product-data-card" key={item.id}><div className="product-data-meta"><span className="product-data-pill">Work group request</span><span>{item.category_key}</span></div><h4>{item.community_name}</h4><p>Member {String(item.user_id).slice(0,8)} · Verified work: {item.verified_occupation} ({item.verified_category === 'artisan' ? 'artisan / service provider' : 'trader / market seller'})</p>{item.applicant_note && <p>About their work: {item.applicant_note}</p>}<p className="settings-help">Check that their approved work verification fits this group. Do not approve your own request.</p><div className="product-data-meta"><button type="button" className="primary-button" disabled={busy || item.user_id === user?.id} onClick={() => void staffDecision({action:'review_community_occupation_request',requestId:item.id,decision:'approve'},'Explain how the approved work fits this group','')}>Approve access</button><button type="button" className="text-button" disabled={busy || item.user_id === user?.id} onClick={() => void staffDecision({action:'review_community_occupation_request',requestId:item.id,decision:'reject'},'Explain why access is being declined','')}>Decline</button></div></article>)}
      {area === 'communities' && Array.isArray(staffQueue.communityMembers) && staffQueue.communityMembers.map((item: any) => <article className="product-list-row" key={`${item.community_id}:${item.user_id}`}><div><h4>Member {item.user_id.slice(0,8)}</h4><p>{communities.find(c => c.id === item.community_id)?.name ?? 'Community'} · {formatStatus(item.status)}</p><div className="product-data-meta">{['active','muted','removed','banned'].filter(status => status !== item.status).map(status => <button type="button" key={status} className="text-button" disabled={busy || item.user_id === user?.id} onClick={() => void staffDecision({action:'moderate_community_member',communityId:item.community_id,memberId:item.user_id,status},'Reason for changing membership','')}>{status === 'active' ? 'Restore membership' : status === 'muted' ? 'Mute' : status === 'removed' ? 'Remove' : 'Ban'}</button>)}</div></div></article>)}
      {Array.isArray(staffQueue.payoutRequests) && staffQueue.payoutRequests.map((item: any) => <article className="product-list-row" key={item.id}><div><h4>Payout request · {naira(item.amount_kobo)}</h4><p>Status: {formatStatus(item.status)}. Private destination details are not shown in this queue.</p><div className="product-data-meta"><button type="button" className="primary-button" disabled={busy} onClick={() => void staffDecision({action:'review_payout',payoutId:item.id,decision:'approve'},'Reason for approving payout','Balance and destination verified.')}>Approve payout</button><button type="button" className="text-button" disabled={busy} onClick={() => void staffDecision({action:'review_payout',payoutId:item.id,decision:'reject'},'Reason for rejecting payout','Destination or balance could not be verified.')}>Reject</button><button type="button" className="text-button" disabled={busy} onClick={() => { const ref = window.prompt('Enter the confirmed bank transfer reference'); if (ref && ref.trim().length >= 6) void staffDecision({action:'review_payout',payoutId:item.id,decision:'paid',paymentReference:ref.trim()},'Reason for marking as paid','Transfer confirmed against bank reference.'); }}>Mark paid</button></div></div></article>)}
      {!(staffQueue.communityOccupationRequests?.length || staffQueue.communityPosts?.length || staffQueue.communityMembers?.length || staffQueue.serviceReviews?.length || staffQueue.cryptoCampaigns?.length || staffQueue.appeals?.length || staffQueue.serviceListings?.length || staffQueue.communities?.length || staffQueue.newsSubmissions?.length || staffQueue.campaigns?.length || staffQueue.applications?.length || staffQueue.payoutRequests?.length) && <div className="product-empty">No items are waiting in the queues available to your role.</div>}
    </section>}
    {selectedReport && <section className="panel product-workspace-panel" aria-label="Report content"><h3>Report: {selectedReport.title}</h3><form className="product-workspace-form" onSubmit={sendReport}><label>Reason<select value={reportReason} onChange={e => setReportReason(e.target.value as ReportReasonCode)}><option value="privacy">Privacy concern</option><option value="misleading_terms">Misleading information or terms</option><option value="harassment">Harassment</option><option value="safety">Safety concern</option><option value="spam">Spam</option><option value="other">Something else</option></select></label><label>Details (optional)<textarea value={reportDetails} onChange={e => setReportDetails(e.target.value)} maxLength={2000} placeholder="What should the review team know?"/></label><div className="product-data-meta"><button className="primary-button" disabled={reportBusy}>{reportBusy ? 'Sending…' : 'Send report'}</button><button type="button" className="text-button" onClick={() => setSelectedReport(null)}>Cancel</button></div></form></section>}
  </div>;
}

function SignInPrompt({ onAccount }: { onAccount: () => void }) {
  return <div className="product-empty">Sign in to submit information and manage your activity. <button type="button" className="text-button" onClick={onAccount}>Go to sign in <ArrowRight size={14}/></button></div>;
}
