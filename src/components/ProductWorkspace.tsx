import HelpDialog from './HelpDialog';
import { productAreaCopy, type ProductArea } from './productHelp';
import CryptoComingSoon from './CryptoComingSoon';
import PrivatePhoto from './PrivatePhoto';
import SponsoredFeedCard from './SponsoredFeedCard';
import { placeFeedAds, useFeedAds } from '../lib/feedAds';
import {uploadAppPhoto} from '../services/messagingApi';
import { formatStatus } from '../lib/presentation';
import { relativeTime } from '../lib/relativeTime';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { User } from '@supabase/supabase-js';
import type { AccountOrigin, VerificationIntent } from '../lib/accountRouting';
import { ArrowLeft, ArrowRight, Flag, CircleHelp, Store, UsersRound, MessageCircle, MessageSquare, Heart, MoreHorizontal, RefreshCw, Newspaper, Sparkles, Clock3, ClipboardCheck, WalletCards, ShieldCheck, Search, ChevronDown, Bike, Brush, ChefHat, Code2, Crown, Disc3, Droplets, Footprints, GraduationCap, Laptop, Scissors, Smartphone, Utensils, Zap, X, Info, LogOut, VolumeX, WifiOff } from 'lucide-react';
import '../styles/communities.css';
import { submitReport, type ReportTargetType, type ReportReasonCode } from '../services/reportApi';
import { cacheGet, cacheSet, cacheDelete, cacheList, getSyncMeta, patchSyncMeta, mergeNewestFirst, GROUP_POST_CACHE_LIMIT } from '../lib/offlineCache';
import { fetchServices, fetchServiceReviews, fetchMyServiceListings, fetchMyServiceInquiries, fetchCommunities, fetchMyMemberships, fetchMyCommunityOccupationAccess, type CommunityOccupationAccess, type CommunityMembership, fetchCommunityPosts, fetchNews, getNewsReporterState, applyNewsReporter, type NewsReporterState, fetchEarningCampaigns, fetchMyApplications, fetchMyRewards, fetchRewardBalance, fetchPayoutDestinations, type RewardBalance, type PayoutDestination, fetchMyPayoutRequests, fetchMyNewsSubmissions, fetchMyBlockedUsers, productAction, type HistoryCursor, type ServiceListing, type ServiceReview, type ServiceInquiry, type Community, type CommunityPost, type NewsArticle, type EarningCampaign, type CampaignApplication, type RewardEntry, type PayoutRequest, type NewsSubmission, type BlockedUser } from '../services/productApi';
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
// Subgroups and new categories get a distinct token-driven icon cover instead of
// sharing one generic photo. Photos are only shown where a category-specific
// image has been sourced and verified.
const communityCoverIcons: Record<string, ReactNode> = {
  electricians: <Zap size={24}/>,
  plumbers: <Droplets size={24}/>,
  barbers: <Scissors size={24}/>,
  hairdressers: <Brush size={24}/>,
  'wig-sellers': <Crown size={24}/>,
  pedicurists: <Footprints size={24}/>,
  vulcanizers: <Disc3 size={24}/>,
  'dispatch-riders': <Bike size={24}/>,
  'gadget-electronics-sellers': <Smartphone size={24}/>,
  'phone-laptop-repair': <Laptop size={24}/>,
  developers: <Code2 size={24}/>,
  'frontend-developers': <Code2 size={24}/>,
  'backend-developers': <Code2 size={24}/>,
  'software-engineers': <Code2 size={24}/>,
  'student-groups': <GraduationCap size={24}/>,
  'food-sellers': <Utensils size={24}/>,
  'catering-services': <ChefHat size={24}/>,
  'news-reporters': <Newspaper size={24}/>,
};
// Any group outside the sourced list still receives a distinct token-based
// category icon, so a missing slug can never render a text glyph placeholder.
const communityCategoryIcons: Record<string, ReactNode> = {
  'General services': <UsersRound size={24}/>,
  Technology: <Code2 size={24}/>,
  'Home repairs': <Zap size={24}/>,
  Learning: <GraduationCap size={24}/>,
  Events: <Sparkles size={24}/>,
  Transport: <Bike size={24}/>,
  Food: <Utensils size={24}/>,
  'Personal services': <Scissors size={24}/>,
  News: <Newspaper size={24}/>,
};
function communityVisual(slug: string) { return communityVisuals[slug] ?? null; }
function communityCoverIcon(slug: string, categoryKey: string) { return communityCoverIcons[slug] ?? communityCategoryIcons[categoryKey] ?? <UsersRound size={24}/>; }
function CommunityCover({ visual, icon, className = '' }: { visual: { src: string; alt: string } | null; icon?: ReactNode; className?: string }) {
  const [failed, setFailed] = useState(false);
  const coverIcon = icon ?? <UsersRound size={24}/>;
  if (!visual || failed) {
    return <span className={`community-cover-frame community-cover-icon ${className}`.trim()} role="img" aria-label={visual?.alt ?? 'Community group'}>
      <span className="community-cover-fallback" aria-hidden="true">{coverIcon}</span>
    </span>;
  }
  return <span className={`community-cover-frame ${className}`.trim()} role={failed ? 'img' : undefined} aria-label={failed ? visual.alt : undefined}>
    <span className="community-cover-fallback" aria-hidden="true">{coverIcon}</span>
    <img className={`community-cover-image${failed ? ' is-failed' : ''}`} src={visual.src} alt={visual.alt} loading="lazy" onError={() => setFailed(true)}/>
  </span>;
}
const memberFallback = 'Project Goke member';
function memberDisplayName(name: string | null | undefined, own = false): string {
  if (own) return 'You';
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed || trimmed === 'Member' || /^[0-9a-f]{8}-[0-9a-f]{4}/i.test(trimmed) || /^member\s+[0-9a-f]/i.test(trimmed)) return memberFallback;
  return trimmed;
}
function memberInitials(name: string): string {
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => word.charAt(0).toLocaleUpperCase()).join('');
  return initials || 'PS';
}
function MemberAvatar({ name, src }: { name: string; src?: string | null }) {
  const [failed, setFailed] = useState(false);
  return <span className="cg-avatar" aria-hidden="true">
    {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}/> : memberInitials(name)}
  </span>;
}

const COMMUNITY_RESUME_SYNC_THROTTLE_MS = 20000;
const GROUP_POST_SYNC_PREFIX = 'posts:';
const groupPostsSyncKey = (communityId: string) => `${GROUP_POST_SYNC_PREFIX}${communityId}`;
const COMMUNITIES_CACHE_ID = 'directory';
const MEMBERSHIPS_CACHE_ID = 'me';
const OCCUPATION_CACHE_ID = 'me';
const ADULT_CACHE_ID = 'adult-verified';
const REPORTER_CACHE_ID = 'reporter';
function sameStringList(left: string[], right: string[]) {
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}
type SettledResult<T> = { ok: true; value: T } | { ok: false; error: unknown };
const settle = <T,>(promise: Promise<T>): Promise<SettledResult<T>> => promise.then(
  value => ({ ok: true as const, value }),
  error => ({ ok: false as const, error }),
);
function activeMembershipIds(rows: CommunityMembership[]) {
  return new Set(rows.filter(row => row.status === 'active').map(row => row.community_id));
}
function newestPostCursor(posts: CommunityPost[]) {
  const newest = mergeNewestFirst(posts, [], 1)[0];
  return newest ? { after: newest.created_at, afterId: newest.id } : null;
}
function capGroupPosts(posts: CommunityPost[]) {
  const byGroup = new Map<string, CommunityPost[]>();
  for (const post of posts) {
    if (!post?.id || !post.community_id) continue;
    const list = byGroup.get(post.community_id) ?? [];
    list.push(post);
    byGroup.set(post.community_id, list);
  }
  const capped: CommunityPost[] = [];
  for (const list of byGroup.values()) capped.push(...mergeNewestFirst(list, [], GROUP_POST_CACHE_LIMIT));
  return mergeNewestFirst(capped, []);
}
async function replaceCachedGroupPosts(userId: string, posts: CommunityPost[], activeIds: Set<string>, filterInactive = true) {
  const groups = new Map<string, CommunityPost[]>();
  for (const post of posts) {
    if (!post?.id || !post.community_id) continue;
    if (filterInactive && !activeIds.has(post.community_id)) continue;
    const list = groups.get(post.community_id) ?? [];
    list.push(post);
    groups.set(post.community_id, list);
  }
  const ids = new Set<string>([...(filterInactive ? activeIds : []), ...groups.keys()]);
  const previous = await cacheList<CommunityPost[]>(userId, 'group-posts');
  for (const item of previous) {
    if (!ids.has(item.itemId)) {
      await cacheDelete(userId, 'group-posts', item.itemId);
      await cacheDelete(userId, 'sync', groupPostsSyncKey(item.itemId));
    }
  }
  const retained: CommunityPost[] = [];
  const now = new Date().toISOString();
  for (const id of ids) {
    const merged = mergeNewestFirst([], groups.get(id) ?? [], GROUP_POST_CACHE_LIMIT);
    await cacheSet(userId, 'group-posts', id, merged);
    const cursor = newestPostCursor(merged);
    await patchSyncMeta(userId, groupPostsSyncKey(id), {
      last_synced_at: now,
      last_post_id: cursor?.afterId ?? null,
      last_post_at: cursor?.after ?? null,
    });
    retained.push(...merged);
  }
  return mergeNewestFirst([], retained);
}
async function mergeCachedGroupPosts(
  userId: string,
  incoming: CommunityPost[],
  activeIds: Set<string>,
  options: { fetchIds?: Set<string>; markSynced?: boolean; filterInactive?: boolean } = {},
) {
  const filterInactive = options.filterInactive !== false;
  const groups = new Map<string, CommunityPost[]>();
  for (const post of incoming) {
    if (!post?.id || !post.community_id) continue;
    if (filterInactive && !activeIds.has(post.community_id)) continue;
    const list = groups.get(post.community_id) ?? [];
    list.push(post);
    groups.set(post.community_id, list);
  }
  const cursorIds = new Set<string>([...groups.keys(), ...(options.fetchIds ?? [])]);
  const now = new Date().toISOString();
  for (const id of cursorIds) {
    if (filterInactive && !activeIds.has(id)) continue;
    const existing = (await cacheGet<CommunityPost[]>(userId, 'group-posts', id)) ?? [];
    const merged = mergeNewestFirst(existing, groups.get(id) ?? [], GROUP_POST_CACHE_LIMIT);
    await cacheSet(userId, 'group-posts', id, merged);
    const cursor = newestPostCursor(merged);
    await patchSyncMeta(userId, groupPostsSyncKey(id), {
      last_synced_at: now,
      last_post_id: cursor?.afterId ?? null,
      last_post_at: cursor?.after ?? null,
    });
  }
  if (options.markSynced) {
    for (const id of activeIds) {
      if (cursorIds.has(id)) continue;
      await patchSyncMeta(userId, groupPostsSyncKey(id), { last_synced_at: now });
    }
  }
}
async function pruneCachedGroupPosts(userId: string, activeIds: Set<string>) {
  const previous = await cacheList<CommunityPost[]>(userId, 'group-posts');
  const removed: string[] = [];
  for (const item of previous) {
    if (activeIds.has(item.itemId)) continue;
    removed.push(item.itemId);
    await cacheDelete(userId, 'group-posts', item.itemId);
    await cacheDelete(userId, 'sync', groupPostsSyncKey(item.itemId));
  }
  return removed;
}

export default function ProductAreaScreen({ area, user, communityFocusId = null, onVerification, onAccount, onArea, onSensitiveRoute }: {
  area: ProductArea;
  user: User | null;
  communityFocusId?: string | null;
  onVerification: (intent: VerificationIntent, options?: { origin?: AccountOrigin; communityFocusId?: string | null }) => void;
  onAccount: () => void;
  onArea: (area: ProductArea) => void;
  onSensitiveRoute: (routeName: string | null) => void | Promise<void>;
}) {
  const copy = productAreaCopy[area];
  const [helpOpen, setHelpOpen] = useState(false);
  const [sectionReady, setSectionReady] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const loadId = useRef(0);
  const communityFocusHandled = useRef<string | null>(null);
  const communitiesRef = useRef<Community[]>([]);
  const membershipsRef = useRef<CommunityMembership[]>([]);
  const postsRef = useRef<CommunityPost[]>([]);
  const blockedUsersRef = useRef<BlockedUser[]>([]);
  const adultVerifiedRef = useRef(false);
  const selectedCommunityRef = useRef('');
  const lastCommunityResumeSync = useRef(0);
  const groupSyncTimes = useRef(new Map<string, number>());
  const groupSyncInFlight = useRef(new Set<string>());
  const communitySyncInFlight = useRef(false);
  const membershipsKnownRef = useRef(false);
  const occupationAccessRef = useRef<CommunityOccupationAccess | null>(null);
  const reporterStateRef = useRef<NewsReporterState | null>(null);

  const applyCommunities = (rows: Community[]) => { communitiesRef.current = rows; setCommunities(rows); };
  const applyMemberships = (rows: CommunityMembership[]) => { membershipsRef.current = rows; setMemberships(rows); };
  const applyPosts = (rows: CommunityPost[]) => { postsRef.current = rows; setPosts(rows); };
  const applyBlockedUsers = (rows: BlockedUser[]) => { blockedUsersRef.current = rows; setBlockedUsers(rows); };
  const applyAdultVerified = (value: boolean) => { adultVerifiedRef.current = value; setAdultVerified(value); };
  const applyOccupationAccess = (value: CommunityOccupationAccess | null) => { occupationAccessRef.current = value; setOccupationAccess(value); };
  const applyReporterState = (value: NewsReporterState | null) => { reporterStateRef.current = value; setReporterState(value); };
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
  const [communityMenuOpen, setCommunityMenuOpen] = useState(false);
  const [communityDialog, setCommunityDialog] = useState<'info' | 'rules' | 'leave' | null>(null);
  const [postMenuId, setPostMenuId] = useState('');
  const [likedCommunityPosts, setLikedCommunityPosts] = useState<Set<string>>(new Set());
  const communityComposerRef = useRef<HTMLTextAreaElement | null>(null);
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
  const [selectedCommunityId, setSelectedCommunityId] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [earnTab, setEarnTab] = useState<'campaigns' | 'rewards' | 'activity'>('campaigns');
  const [adultVerified, setAdultVerified] = useState(false);
  const [selectedReport, setSelectedReport] = useState<{ targetType: ReportTargetType; targetId: string; title: string } | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReasonCode>('other');
  const [reportDetails, setReportDetails] = useState('');
  // Native in-feed sponsor cards appear only in the News and Earn browse lists.
  // Detail screens, application forms, rewards, payouts and Crypto stay ad-free.
  const newsAds = useFeedAds('news', user, { enabled: area === 'news' && !selectedNewsId });
  const marketAds = useFeedAds('markets', user, { enabled: area === 'earn' && !selectedCampaignId });

  // Payout entry is the only Earn surface that can reveal payment details. It
  // narrows screenshot protection to the "payment" route while the withdrawal
  // form is focused or submitted, then immediately releases it on blur/leave so
  // ordinary reward browsing stays capturable.
  const payoutProtected = useRef(false);
  const setPayoutProtection = (active: boolean) => {
    if (payoutProtected.current === active) return;
    payoutProtected.current = active;
    try {
      const result = onSensitiveRoute(active ? 'payment' : null);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        void (result as Promise<void>).catch(() => {});
      }
    } catch { /* Screenshot protection is best-effort UI state. */ }
  };

  const hydrateCommunitiesCache = async (): Promise<boolean> => {
    const uid = user?.id;
    if (!uid) return false;
    const [cachedCommunities, cachedMemberships, cachedOccupation, cachedBlocked, cachedAdult, cachedReporter, cachedPosts] = await Promise.all([
      cacheGet<Community[]>(uid, 'communities', COMMUNITIES_CACHE_ID),
      cacheGet<CommunityMembership[]>(uid, 'memberships', MEMBERSHIPS_CACHE_ID),
      cacheGet<CommunityOccupationAccess | null>(uid, 'occupation', OCCUPATION_CACHE_ID),
      cacheGet<BlockedUser[]>(uid, 'blocked', MEMBERSHIPS_CACHE_ID),
      cacheGet<boolean>(uid, 'occupation', ADULT_CACHE_ID),
      cacheGet<NewsReporterState>(uid, 'communities', REPORTER_CACHE_ID),
      cacheList<CommunityPost[]>(uid, 'group-posts'),
    ]);
    if (Array.isArray(cachedCommunities)) applyCommunities(cachedCommunities);
    if (Array.isArray(cachedMemberships)) {
      applyMemberships(cachedMemberships);
      membershipsKnownRef.current = true;
    }
    if (cachedOccupation && typeof cachedOccupation === 'object') applyOccupationAccess(cachedOccupation);
    if (Array.isArray(cachedBlocked)) applyBlockedUsers(cachedBlocked);
    if (typeof cachedAdult === 'boolean') applyAdultVerified(cachedAdult);
    if (cachedReporter && typeof cachedReporter === 'object') applyReporterState(cachedReporter);
    const postRows = cachedPosts.flatMap(item => Array.isArray(item.value) ? item.value : []);
    if (postRows.length) {
      const allowed = membershipsKnownRef.current ? activeMembershipIds(membershipsRef.current) : null;
      const filtered = allowed ? postRows.filter(post => allowed.has(post.community_id)) : postRows;
      applyPosts(capGroupPosts(filtered));
    }
    return Array.isArray(cachedCommunities);
  };

  const loadCommunitiesFull = async (id: number) => {
    const onlineNow = typeof navigator === 'undefined' || navigator.onLine;
    setLoading(true); setSectionReady(false); setErrorMessage(''); setHistoryBusy(false); setReporterMessage('');
    applyAdultVerified(false);
    applyCommunities([]); applyMemberships([]); applyPosts([]); applyBlockedUsers([]);
    applyOccupationAccess(null); applyReporterState(null);
    membershipsKnownRef.current = false;
    if (!onlineNow) {
      setOffline(true);
      const cached = await hydrateCommunitiesCache();
      if (id !== loadId.current) return;
      setLoading(false);
      setSectionReady(cached);
      setErrorMessage(cached ? '' : "You're offline. Connect to load communities.");
      return;
    }
    setOffline(false);
    const tasks: { name: string; run: () => Promise<unknown>; apply: (value: any) => void }[] = [];
    const add = <T,>(name: string, run: () => Promise<T>, apply: (value: T) => void) => tasks.push({ name, run, apply });
    add('Communities', fetchCommunities, applyCommunities);
    if (user) {
      add('Your memberships', fetchMyMemberships, applyMemberships);
      add('Trade group access', fetchMyCommunityOccupationAccess, applyOccupationAccess);
      add('Community posts', () => fetchCommunityPosts({ limit: GROUP_POST_CACHE_LIMIT }), () => {});
      add('Blocked accounts', fetchMyBlockedUsers, applyBlockedUsers);
      add('Reporter status', getNewsReporterState, applyReporterState);
      add('Verification', () => productAction<{data:{adultVerified:boolean}}>({action:'get_my_age_status'}), result => applyAdultVerified(Boolean(result?.data?.adultVerified)));
    }
    const results = await Promise.allSettled(tasks.map(task => task.run()));
    if (id !== loadId.current) return;
    const failures: string[] = [];
    let communitiesOk = false;
    let membershipsOk = false;
    let occupationOk = false;
    let blockedOk = false;
    let reporterOk = false;
    let adultOk = false;
    let postsOk = false;
    let fetchedPosts: CommunityPost[] = [];
    results.forEach((result, index) => {
      const task = tasks[index];
      if (result.status === 'fulfilled') {
        if (task.name === 'Community posts') {
          fetchedPosts = Array.isArray(result.value) ? result.value as CommunityPost[] : [];
          postsOk = true;
          return;
        }
        task.apply(result.value);
        if (task.name === 'Communities') communitiesOk = true;
        else if (task.name === 'Your memberships') { membershipsOk = true; membershipsKnownRef.current = true; }
        else if (task.name === 'Trade group access') occupationOk = true;
        else if (task.name === 'Blocked accounts') blockedOk = true;
        else if (task.name === 'Reporter status') reporterOk = true;
        else if (task.name === 'Verification') adultOk = true;
      } else {
        failures.push(`${task.name}: ${result.reason instanceof Error ? result.reason.message : 'Could not load. Please try again.'}`);
      }
    });
    if (user) {
      const uid = user.id;
      const activeIds = activeMembershipIds(membershipsRef.current);
      if (postsOk) {
        if (membershipsOk) {
          const retained = await replaceCachedGroupPosts(uid, fetchedPosts, activeIds);
          if (id !== loadId.current) return;
          applyPosts(retained);
          const syncedAt = Date.now();
          for (const communityId of activeIds) groupSyncTimes.current.set(communityId, syncedAt);
        } else {
          await mergeCachedGroupPosts(uid, fetchedPosts, activeIds, {
            filterInactive: false,
            fetchIds: new Set(fetchedPosts.map(post => post.community_id)),
          });
          if (id !== loadId.current) return;
          applyPosts(capGroupPosts(mergeNewestFirst(fetchedPosts, [])));
        }
      } else {
        if (membershipsOk) await pruneCachedGroupPosts(uid, activeIds);
        const cached = await cacheList<CommunityPost[]>(uid, 'group-posts');
        if (id !== loadId.current) return;
        let rows = cached.flatMap(item => Array.isArray(item.value) ? item.value : []);
        if (membershipsOk) rows = rows.filter(post => activeIds.has(post.community_id));
        applyPosts(capGroupPosts(rows));
      }
      if (communitiesOk) await cacheSet(uid, 'communities', COMMUNITIES_CACHE_ID, communitiesRef.current);
      if (membershipsOk) await cacheSet(uid, 'memberships', MEMBERSHIPS_CACHE_ID, membershipsRef.current);
      if (occupationOk) await cacheSet(uid, 'occupation', OCCUPATION_CACHE_ID, occupationAccessRef.current);
      if (blockedOk) await cacheSet(uid, 'blocked', MEMBERSHIPS_CACHE_ID, blockedUsersRef.current);
      if (adultOk) await cacheSet(uid, 'occupation', ADULT_CACHE_ID, adultVerifiedRef.current);
      if (reporterOk) await cacheSet(uid, 'communities', REPORTER_CACHE_ID, reporterStateRef.current);
      await patchSyncMeta(uid, 'communities', {
        last_synced_at: new Date().toISOString(),
        ...(blockedOk ? { blocked_peer_ids: blockedUsersRef.current.map(row => row.blocked_id).filter((value): value is string => typeof value === 'string').sort() } : {}),
      });
    }
    if (id !== loadId.current) return;
    if (communitiesOk) {
      setSectionReady(true);
      lastCommunityResumeSync.current = Date.now();
    }
    setErrorMessage(failures.join(' '));
    setLoading(false);
  };

  const syncGroup = async (communityId: string, options: { force?: boolean; throwOnError?: boolean } = {}) => {
    const uid = user?.id;
    if (!uid || area !== 'communities' || !communityId) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOffline(true);
      return false;
    }
    if (!options.force) {
      if (groupSyncInFlight.current.has(communityId) || communitySyncInFlight.current) return false;
      const last = groupSyncTimes.current.get(communityId) ?? 0;
      if (Date.now() - last < COMMUNITY_RESUME_SYNC_THROTTLE_MS) return false;
    }
    const id = loadId.current;
    groupSyncInFlight.current.add(communityId);
    try {
      const meta = await getSyncMeta(uid, groupPostsSyncKey(communityId));
      const cursor = meta?.last_post_at && meta?.last_post_id
        ? { after: meta.last_post_at, afterId: meta.last_post_id }
        : {};
      const rows = await fetchCommunityPosts({ communityId, limit: GROUP_POST_CACHE_LIMIT, ...cursor });
      if (id !== loadId.current) return false;
      const membershipsKnown = membershipsKnownRef.current;
      const activeIds = activeMembershipIds(membershipsRef.current);
      if (membershipsKnown && !activeIds.has(communityId)) return false;
      await mergeCachedGroupPosts(uid, rows, activeIds, {
        fetchIds: new Set([communityId]),
        ...(membershipsKnown ? {} : { filterInactive: false }),
      });
      if (id !== loadId.current) return false;
      applyPosts(capGroupPosts(mergeNewestFirst(postsRef.current, rows)));
      groupSyncTimes.current.set(communityId, Date.now());
      return true;
    } catch (error) {
      if (options.throwOnError) throw error;
      return false;
    } finally {
      groupSyncInFlight.current.delete(communityId);
    }
  };

  const syncCommunitiesDelta = async (id: number, options: { force?: boolean } = {}) => {
    const uid = user?.id;
    if (!uid || area !== 'communities') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOffline(true);
      return;
    }
    const now = Date.now();
    if (!options.force && now - lastCommunityResumeSync.current < COMMUNITY_RESUME_SYNC_THROTTLE_MS) return;
    if (communitySyncInFlight.current) return;
    communitySyncInFlight.current = true;
    lastCommunityResumeSync.current = now;
    try {
      const meta = await getSyncMeta(uid, 'communities');
      const [communitiesRes, membershipsRes, occupationRes, blockedRes, ageRes, reporterRes] = await Promise.all([
        settle(fetchCommunities()),
        settle(fetchMyMemberships()),
        settle(fetchMyCommunityOccupationAccess()),
        settle(fetchMyBlockedUsers()),
        settle(productAction<{data:{adultVerified?:boolean}}>({action:'get_my_age_status'})),
        settle(getNewsReporterState()),
      ]);
      if (id !== loadId.current) return;
      if (communitiesRes.ok) { applyCommunities(communitiesRes.value); await cacheSet(uid, 'communities', COMMUNITIES_CACHE_ID, communitiesRes.value); }
      if (membershipsRes.ok) {
        applyMemberships(membershipsRes.value);
        membershipsKnownRef.current = true;
        await cacheSet(uid, 'memberships', MEMBERSHIPS_CACHE_ID, membershipsRes.value);
      }
      if (occupationRes.ok) { applyOccupationAccess(occupationRes.value); await cacheSet(uid, 'occupation', OCCUPATION_CACHE_ID, occupationRes.value); }
      if (blockedRes.ok) { applyBlockedUsers(blockedRes.value); await cacheSet(uid, 'blocked', MEMBERSHIPS_CACHE_ID, blockedRes.value); }
      if (ageRes.ok) {
        const value = Boolean(ageRes.value?.data?.adultVerified);
        applyAdultVerified(value);
        await cacheSet(uid, 'occupation', ADULT_CACHE_ID, value);
      }
      if (reporterRes.ok) { applyReporterState(reporterRes.value); await cacheSet(uid, 'communities', REPORTER_CACHE_ID, reporterRes.value); }
      if (id !== loadId.current) return;
      const membershipsKnown = membershipsKnownRef.current;
      const activeIds = activeMembershipIds(membershipsRef.current);
      if (membershipsKnown) {
        await pruneCachedGroupPosts(uid, activeIds);
        if (selectedCommunityRef.current && !activeIds.has(selectedCommunityRef.current)) setSelectedCommunityId('');
      }
      const blockedIds = blockedRes.ok
        ? blockedRes.value.map(row => row?.blocked_id).filter((value): value is string => typeof value === 'string').sort()
        : null;
      const metaBlocked = Array.isArray(meta?.blocked_peer_ids) ? [...meta.blocked_peer_ids].sort() : null;
      const blockChanged = blockedIds !== null && (!metaBlocked || !sameStringList(blockedIds, metaBlocked));
      if (blockChanged) {
        try {
          const fullPosts = await fetchCommunityPosts({ limit: GROUP_POST_CACHE_LIMIT });
          if (id !== loadId.current) return;
          if (membershipsKnown) {
            const retained = await replaceCachedGroupPosts(uid, fullPosts, activeIds);
            if (id !== loadId.current) return;
            applyPosts(retained);
          } else {
            await mergeCachedGroupPosts(uid, fullPosts, activeIds, {
              filterInactive: false,
              fetchIds: new Set(fullPosts.map(post => post.community_id)),
            });
            if (id !== loadId.current) return;
            applyPosts(capGroupPosts(mergeNewestFirst(postsRef.current, fullPosts)));
          }
          const stampedAt = Date.now();
          for (const communityId of activeIds) groupSyncTimes.current.set(communityId, stampedAt);
        } catch {
          if (membershipsKnown) applyPosts(capGroupPosts(postsRef.current.filter(post => activeIds.has(post.community_id))));
        }
      } else {
        const targets = Array.from(activeIds).filter(communityId => !groupSyncInFlight.current.has(communityId));
        const results = await Promise.all(targets.map(async communityId => {
          groupSyncInFlight.current.add(communityId);
          try {
            const groupMeta = await getSyncMeta(uid, groupPostsSyncKey(communityId));
            const cursor = groupMeta?.last_post_at && groupMeta?.last_post_id
              ? { after: groupMeta.last_post_at, afterId: groupMeta.last_post_id }
              : {};
            const rows = await fetchCommunityPosts({ communityId, limit: GROUP_POST_CACHE_LIMIT, ...cursor });
            return { communityId, ok: true as const, rows };
          } catch (error) {
            return { communityId, ok: false as const, error };
          } finally {
            groupSyncInFlight.current.delete(communityId);
          }
        }));
        if (id !== loadId.current) return;
        const incoming: CommunityPost[] = [];
        const fetchedIds = new Set<string>();
        const stampedAt = Date.now();
        for (const result of results) {
          if (!result.ok) continue;
          fetchedIds.add(result.communityId);
          groupSyncTimes.current.set(result.communityId, stampedAt);
          incoming.push(...result.rows);
        }
        if (fetchedIds.size) {
          await mergeCachedGroupPosts(uid, incoming, activeIds, { fetchIds: fetchedIds });
          if (id !== loadId.current) return;
        }
        let nextPosts = postsRef.current;
        if (membershipsKnown) nextPosts = nextPosts.filter(post => activeIds.has(post.community_id));
        applyPosts(capGroupPosts(mergeNewestFirst(nextPosts, incoming)));
      }
      await patchSyncMeta(uid, 'communities', {
        last_synced_at: new Date().toISOString(),
        ...(blockedIds ? { blocked_peer_ids: blockedIds } : {}),
      });
    } finally {
      communitySyncInFlight.current = false;
    }
  };

  const initCommunities = async () => {
    const id = ++loadId.current;
    setLoading(true); setSectionReady(false); setErrorMessage(''); setMessage(''); setHistoryBusy(false); setReporterMessage('');
    applyAdultVerified(false);
    applyCommunities([]); applyMemberships([]); applyPosts([]); applyBlockedUsers([]);
    applyOccupationAccess(null); applyReporterState(null);
    membershipsKnownRef.current = false;
    const onlineNow = typeof navigator === 'undefined' || navigator.onLine;
    setOffline(!onlineNow);
    const cached = await hydrateCommunitiesCache();
    if (id !== loadId.current) return;
    if (cached) {
      setLoading(false);
      setSectionReady(true);
      setErrorMessage('');
      if (onlineNow) {
        lastCommunityResumeSync.current = Date.now();
        void syncCommunitiesDelta(id, { force: true });
      }
      return;
    }
    if (!onlineNow) {
      setLoading(false);
      setSectionReady(false);
      setErrorMessage("You're offline. Connect to load communities.");
      return;
    }
    await loadCommunitiesFull(id);
  };

  const load = async () => {
    const id = ++loadId.current;
    if (area === 'communities') { await loadCommunitiesFull(id); return; }
    setLoading(true); setSectionReady(false); setErrorMessage(''); setAdultVerified(false); setHistoryBusy(false);
    setServices([]); setOwnedServices([]); setOlderServices(false); setOlderNews(false); setServiceReviews([]); setServiceInquiries([]); setCommunities([]); setMemberships([]); setOccupationAccess(null); setPosts([]);
    setNews([]); setNewsSubmissions([]); setReporterState(null); setReporterMessage(''); setCampaigns([]); setApplications([]); setRewards([]); setPayouts([]); setBalance(null); setDestinations([]); setBlockedUsers([]);
    const tasks: { name: string; primary: boolean; run: () => Promise<unknown>; apply: (value: any) => void }[] = [];
    const add = <T,>(name: string, run: () => Promise<T>, apply: (value: T) => void, primary = false) => tasks.push({ name, run, apply, primary });
    if (area === 'services') {
      add('Services', fetchServices, setServices, true);
      add('Reviews', fetchServiceReviews, setServiceReviews);
      if (user) { add('Your listings', fetchMyServiceListings, setOwnedServices); add('Your inquiries', fetchMyServiceInquiries, setServiceInquiries); }
    }
    if (area === 'news') { add('News', fetchNews, setNews, true); if (user) { add('Reporter status', getNewsReporterState, setReporterState); add('Your submissions', fetchMyNewsSubmissions, setNewsSubmissions); } }
    if (area === 'earn' && user) {
      add('Campaigns', fetchEarningCampaigns, setCampaigns, true); add('Your applications', fetchMyApplications, setApplications);
      add('Rewards', fetchMyRewards, setRewards); add('Withdrawals', fetchMyPayoutRequests, setPayouts);
      add('Available balance', fetchRewardBalance, setBalance); add('Payment accounts', fetchPayoutDestinations, setDestinations);
    }
    if (user) {
      add('Verification', () => productAction<{data:{adultVerified:boolean}}>({action:'get_my_age_status'}), result => setAdultVerified(result.data.adultVerified));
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
  useEffect(() => {
    if (area === 'crypto') { setLoading(false); setSectionReady(false); setErrorMessage(''); return; }
    if (area === 'communities') {
      void initCommunities();
      return () => { ++loadId.current; };
    }
    void load();
    return () => { ++loadId.current; };
  }, [area, user?.id]);
  useEffect(() => {
    if (!user) { setLikedCommunityPosts(new Set()); return; }
    try {
      const saved = JSON.parse(window.localStorage.getItem(`signal:community-likes:${user.id}`) ?? '[]') as unknown;
      setLikedCommunityPosts(new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []));
    } catch { setLikedCommunityPosts(new Set()); }
  }, [user?.id]);
  useEffect(() => {
    selectedCommunityRef.current = selectedCommunityId;
  }, [selectedCommunityId]);
  useEffect(() => {
    setCommunityMenuOpen(false);
    setCommunityDialog(null);
    setPostMenuId('');
    setCommunityPostSearch('');
    setCommunityPostDraft('');
  }, [area, selectedCommunityId]);
  useEffect(() => {
    if (!communityMenuOpen && !communityDialog && !postMenuId) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (communityDialog) setCommunityDialog(null);
      else { setCommunityMenuOpen(false); setPostMenuId(''); }
    };
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-community-menu-root]')) { setCommunityMenuOpen(false); setPostMenuId(''); }
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOutside);
    return () => { document.removeEventListener('keydown', closeOnEscape); document.removeEventListener('pointerdown', closeOutside); };
  }, [communityMenuOpen, communityDialog, postMenuId]);
  useEffect(() => () => {
    if (!payoutProtected.current) return;
    payoutProtected.current = false;
    try { void Promise.resolve(onSensitiveRoute(null)).catch(() => {}); } catch { /* best effort */ }
  }, [area, onSensitiveRoute]);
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
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOffline(true);
      setErrorMessage("You're offline. Check your connection and try again.");
      return;
    }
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
  const runAction = async (payload: Record<string, unknown>, success: string, afterSuccess?: () => void) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOffline(true);
      setErrorMessage("You're offline. Check your connection and try again.");
      return;
    }
    setBusy(true); setMessage(''); setErrorMessage('');
    try { await productAction(payload); setMessage(success); await load(); afterSuccess?.(); }
    catch (error) { setErrorMessage(error instanceof Error ? error.message : 'The request could not be completed.'); }
    finally { setBusy(false); }
  };
  const joinCommunity = async (community: Community) => {
    if (busy) return;
    if (offline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setOffline(true);
      setErrorMessage("You're offline. Check your connection and try again.");
      return;
    }
    setBusy(true); setMessage(''); setErrorMessage('');
    try {
      const result = await productAction<{data:{status:string}}>({action:'join_community',communityId:community.id});
      if (result.data?.status !== 'active') throw new Error('We could not confirm your membership. Please try again.');
      const nextMemberships: CommunityMembership[] = [...membershipsRef.current.filter(item => item.community_id !== community.id), {community_id:community.id,status:'active'}];
      applyMemberships(nextMemberships);
      membershipsKnownRef.current = true;
      if (user) await cacheSet(user.id, 'memberships', MEMBERSHIPS_CACHE_ID, nextMemberships);
      groupSyncTimes.current.set(community.id, Date.now());
      selectedCommunityRef.current = community.id;
      setSelectedCommunityId(community.id);
      setMessage(`You joined ${community.name}.`);
      try {
        const rows = await fetchCommunityPosts({ communityId: community.id, limit: GROUP_POST_CACHE_LIMIT });
        const activeIds = activeMembershipIds(nextMemberships);
        if (user) await mergeCachedGroupPosts(user.id, rows, activeIds, { fetchIds: new Set([community.id]) });
        applyPosts(capGroupPosts(mergeNewestFirst(postsRef.current, rows)));
      } catch {
        groupSyncTimes.current.delete(community.id);
        setErrorMessage(`You joined ${community.name}, but its posts could not be loaded. Please retry the group. Your membership is saved.`);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The community could not be joined. Please try again.');
    } finally { setBusy(false); }
  };
  const naira = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(kobo / 100);
  const earnTabs = [
    { id: 'campaigns', label: 'Campaigns' },
    { id: 'rewards', label: 'Rewards & Withdrawal' },
    { id: 'activity', label: 'History / Activity' },
  ] as const;
  const moveEarnTab = (current: typeof earnTabs[number]['id'], offset: number) => {
    const index = earnTabs.findIndex(tab => tab.id === current);
    const next = earnTabs[(index + offset + earnTabs.length) % earnTabs.length];
    setEarnTab(next.id);
    document.getElementById(`earn-tab-${next.id}`)?.focus();
  };
  const selectedCommunity = communities.find(community => community.id === selectedCommunityId) ?? null;
  const activeCommunityMembership = selectedCommunity ? memberships.find(membership => membership.community_id === selectedCommunity.id) : null;
  const canPostInCommunity = Boolean(user && adultVerified && activeCommunityMembership?.status === 'active');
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
  const filteredCommunityPosts = selectedCommunityPosts.filter(post => {
    const authorName = memberDisplayName(post.author_name, post.is_own);
    return !normalizedCommunityPostSearch || `${authorName} ${post.body}`.toLocaleLowerCase().includes(normalizedCommunityPostSearch);
  });
  const refreshCommunityFeed = async () => {
    if (communityFeedRefreshing) return;
    if (offline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setOffline(true);
      setErrorMessage("You're offline. Check your connection and try again.");
      return;
    }
    setCommunityFeedRefreshing(true);
    try {
      if (!selectedCommunityId) throw new Error('Group discussions could not be refreshed.');
      const refreshed = await syncGroup(selectedCommunityId, { force: true, throwOnError: true });
      if (!refreshed) throw new Error('Group discussions could not be refreshed.');
      setMessage('Group discussions are up to date.');
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Group discussions could not be refreshed.');
    } finally {
      setCommunityFeedRefreshing(false);
    }
  };
  const toggleCommunityPostLike = (postId: string) => {
    setLikedCommunityPosts(current => {
      const next = new Set(current);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      if (user) {
        try { window.localStorage.setItem(`signal:community-likes:${user.id}`, JSON.stringify(Array.from(next))); }
        catch { /* Like state stays in memory when browser storage is unavailable. */ }
      }
      return next;
    });
  };
  const replyToCommunityPost = (post: CommunityPost) => {
    const authorName = memberDisplayName(post.author_name, post.is_own);
    const mention = `@${authorName} `;
    setCommunityPostDraft(current => current.trim() ? `${current.trimEnd()}\n${mention}` : mention);
    window.requestAnimationFrame(() => communityComposerRef.current?.focus());
  };
  const openLeaveConfirmation = () => {
    setCommunityMenuOpen(false);
    setCommunityDialog('leave');
  };
  const leaveCommunity = async () => {
    if (!selectedCommunity) return;
    await runAction({action:'leave_community',communityId:selectedCommunity.id},'You left this community.',() => { setCommunityDialog(null); setSelectedCommunityId(''); });
  };
  useEffect(() => { if (selectedCommunityId) { window.scrollTo({top:0,behavior:'instant'}); document.getElementById('community-channel-title')?.focus({preventScroll:true}); } }, [selectedCommunityId]);
  useEffect(() => {
    if (area !== 'communities' || !selectedCommunityId || !user || loading || !sectionReady) return;
    void syncGroup(selectedCommunityId);
  }, [area, selectedCommunityId, user?.id, loading, sectionReady]);
  useEffect(() => {
    if (area !== 'communities') return;
    setOffline(typeof navigator !== 'undefined' && !navigator.onLine);
    const handleOnline = () => {
      setOffline(false);
      if (!sectionReady) { void load(); return; }
      if (!user) return;
      lastCommunityResumeSync.current = 0;
      void syncCommunitiesDelta(loadId.current, { force: true });
    };
    const handleOffline = () => setOffline(true);
    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) { setOffline(true); return; }
      if (!user || !sectionReady) return;
      void syncCommunitiesDelta(loadId.current, { force: false });
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [area, user?.id, sectionReady]);
  useEffect(() => {
    if (area !== 'communities' || loading || !sectionReady || !communityFocusId) return;
    if (communityFocusHandled.current === communityFocusId) return;
    const card = Array.from(document.querySelectorAll<HTMLElement>('.community-directory-card'))
      .find(element => element.dataset.communityId === communityFocusId);
    if (!card) return;
    communityFocusHandled.current = communityFocusId;
    card.scrollIntoView({ block: 'center' });
    card.focus({ preventScroll: true });
  }, [area, loading, sectionReady, communityFocusId, communities]);
  const openReport = (targetType: ReportTargetType, targetId: string, title: string) => { if (!user) { setErrorMessage('Sign in before reporting content.'); onAccount(); return; } setSelectedReport({ targetType, targetId, title }); setReportReason('other'); setReportDetails(''); setMessage(''); setErrorMessage(''); };
  const sendReport = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!selectedReport) return; setReportBusy(true); setMessage(''); setErrorMessage(''); try { await submitReport({ targetType: selectedReport.targetType, targetId: selectedReport.targetId, reasonCode: reportReason, details: reportDetails.trim() }); setMessage('Thanks. Your report has been sent to the review team.'); setSelectedReport(null); setReportDetails(''); } catch (error) { setErrorMessage(error instanceof Error ? error.message : 'The report could not be sent.'); } finally { setReportBusy(false); } };

  if (area === 'crypto') return <div className="product-area-layout">
    <CryptoComingSoon user={user} onBackToEarn={() => onArea('earn')} onAccount={onAccount} />
  </div>;

  return <div className="product-area-layout" data-area={area}>
    <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} topic={area}/>
    {area === 'services' || area === 'communities'
      ? <div className="product-area-compact-help"><button type="button" className="text-button" onClick={() => setHelpOpen(true)}><CircleHelp size={16}/> Help</button></div>
      : <section className="product-section-heading"><div className="product-section-label"><span className="product-section-icon">{copy.icon}</span><p>{area === 'news' ? 'Latest stories and updates' : 'Browse paid surveys and testing'}</p></div><button type="button" className="text-button" onClick={() => setHelpOpen(true)}><CircleHelp size={17}/> Help</button></section>}
    {area === 'communities' && offline && <div className="cg-offline" role="status"><WifiOff size={16} aria-hidden="true"/><span>{sectionReady ? "You're offline. Showing saved groups and posts." : "You're offline."}</span></div>}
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
          <div className="service-detail-safety"><MessageCircle size={17}/><p>Keep your first conversation in Project Goke. Don't share passwords, one-time codes or payment details with a provider.</p></div>
          <div className="service-detail-actions">
            {user && adultVerified ? <button type="button" className="primary-button" onClick={() => document.getElementById('service-inquiry-message')?.focus()}>Ask this provider <ArrowRight size={15}/></button>
            : user ? <button type="button" className="primary-button" onClick={() => onVerification({ mode: 'identity', category: 'individual' }, { origin: 'services' })}>Verify account to contact provider</button>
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
        <section className="panel product-workspace-panel service-directory-panel">{services.length ? <div className="product-workspace-grid">{services.map(item => <article className="product-data-card service-directory-card" key={item.id}><div className="product-data-meta"><span className="product-data-pill">{item.category_key}</span><span>{item.broad_area}</span></div><h3>{item.business_name}</h3><p>{item.description}</p>{item.price_note && <p><b>Price guide:</b> {item.price_note}</p>}{serviceReviews.filter(r => r.listing_id === item.id).slice(0,1).map(r => <p key={r.id}><b>{'★'.repeat(r.rating)}</b> {r.review_text}</p>)}<button type="button" className="primary-button" onClick={() => setSelectedServiceId(item.id)}>View service <ArrowRight size={15}/></button></article>)}</div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><Store size={23}/></div><h4>No approved services yet</h4><p>Listings appear here after review. You can submit a service below.</p></div>}</section>
        {user&&ownedServices.length>0&&<section className="panel product-workspace-panel"><h3>Your service listings</h3><p>Changes to public listings return to review before appearing again. Withdrawal removes the listing from public browsing without deleting its history.</p><div className="product-list-stack">{ownedServices.map(item=><article className="product-data-card" key={item.id}><div className="product-data-meta"><span className="product-data-pill">{formatStatus(item.status)}</span><span>{item.category_key} · {item.broad_area}</span></div><h4>{item.business_name}</h4>{item.review_reason&&<p>Reviewer note: {item.review_reason}</p>}{item.status!=='withdrawn'&&item.status!=='suspended'&&<><form className="product-workspace-form" onSubmit={event=>void submitAction(event,'manage_owned_service_listing',{id:item.id,mode:'edit'})}><label>Business or service name<input name="businessName" required minLength={2} maxLength={120} defaultValue={item.business_name}/></label><label>Category<select name="category" required defaultValue={item.category_key}>{['Home repairs','Learning','Events','Transport','Food','Technology','Personal services','Other'].map(category=><option key={category}>{category}</option>)}</select></label><label>What do you offer?<textarea name="description" required minLength={20} maxLength={1600} defaultValue={item.description}/></label><label>Broad area<input name="area" required minLength={2} maxLength={80} defaultValue={item.broad_area}/></label><label>Price guide<input name="priceNote" maxLength={160} defaultValue={item.price_note??''}/></label><button className="primary-button" disabled={busy}>Save changes and send for review</button></form><button type="button" className="text-button" disabled={busy} onClick={()=>{if(window.confirm('Withdraw this service listing? It will no longer appear in public browsing.'))void runAction({action:'manage_owned_service_listing',id:item.id,mode:'withdraw'},'Your service listing has been withdrawn.');}}>Withdraw listing</button></>}</article>)}</div>{olderServices&&<button type="button" className="outline-button" disabled={historyBusy} onClick={()=>void loadOlderHistory('services')}>{historyBusy?'Loading…':'Load older listings'}</button>}</section>}
        <section className="panel product-workspace-panel"><h3>List your service</h3>{user && adultVerified ? <form className="product-workspace-form" onSubmit={e => void submitAction(e, 'create_service_listing')}><label>Business or service name<input name="businessName" required minLength={2} maxLength={120} /></label><label>Category<select name="category" required defaultValue=""><option value="" disabled>Choose a category</option>{['Home repairs','Learning','Events','Transport','Food','Technology','Personal services','Other'].map(x => <option key={x}>{x}</option>)}</select></label><label>What do you offer?<textarea name="description" required minLength={20} maxLength={1600}/></label><label>Broad area, such as Yaba or Ikeja<input name="area" required minLength={2} maxLength={80}/></label><label>Price guide (optional)<input name="priceNote" maxLength={160} placeholder="e.g. Prices depend on the job"/></label><button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Send for review'} <ArrowRight size={15}/></button></form> : user ? <div className="product-empty">Service listings are locked until your account has been independently age-verified.</div> : <SignInPrompt onAccount={onAccount}/>}</section>
        {user && <section className="panel product-workspace-panel"><h3>Service messages</h3><p>Messages stay in the app. If you block someone, new messages between you will be stopped.</p>{serviceInquiries.length ? <div className="product-list-stack">{serviceInquiries.map(inquiry => <article className="product-data-card" key={inquiry.id}><div className="product-data-meta"><span className="product-data-pill">{formatStatus(inquiry.status)}</span><span>{inquiry.listing_name}</span></div><h3>{inquiry.subject}</h3>{inquiry.messages.map(m => <p key={m.id}><b>{m.sender_id === user?.id ? 'You' : 'Other participant'}:</b> {m.body}</p>)}{adultVerified && ['open','accepted'].includes(inquiry.status) && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'send_service_message',{inquiryId:inquiry.id})}><label>Reply<textarea name="message" required minLength={1} maxLength={2000}/></label><button className="primary-button" disabled={busy}>Send reply</button></form>}{adultVerified && inquiry.provider_id === user?.id && inquiry.status === 'open' && <button type="button" className="primary-button" disabled={busy} onClick={() => void runAction({action:'update_service_inquiry_status',inquiryId:inquiry.id,status:'accepted'},'You accepted the inquiry.')}>Accept inquiry</button>}{adultVerified && inquiry.requester_id === user?.id && inquiry.status === 'accepted' && <button type="button" className="primary-button" disabled={busy} onClick={() => void runAction({action:'update_service_inquiry_status',inquiryId:inquiry.id,status:'completed'},'Marked as completed. You can now leave an eligible review.')}>Mark completed</button>}{inquiry.requester_id === user?.id && inquiry.status === 'completed' && inquiry.has_review && <span className="product-data-pill">Review sent for moderation</span>}{adultVerified && inquiry.requester_id === user?.id && inquiry.status === 'completed' && !inquiry.has_review && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'submit_service_review',{listingId:inquiry.listing_id,inquiryId:inquiry.id})}><label>Rating<select name="rating" required defaultValue="5"><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Okay</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label><label>Your review<textarea name="reviewText" required minLength={8} maxLength={800}/></label><button className="primary-button" disabled={busy}>Send review for moderation</button></form>}</article>)}</div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><MessageCircle size={23}/></div><h4>No service conversations yet</h4><p>When you ask a provider about a listing, your private messages and replies will appear here.</p></div>}</section>}
      </>}
    </div>}
    {!loading && sectionReady && area === 'communities' && <div className="product-workspace community-workspace">
      {selectedCommunity ? <>
        <section className="community-page" aria-label={`${selectedCommunity.name} group discussions`}>
          <header className="cg-header">
            <button type="button" className="cg-back" onClick={() => setSelectedCommunityId('')}><ArrowLeft size={16} aria-hidden="true"/><span>All communities</span></button>
            <div className="cg-identity">
              <CommunityCover className="cg-cover" visual={communityVisual(selectedCommunity.slug)} icon={communityCoverIcon(selectedCommunity.slug, selectedCommunity.category_key)}/>
              <div className="cg-titleblock">
                <h2 id="community-channel-title" tabIndex={-1}>{selectedCommunity.name}</h2>
                <div className="cg-badges">
                  <span className="cg-badge">{selectedCommunity.category_key}</span>
                  <span className="cg-badge">{selectedCommunity.access_type === 'open' ? 'Open community' : 'Work-verified group'}</span>
                  <span className="cg-badge">{activeCommunityMembership?.status === 'muted' ? 'Posting restricted' : 'Member'}</span>
                  {typeof selectedCommunity.member_count === 'number' && <span className="cg-badge">{selectedCommunity.member_count.toLocaleString()} {selectedCommunity.member_count === 1 ? 'member' : 'members'}</span>}
                </div>
              </div>
              <div className="cg-menu-wrap" data-community-menu-root>
                <button type="button" className="cg-icon-button" aria-label="Group options" aria-haspopup="menu" aria-expanded={communityMenuOpen} onClick={() => setCommunityMenuOpen(value => !value)}><MoreHorizontal size={18}/></button>
                {communityMenuOpen && <div className="cg-menu" role="menu" aria-label="Group options">
                  <button type="button" role="menuitem" onClick={() => { setCommunityMenuOpen(false); setCommunityDialog('info'); }}><Info size={16} aria-hidden="true"/>Group info</button>
                  <button type="button" role="menuitem" onClick={() => { setCommunityMenuOpen(false); setCommunityDialog('rules'); }}><ClipboardCheck size={16} aria-hidden="true"/>Group rules</button>
                  <button type="button" role="menuitem" onClick={() => { setCommunityMenuOpen(false); openReport('community',selectedCommunity.id,selectedCommunity.name); }}><Flag size={16} aria-hidden="true"/>Report community</button>
                  <button type="button" role="menuitem" onClick={openLeaveConfirmation}><LogOut size={16} aria-hidden="true"/>Leave group</button>
                </div>}
              </div>
            </div>
            <p className="cg-description">{selectedCommunity.description}</p>
          </header>
          <div className="community-feed-toolbar">
            <label className="cg-search"><Search size={16} aria-hidden="true"/><span className="cg-sr-only">Search discussions</span><input type="search" aria-label="Search discussions" placeholder="Search discussions" value={communityPostSearch} onChange={event => setCommunityPostSearch(event.target.value)}/></label>
            <label className="cg-sort"><span className="cg-sr-only">Sort group discussions</span><select aria-label="Sort group discussions" value={communityFeedSort} onChange={event => setCommunityFeedSort(event.target.value as 'newest' | 'oldest')}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select><ChevronDown size={15} aria-hidden="true"/></label>
            <button type="button" className="cg-icon-button cg-refresh" aria-label="Refresh feed" disabled={communityFeedRefreshing || loading || offline} onClick={() => void refreshCommunityFeed()}><RefreshCw size={17} aria-hidden="true" className={communityFeedRefreshing ? 'is-refreshing' : undefined}/></button>
          </div>
          {canPostInCommunity && <form className="community-composer" onSubmit={e => void submitAction(e,'create_community_post',{communityId:selectedCommunity.id})}>
            <textarea ref={communityComposerRef} name="body" required minLength={1} maxLength={2400} aria-label="Your message" placeholder={`Write a post to ${selectedCommunity.name}...`} value={communityPostDraft} onChange={event => setCommunityPostDraft(event.target.value)}/>
            <div className="community-composer-row">
              {communityPostDraft.length >= 2200 && <p className="community-composer-count" aria-live="polite">{communityPostDraft.length.toLocaleString()} / 2,400 characters</p>}
              <button className="community-composer-submit" disabled={busy || !communityPostDraft.trim() || offline}>{busy ? 'Posting…' : 'Post to community'} <ArrowRight size={15}/></button>
            </div>
          </form>}
          {filteredCommunityPosts.length ? <div className="community-feed-list">{filteredCommunityPosts.map(post => {
            const authorName = memberDisplayName(post.author_name, post.is_own);
            const liked = likedCommunityPosts.has(post.id);
            return <article className="community-feed-post" key={post.id}>
              <div className="cg-post-head">
                <MemberAvatar name={authorName} src={post.is_own ? null : post.author_avatar_url}/>
                <div className="cg-post-author"><b>{authorName}</b><time dateTime={post.created_at}>{relativeTime(post.created_at)}</time></div>
                <div className="cg-menu-wrap" data-community-menu-root>
                  <button type="button" className="cg-icon-button cg-post-menu" aria-label="Post options" aria-haspopup="menu" aria-expanded={postMenuId === post.id} onClick={() => setPostMenuId(current => current === post.id ? '' : post.id)}><MoreHorizontal size={17}/></button>
                  {postMenuId === post.id && <div className="cg-menu" role="menu" aria-label="Post options">
                    <button type="button" role="menuitem" onClick={() => { setPostMenuId(''); openReport('community_post',post.id,`Post in ${post.community_slug}`); }}><Flag size={16} aria-hidden="true"/>Report</button>
                    {!post.is_own && <button type="button" role="menuitem" disabled={busy || offline} onClick={() => { setPostMenuId(''); void runAction({action:'block_user_from_post',postId:post.id},'Member muted.'); }}><VolumeX size={16} aria-hidden="true"/>Mute</button>}
                  </div>}
                </div>
              </div>
              <p className="cg-post-body">{post.body}</p>
              <div className="cg-post-actions">
                <button type="button" className="cg-action" aria-pressed={liked} onClick={() => toggleCommunityPostLike(post.id)}><Heart size={16} aria-hidden="true"/>{liked ? 'Liked' : 'Like'}</button>
                {canPostInCommunity && <button type="button" className="cg-action" onClick={() => replyToCommunityPost(post)}><MessageSquare size={16} aria-hidden="true"/>Reply</button>}
              </div>
            </article>;
          })}</div> : <div className="empty-state compact-empty community-channel-empty" role="status"><div className="empty-illustration"><MessageCircle size={23}/></div><h4>{selectedCommunityPosts.length ? 'No discussions match your search' : 'No posts in this group yet'}</h4><p>{selectedCommunityPosts.length ? 'Try another word or search for a member name.' : 'Start a useful discussion or share an update with this community.'}</p>{communityPostSearch && <button type="button" className="text-button" onClick={() => setCommunityPostSearch('')}>Clear search</button>}</div>}
        </section>
        {communityDialog && selectedCommunity && createPortal(<div className="cg-dialog-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) setCommunityDialog(null); }}>
          <section className="cg-dialog" role="dialog" aria-modal="true" aria-labelledby="community-dialog-title">
            <div className="cg-dialog-head">
              <h3 id="community-dialog-title">{communityDialog === 'info' ? 'Group info' : communityDialog === 'rules' ? 'Group rules' : `Leave ${selectedCommunity.name}?`}</h3>
              <button type="button" className="cg-icon-button cg-dialog-close" aria-label="Close group dialog" onClick={() => setCommunityDialog(null)}><X size={17}/></button>
            </div>
            {communityDialog === 'info' ? <>
              <div className="cg-info-identity">
                <CommunityCover className="cg-cover" visual={communityVisual(selectedCommunity.slug)} icon={communityCoverIcon(selectedCommunity.slug, selectedCommunity.category_key)}/>
                <div className="cg-info-copy"><b>{selectedCommunity.name}</b><span className="cg-badge">{selectedCommunity.category_key}</span></div>
              </div>
              <p className="cg-dialog-copy">{selectedCommunity.description}</p>
              <div className="cg-badges"><span className="cg-badge">{selectedCommunity.access_type === 'open' ? 'Open community' : 'Work-verified group'}</span><span className="cg-badge">{activeCommunityMembership?.status === 'muted' ? 'Posting restricted' : 'Member'}</span>{typeof selectedCommunity.member_count === 'number' && <span className="cg-badge">{selectedCommunity.member_count.toLocaleString()} {selectedCommunity.member_count === 1 ? 'member' : 'members'}</span>}</div>
              <div className="cg-dialog-actions"><button type="button" onClick={() => setCommunityDialog(null)}>Close</button></div>
            </> : communityDialog === 'rules' ? <>
              <p className="cg-dialog-copy cg-dialog-rules">{selectedCommunity.rules}</p>
              <div className="cg-dialog-actions"><button type="button" onClick={() => setCommunityDialog(null)}>Close</button></div>
            </> : <>
              <p className="cg-dialog-copy">You will stop seeing posts from this group. You can join again later if the group allows new members.</p>
              <div className="cg-dialog-actions"><button type="button" onClick={() => setCommunityDialog(null)}>Cancel</button><button type="button" className="cg-danger-button" disabled={busy || offline} onClick={() => void leaveCommunity()}>{busy ? 'Leaving…' : 'Leave group'}</button></div>
            </>}
          </section>
        </div>, document.body)}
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
            return <article className="product-data-card community-directory-card" key={c.id} data-community-id={c.id} tabIndex={-1}>
              <div className="community-directory-top">
                <CommunityCover className="community-directory-cover" visual={communityVisual(c.slug)} icon={communityCoverIcon(c.slug, c.category_key)}/>
                <div className="community-directory-copy">
                  <h3>{c.name}</h3>
                  <p className="community-directory-description">{c.description}</p>
                </div>
              </div>
              <div className="product-data-meta community-directory-badges"><span className="product-data-pill">{c.category_key}</span><span className="product-data-pill">{isReportersGroup ? 'Approved reporters' : isProfessional ? 'Work verification required' : 'Open community'}</span>{typeof c.member_count === 'number' && <span className="product-data-pill">{c.member_count.toLocaleString()} {c.member_count === 1 ? 'member' : 'members'}</span>}</div>
              <details className="community-directory-rules"><summary>Group rules</summary><p>{c.rules}</p></details>
              {user ? <div className="community-directory-actions">
                <span className="product-data-pill">{membership?.status === 'active' ? 'Member' : membership?.status === 'muted' ? 'Posting restricted' : membership?.status === 'banned' ? 'Removed from group' : membership?.status === 'removed' ? 'Access removed' : request?.status === 'pending' ? 'Waiting for review' : request?.status === 'rejected' ? 'Request declined' : request?.status === 'revoked' ? 'Work verification expired' : request?.status === 'approved' ? 'Approved to join' : 'Not joined'}</span>
                {membership?.status === 'active' ? <button type="button" className="primary-button" onClick={() => setSelectedCommunityId(c.id)}>Open group <ArrowRight size={15}/></button>
                : restrictedMembership ? <span className="settings-help">Contact a moderator if you think this is a mistake.</span>
                : isReportersGroup ? reporterState?.status === 'approved'
                  ? <button type="button" className="primary-button" disabled={busy || !adultVerified || offline} onClick={() => void joinCommunity(c)}>Join Reporters group</button>
                  : <span className="settings-help">For approved reporters</span>
                : !isProfessional ? <button type="button" className="primary-button" disabled={busy || offline} onClick={() => adultVerified ? void joinCommunity(c) : onVerification({ mode: 'identity', category: 'individual', communityId: c.id, communityName: c.name })}>{adultVerified ? 'Join community' : 'Verify account to join'}</button>
                : request?.status === 'approved' ? <button type="button" className="primary-button" disabled={busy || !adultVerified || !occupationAccess?.eligible || offline} onClick={() => void joinCommunity(c)}>Join group</button>
                : request?.status === 'pending' ? <span className="settings-help">Your request is waiting for a moderator.</span>
                : !occupationAccess?.eligible ? <button type="button" className="primary-button" onClick={() => onVerification({ mode: 'work', category: occupationAccess?.category ?? 'artisan', occupation: occupationAccess?.occupation ?? undefined, communityId: c.id, communityName: c.name })}>Verify your work first</button>
                : <button type="button" className="primary-button" disabled={busy || !adultVerified || offline} onClick={() => void runAction({ action: 'request_community_occupation_access', communityId: c.id }, `Your request to join ${c.name} has been sent.`)}>{request?.status === 'rejected' || request?.status === 'revoked' ? 'Request access again' : 'Request to join'}</button>}
              </div> : <button type="button" className="primary-button" onClick={onAccount}>Sign in to join</button>}
              {isProfessional && request?.status === 'rejected' && request.review_reason && <p className="settings-help">Reason: {request.review_reason}</p>}
              {isProfessional && request?.status === 'revoked' && <p className="settings-help">Your group access was removed because your work verification is no longer active. Complete verification again before requesting access.</p>}
              {user && <button type="button" className="text-button community-directory-report" onClick={() => openReport('community',c.id,c.name)}><Flag size={12}/> Report group</button>}
            </article>;
          })}</div> : <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><UsersRound size={23}/></div><h4>{communities.length ? 'No groups match your search' : 'No communities available yet'}</h4><p>{communities.length ? 'Try another name or choose a different category.' : 'Community groups will appear here when they are published. Check back for new groups.'}</p>{(communitySearch || communityCategory !== 'all') && <button type="button" className="text-button" onClick={() => { setCommunitySearch(''); setCommunityCategory('all'); }}>Clear filters</button>}</div>}
        </section>
        {user && blockedUsers.length > 0 && <section className="panel product-workspace-panel"><h3>Blocked members</h3><p>Blocked members are hidden from the feeds covered by this setting. Unblocking allows their content to appear again.</p><div className="community-blocked-list">{blockedUsers.map(blocked => { const blockedName = memberDisplayName(blocked.display_name); return <article className="community-blocked-row" key={blocked.blocked_id}><MemberAvatar name={blockedName} src={blocked.avatar_url}/><div><h4>{blockedName}</h4><p>Blocked {new Date(blocked.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</p></div><button type="button" className="text-button" disabled={busy || offline} onClick={() => void runAction({action:'unblock_user',userId:blocked.blocked_id},'Member unblocked.')}>Unblock</button></article>; })}</div></section>}
      </>}
    </div>}
    {!loading && sectionReady && area === 'news' && <div className="product-workspace news-workspace">
      <section className="panel product-workspace-panel news-feed-panel">
        {selectedNews ? <>
          <button type="button" className="text-button news-detail-back" onClick={() => setSelectedNewsId('')}><ArrowLeft size={16}/> All stories</button>
          <article className="news-detail-shell">
            <header className="news-detail-header">
              <div className="news-detail-kicker"><span><Newspaper size={14}/></span> PROJECT GOKE NEWS</div>
              <div className="news-detail-meta"><span className="product-data-pill">{selectedNews.category_key}</span><time dateTime={selectedNews.published_at}>{relativeTime(selectedNews.published_at)}</time><span className={`news-status-tag status-${selectedNews.status}`}>{selectedNews.status === 'retracted' ? 'Retracted' : selectedNews.status === 'corrected' ? 'Corrected' : 'Published'}</span></div>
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
        </> : <>
          <div className="compact-section-head"><div className="compact-section-head-copy"><span className="eyebrow">NEWS</span><h2>Reviewed news</h2><p>Stories checked by editors.</p></div><span className="compact-section-head-icon"><Newspaper size={20}/></span></div>
          {audienceNews.length ? <div className="news-story-grid">{placeFeedAds(audienceNews, newsAds).map(entry => entry.type === 'item' ? <article className="news-story-card" key={entry.item.id}>
            <div className="news-story-card-top"><span className="product-data-pill">{entry.item.category_key}</span><span className="product-data-pill">{entry.item.audience === 'student' ? 'Student news' : 'Regular news'}</span><time dateTime={entry.item.published_at}>{relativeTime(entry.item.published_at)}</time></div>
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
        <div className="workspace-tabs earn-tabs" role="tablist" aria-label="Earn sections">
          {earnTabs.map(tab => <button key={tab.id} id={`earn-tab-${tab.id}`} type="button" role="tab" aria-selected={earnTab === tab.id} aria-controls={`earn-panel-${tab.id}`} tabIndex={earnTab === tab.id ? 0 : -1} onClick={() => setEarnTab(tab.id)} onKeyDown={event => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); moveEarnTab(tab.id, 1); }
            else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); moveEarnTab(tab.id, -1); }
          }}>{tab.label}</button>)}
        </div>
        {earnTab === 'campaigns' && <div className="earn-tab-panel" role="tabpanel" id="earn-panel-campaigns" aria-labelledby="earn-tab-campaigns">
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
                  <div className="earn-detail-action-copy"><b>{applications.some(a => a.campaign_id === selectedCampaign.id) ? 'You’re already in the queue' : adultVerified ? 'Ready to take part?' : 'Verification needed'}</b><small>{applications.some(a => a.campaign_id === selectedCampaign.id) ? 'Follow your application status in History / Activity.' : adultVerified ? 'Submit your application when you’re ready.' : 'Complete independent adult verification before applying.'}</small></div>
                  {applications.some(a => a.campaign_id === selectedCampaign.id) ? <span className="product-data-pill">Already applied</span> : <button type="button" className="primary-button earn-apply-button" disabled={busy || !adultVerified} onClick={() => void runAction({ action: 'apply_campaign', campaignId: selectedCampaign.id, over18: true }, 'Application received. Check History / Activity for the next step.')}>Apply to take part <ArrowRight size={16}/></button>}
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
        </div>}
        {earnTab === 'rewards' && <div className="earn-tab-panel" role="tabpanel" id="earn-panel-rewards" aria-labelledby="earn-tab-rewards">
          <section className="panel product-workspace-panel earn-panel earn-rewards">
            <h3>Rewards & withdrawal</h3>
            <div className="earn-reward-section">
              <h4>Available balance</h4>
              <div className="product-ledger-total">{balance ? naira(balance.available_kobo) : 'Unavailable'}</div>
            </div>
            <div className="earn-reward-section">
              <h4>Approved rewards</h4>
              {rewards.length > 0 ? <div className="product-list-stack">{rewards.slice(0,10).map(r => <article className="product-list-row" key={r.id}><div><h4>{formatStatus(r.entry_type)}</h4><p>{r.note || r.reference} · <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleDateString()}</time></p></div><span className="product-data-pill">{naira(r.amount_kobo)}</span></article>)}</div> : <div className="product-empty">No approved reward entries yet. Rewards are added after completed work has been reviewed.</div>}
            </div>
            <div className="earn-reward-section">
              <h4>Payout bank accounts</h4>
              {destinations.length > 0 ? <ul className="earn-payout-accounts">{destinations.map(d => <li key={d.id}><span className="product-data-pill">Verified</span><strong>{d.masked_label}</strong></li>)}</ul> : <div className="product-empty">No verified payout destination is available. Finance must review and add your destination before you can withdraw.</div>}
            </div>
            <div className="earn-reward-section">
              <h4>Withdrawal request</h4>
              <form className="product-workspace-form" onSubmit={e => { setPayoutProtection(true); void submitAction(e,'request_payout'); }} onFocus={() => setPayoutProtection(true)} onInput={() => setPayoutProtection(true)} onBlur={e => { const next = e.relatedTarget; if (!(next instanceof Node) || !e.currentTarget.contains(next)) setPayoutProtection(false); }}>
                <label>Withdrawal amount in naira<input name="amountNaira" type="number" min="100" max={balance ? Math.floor(balance.available_kobo / 100) : undefined} step="1" required/></label>
                <label>Payout destination<select aria-label="Payout destination" name="destinationRef" required defaultValue=""><option value="" disabled>Select a verified destination</option>{destinations.map(d => <option key={d.id} value={d.provider_ref}>{d.masked_label}</option>)}</select></label>
                <div className="product-status-message">{adultVerified ? 'Adult eligibility is verified for this account.' : 'Payout requests remain locked until adult eligibility is independently verified.'}</div>
                <button className="primary-button" disabled={busy || !adultVerified || !destinations.length || !balance || balance.available_kobo < 10000}>{busy ? 'Sending…' : 'Request withdrawal'} <ArrowRight size={15}/></button>
              </form>
            </div>
          </section>
        </div>}
        {earnTab === 'activity' && <div className="earn-tab-panel" role="tabpanel" id="earn-panel-activity" aria-labelledby="earn-tab-activity">
          <section className="panel product-workspace-panel earn-panel earn-activity">
            <h3>History / activity</h3>
            <div className="earn-reward-section">
              <h4>Campaign applications</h4>
              {applications.length ? <div className="product-list-stack">{applications.map(a => <article className="product-data-card" key={a.id}><div className="product-data-meta"><span className="product-data-pill">{formatStatus(a.status)}</span><time dateTime={a.applied_at}>{new Date(a.applied_at).toLocaleDateString()}</time></div><p>{a.review_reason || 'No review note yet.'}</p>{['declined','evidence_declined'].includes(a.status) && !a.has_appeal && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'submit_campaign_appeal',{applicationId:a.id})}><label>Ask for a review of this decision<textarea name="reason" required minLength={20} maxLength={1600} placeholder="Explain what you think was missed and include relevant context."/></label><button className="primary-button" disabled={busy}>Submit appeal</button></form>}{a.has_appeal && <span className="product-data-pill">Appeal already submitted</span>}{['accepted','in_progress','evidence_declined'].includes(a.status) && <form className="product-workspace-form" onSubmit={e => void submitAction(e,'submit_campaign_evidence',{applicationId:a.id})}><label>Evidence details<textarea name="evidenceText" maxLength={3000} placeholder="Describe what you completed"/></label><label>Evidence link (HTTPS, optional)<input name="evidenceUrl" type="url" placeholder="https://…"/></label><button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Submit evidence'}</button></form>}</article>)}</div> : <div className="product-empty">You have not applied to a campaign yet.</div>}
            </div>
            <div className="earn-reward-section">
              <h4>Payout requests</h4>
              {payouts.length > 0 ? <div className="product-list-stack">{payouts.map(p => <article className="product-list-row" key={p.id}><div><h4>{naira(p.amount_kobo)}</h4><p>{p.review_reason || 'Waiting for the finance team.'}</p></div><span className="product-data-pill">{formatStatus(p.status)}</span></article>)}</div> : <div className="product-empty">No payout requests yet. Any request you submit will appear here with its review status.</div>}
            </div>
          </section>
        </div>}
      </>}
    </div>}
    {selectedReport && <section className="panel product-workspace-panel" aria-label="Report content"><h3>Report: {selectedReport.title}</h3><form className="product-workspace-form" onSubmit={sendReport}><label>Reason<select value={reportReason} onChange={e => setReportReason(e.target.value as ReportReasonCode)}><option value="privacy">Privacy concern</option><option value="misleading_terms">Misleading information or terms</option><option value="harassment">Harassment</option><option value="safety">Safety concern</option><option value="spam">Spam</option><option value="other">Something else</option></select></label><label>Details (optional)<textarea value={reportDetails} onChange={e => setReportDetails(e.target.value)} maxLength={2000} placeholder="What should the review team know?"/></label><div className="product-data-meta"><button className="primary-button" disabled={reportBusy}>{reportBusy ? 'Sending…' : 'Send report'}</button><button type="button" className="text-button" onClick={() => setSelectedReport(null)}>Cancel</button></div></form></section>}
  </div>;
}

function SignInPrompt({ onAccount }: { onAccount: () => void }) {
  return <div className="product-empty">Sign in to submit information and manage your activity. <button type="button" className="text-button" onClick={onAccount}>Go to sign in <ArrowRight size={14}/></button></div>;
}
