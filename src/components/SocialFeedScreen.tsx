import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { User } from '@supabase/supabase-js';
import { Share } from '@capacitor/share';
import { ArrowLeft, BadgeCheck, Ban, Bookmark, Flag, Heart, MessageCircle, MoreHorizontal, RefreshCw, Search, Send, Share2, Store, UserCheck, UserPlus, Users, X } from 'lucide-react';
import '../styles/social.css';
import ExpandableBio from './ExpandableBio';
import { submitReport, type ReportReasonCode } from '../services/reportApi';
import { messagingAction } from '../services/messagingApi';
import { supabase } from '../lib/supabase';
import PrivatePhoto from './PrivatePhoto';
import SponsoredFeedCard from './SponsoredFeedCard';
import EarlySupporterBadge from './EarlySupporterBadge';
import UserSearch from './UserSearch';
import OfficialWelcomeArt from './OfficialWelcomeArt';
import { isOfficialWelcomePost } from '../lib/officialWelcome';
import { memberSince } from '../lib/relativeTime';
import { placeFeedAds, useFeedAds } from '../lib/feedAds';
import { createSocialComment, deleteSocialPost, fetchCommunities, fetchOfficialWelcomePosts, fetchSocialComments, fetchSocialConnections, fetchSocialPosts, fetchSocialProfile, productAction, setSocialAuthorMute, setSocialPostHide, setSocialPostSave, updateSocialPost, type Community, type SocialComment, type SocialConnection, type SocialPost, type SocialProfile } from '../services/productApi';
function relationshipLabel(value:string){return ({single:'Single',in_a_relationship:'In a relationship',engaged:'Engaged',married:'Married',prefer_not_to_say:'Prefer not to say'} as Record<string,string>)[value]??value;}
function formatCount(value:number){return value<1000?String(value):`${(value/1000).toFixed(1)}k`;}
function connectionLocation(person:SocialConnection){return person.location_label||[person.city,person.state_name].filter(Boolean).join(', ')||null;}
function relativeTime(value:string){
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return '';
 const diff=Date.now()-date.getTime();
 const minutes=Math.floor(diff/60000);
 if(minutes<1)return 'Just now';
 if(minutes<60)return `${minutes}m`;
 if(date.toDateString()===new Date(Date.now()-86400000).toDateString())return 'Yesterday';
 if(diff<86400000)return `${Math.floor(diff/3600000)}h`;
 return date.toLocaleDateString(undefined,date.getFullYear()===new Date().getFullYear()?{day:'numeric',month:'short'}:{day:'numeric',month:'short',year:'numeric'});
}
const reasonOptions=<><option value="privacy">Privacy concern</option><option value="misleading_terms">Misleading information</option><option value="harassment">Harassment</option><option value="safety">Safety concern</option><option value="spam">Spam</option><option value="other">Other</option></>;
type PostReportChoice = 'spam' | 'harassment' | 'impersonation' | 'scam' | 'misleading' | 'inappropriate' | 'other';
type ConnectionHistory = { profileId: string; kind: 'followers' | 'following' };
type SocialSearchKind = 'people' | 'posts' | 'communities';
function readConnectionHistory(): ConnectionHistory | null {
 const state = window.history.state && typeof window.history.state === 'object' ? (window.history.state as { socialConnections?: unknown }).socialConnections : null;
 if (!state || typeof state !== 'object') return null;
 const { profileId, kind } = state as { profileId?: unknown; kind?: unknown };
 return typeof profileId === 'string' && profileId && (kind === 'followers' || kind === 'following') ? { profileId, kind } : null;
}
function readSearchHistory(): boolean {
 const state = window.history.state && typeof window.history.state === 'object' ? window.history.state as { socialSearch?: unknown; socialConnections?: unknown } : null;
 return state?.socialSearch === true && !state.socialConnections;
}
const postReportChoices: { value: PostReportChoice; label: string }[] = [
 { value: 'spam', label: 'Spam' },
 { value: 'harassment', label: 'Harassment' },
 { value: 'impersonation', label: 'Impersonation' },
 { value: 'scam', label: 'Scam/Fraud' },
 { value: 'misleading', label: 'Misleading' },
 { value: 'inappropriate', label: 'Inappropriate' },
 { value: 'other', label: 'Other' },
];
const postReportCodes: Record<PostReportChoice, ReportReasonCode> = {
 spam: 'spam', harassment: 'harassment', impersonation: 'privacy', scam: 'safety', misleading: 'misleading_terms', inappropriate: 'other', other: 'other',
};
type SocialFeedScreenProps = { user: User | null; noticeTarget?: { type: 'profile' | 'post'; id: string } | null; onAccount: () => void; onOpenProfile?: (userId: string) => void; onOpenCommunity?: (communityId: string) => void };
export default function SocialFeedScreen({ user, noticeTarget = null, onAccount, onOpenProfile, onOpenCommunity }: SocialFeedScreenProps) {
 const [posts,setPosts]=useState<SocialPost[]>([]);
 const [profile,setProfile]=useState<SocialProfile|null>(null);
 const [selectedProfile,setSelectedProfile]=useState('');
 const [connections,setConnections]=useState<SocialConnection[]>([]);
 const [connectionKind,setConnectionKind]=useState<'followers'|'following'|''>('');
 const [connectionsState,setConnectionsState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [connectionsError,setConnectionsError]=useState('');
 const [connectionsRetry,setConnectionsRetry]=useState(0);
 const [connectionSearch,setConnectionSearch]=useState('');
 const [connectionBusyId,setConnectionBusyId]=useState('');
 const [connectionActionError,setConnectionActionError]=useState('');
 const connectionHistoryRef=useRef(false);
 const connectionBackPendingRef=useRef(false);
 const pendingConnectionProfileRef=useRef('');
 const restoredConnectionRef=useRef<ConnectionHistory|null>(readConnectionHistory());
 const [comments,setComments]=useState<Record<string,SocialComment[]>>({});
 const [commentsLoading,setCommentsLoading]=useState(false);
 const [commentOpen,setCommentOpen]=useState('');
 const [commentDrafts,setCommentDrafts]=useState<Record<string,string>>({});
 const [replyTarget,setReplyTarget]=useState<string|null>(null);
 const [replyDraft,setReplyDraft]=useState('');
 const [commentReport,setCommentReport]=useState<{postId:string;commentId:string}|null>(null);
 const [commentReportReason,setCommentReportReason]=useState<ReportReasonCode>('other');
 const [commentReportDetails,setCommentReportDetails]=useState('');
 const [postDraft,setPostDraft]=useState('');
 const [postPhoto,setPostPhoto]=useState<File|null>(null);
 const photoInput=useRef<HTMLInputElement>(null);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [adultVerified,setAdultVerified]=useState(false);
 const [followingFeed,setFollowingFeed]=useState(false);
 const [offline,setOffline]=useState(!navigator.onLine);
 const [menuOpen,setMenuOpen]=useState('');
 const [searchOpen,setSearchOpen]=useState(false);
 const [searchQuery,setSearchQuery]=useState('');
 const [searchKind,setSearchKind]=useState<SocialSearchKind>('people');
 const [communityRows,setCommunityRows]=useState<Community[]>([]);
 const [communityState,setCommunityState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [communityError,setCommunityError]=useState('');
 const [communityRetry,setCommunityRetry]=useState(0);
 const searchHistoryRef=useRef(false);
 const searchBackPendingRef=useRef(false);
 const pendingSearchProfileRef=useRef('');
 const searchInputRef=useRef<HTMLInputElement>(null);
 const restoredSearchRef=useRef(readSearchHistory());
 const [postError,setPostError]=useState<{postId:string;text:string}|null>(null);
 const [reportPostId,setReportPostId]=useState('');
 const [reportReason,setReportReason]=useState<PostReportChoice>('other');
 const [reportDetails,setReportDetails]=useState('');
 const [reportBusy,setReportBusy]=useState(false);
 const [reportError,setReportError]=useState('');
 const [editingPost,setEditingPost]=useState('');
 const [editDraft,setEditDraft]=useState('');
 const [deletingPost,setDeletingPost]=useState('');
 const [profileReportOpen,setProfileReportOpen]=useState(false);
 const [profileReportReason,setProfileReportReason]=useState<PostReportChoice>('other');
 const [profileReportDetails,setProfileReportDetails]=useState('');
 const [profileReportBusy,setProfileReportBusy]=useState(false);
 const [profileReportError,setProfileReportError]=useState('');
 // Guests see a read-only preview of the seeded official welcome post. It is
 // fetched through the public feed and never triggers authenticated RPCs.
 const [officialPreview,setOfficialPreview]=useState<SocialPost|null>(null);
 const [officialState,setOfficialState]=useState<'loading'|'ready'|'error'>('loading');
  const [expandedPosts,setExpandedPosts]=useState<Record<string,boolean>>({});
 const sharedPostHandled=useRef(false);
 const discoverAds=useFeedAds('discover',user,{enabled:!selectedProfile&&!followingFeed});
 const load=async()=>{
  if(!user)return;
  setLoading(true);setError('');
  try{
   const [feed,age]=await Promise.all([fetchSocialPosts(followingFeed),productAction<{data:{adultVerified:boolean}}>({action:'get_my_age_status'})]);
   setPosts(feed);setAdultVerified(Boolean(age.data?.adultVerified));
  }catch{setError(!navigator.onLine?"You're offline. Check your connection.":"Couldn't load posts. Try again.");}
  finally{setLoading(false);}
 };
 useEffect(()=>{setPosts([]);setProfile(null);setSelectedProfile('');setComments({});setConnectionKind('');setConnections([]);setConnectionsState('idle');setConnectionsError('');setConnectionSearch('');setConnectionActionError('');connectionHistoryRef.current=false;connectionBackPendingRef.current=false;pendingConnectionProfileRef.current='';setSearchOpen(false);setSearchQuery('');setSearchKind('people');setCommunityRows([]);setCommunityState('idle');setCommunityError('');searchHistoryRef.current=false;searchBackPendingRef.current=false;pendingSearchProfileRef.current='';if(user)void load();else setLoading(false);},[user?.id,followingFeed]);
 useEffect(()=>{
  const restored=restoredConnectionRef.current;
  if(!user||!restored)return;
  restoredConnectionRef.current=null;
  setSelectedProfile(restored.profileId);setConnectionKind(restored.kind);setConnectionsState('loading');connectionHistoryRef.current=true;
 },[user?.id]);
 useEffect(()=>{
  if(!user||!restoredSearchRef.current)return;
  restoredSearchRef.current=false;
  setSearchOpen(true);searchHistoryRef.current=true;
 },[user?.id]);
 useEffect(()=>{
  if(!searchOpen)return;
  const frame=window.requestAnimationFrame(()=>searchInputRef.current?.focus({preventScroll:true}));
  return ()=>window.cancelAnimationFrame(frame);
 },[searchOpen]);
 useEffect(()=>{if(!user)return;const online=()=>{if(!document.hidden)void load();};window.addEventListener('online',online);return()=>window.removeEventListener('online',online);},[user?.id,followingFeed]);
 useEffect(()=>{const update=()=>setOffline(!navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
 // Guest read-only preview: the official welcome post is public, so it loads
 // without a session and without invoking any authenticated RPC.
 const loadOfficialPreview=async()=>{
  setOfficialState('loading');
  try{const rows=await fetchOfficialWelcomePosts();setOfficialPreview(rows.find(isOfficialWelcomePost)??null);setOfficialState('ready');}
  catch{setOfficialState('error');}
 };
 useEffect(()=>{if(user)return;void loadOfficialPreview();},[user?.id]);
 // A shared ?post= deep link focuses the official preview for guests too.
 useEffect(()=>{
  if(user||officialState!=='ready'||!officialPreview)return;
  const sharedId=new URLSearchParams(window.location.search).get('post');
  if(!sharedId||sharedId!==officialPreview.id)return;
  const element=document.getElementById(`social-post-${sharedId}`);
  element?.scrollIntoView({behavior:'smooth',block:'center'});
  element?.focus({preventScroll:true});
 },[user?.id,officialState,officialPreview?.id]);
 useEffect(()=>{if(!user)return;if(noticeTarget?.type==='profile')setSelectedProfile(noticeTarget.id);else if(noticeTarget?.type==='post'){setSelectedProfile('');setCommentOpen(noticeTarget.id);void fetchSocialComments(noticeTarget.id).then(rows=>setComments(current=>({...current,[noticeTarget.id]:rows}))).catch(e=>setError(e instanceof Error?e.message:"Couldn't load comments. Try again."));document.getElementById(`social-post-${noticeTarget.id}`)?.scrollIntoView({behavior:'smooth',block:'center'});}},[noticeTarget?.type,noticeTarget?.id,posts.length]);
 // A shared ?post= link scrolls straight to the referenced post once the feed is ready.
 useEffect(()=>{
  if(sharedPostHandled.current||loading||!posts.length)return;
  const sharedId=new URLSearchParams(window.location.search).get('post');
  if(!sharedId||!posts.some(post=>post.id===sharedId))return;
  sharedPostHandled.current=true;
  setSelectedProfile('');
  const element=document.getElementById(`social-post-${sharedId}`);
  element?.scrollIntoView({behavior:'smooth',block:'center'});
  element?.focus({preventScroll:true});
 },[loading,posts]);
 // Close the comment or report sheet if its post leaves the feed.
 useEffect(()=>{if(commentOpen&&!loading&&!posts.some(post=>post.id===commentOpen))setCommentOpen('');},[commentOpen,loading,posts]);
 useEffect(()=>{if(reportPostId&&!loading&&!posts.some(post=>post.id===reportPostId)){setReportPostId('');setReportError('');}},[reportPostId,loading,posts]);
 // The sheets are keyboard dismissible, lock page scrolling and focus their first field.
 useEffect(()=>{
  if(!commentOpen)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setCommentOpen('');};
  window.addEventListener('keydown',onKey);
  const previousOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  document.querySelector<HTMLInputElement>('.social-sheet-form input')?.focus({preventScroll:true});
  return()=>{window.removeEventListener('keydown',onKey);document.body.style.overflow=previousOverflow;};
 },[commentOpen]);
 useEffect(()=>{
  if(!reportPostId)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){setReportPostId('');setReportError('');}};
  window.addEventListener('keydown',onKey);
  const previousOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  document.querySelector<HTMLElement>('.social-report-sheet select')?.focus({preventScroll:true});
  return()=>{window.removeEventListener('keydown',onKey);document.body.style.overflow=previousOverflow;};
 },[reportPostId]);
 // The post overflow menu closes on an outside press or Escape.
 useEffect(()=>{
  if(!menuOpen)return;
  const onPointerDown=(event:MouseEvent)=>{if(!(event.target instanceof Element)||!event.target.closest('.social-post-menu-wrap,.social-profile-menu-wrap'))setMenuOpen('');};
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenuOpen('');};
  document.addEventListener('mousedown',onPointerDown);
  window.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('mousedown',onPointerDown);window.removeEventListener('keydown',onKey);};
 },[menuOpen]);
 useEffect(()=>{
  if(!selectedProfile){setProfile(null);setProfileReportOpen(false);setProfileReportError('');return;}
  setProfileReportOpen(false);setProfileReportError('');
  let active=true;
  fetchSocialProfile(selectedProfile).then(value=>{if(active)setProfile(value);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Couldn't load the profile. Try again.");});
  return()=>{active=false;};
 },[selectedProfile]);
 useEffect(()=>{
  if(!selectedProfile||!connectionKind){setConnections([]);setConnectionsState('idle');setConnectionsError('');setConnectionSearch('');setConnectionActionError('');return;}
  let active=true;
  setConnectionsState('loading');setConnectionsError('');
  fetchSocialConnections(selectedProfile,connectionKind).then(value=>{
   if(!active)return;
   setConnections(Array.isArray(value)?value:[]);setConnectionsState('ready');
  }).catch(e=>{
   if(!active)return;
   setConnections([]);setConnectionsState('error');
   setConnectionsError(!navigator.onLine?"You're offline. Check your connection.":(e instanceof Error&&e.message?e.message:"Couldn't load connections. Try again."));
  });
  return()=>{active=false;};
 },[selectedProfile,connectionKind,connectionsRetry]);
 useEffect(()=>{
  if(!searchOpen||searchKind!=='communities')return;
  let active=true;
  setCommunityState('loading');setCommunityError('');
  fetchCommunities().then(value=>{
   if(!active)return;
   setCommunityRows(Array.isArray(value)?value:[]);setCommunityState('ready');
  }).catch(err=>{
   if(!active)return;
   setCommunityRows([]);setCommunityState('error');
   setCommunityError(!navigator.onLine?"You're offline. Check your connection.":(err instanceof Error&&err.message?err.message:"Couldn't load communities. Try again."));
  });
  return()=>{active=false;};
 },[searchOpen,searchKind,communityRetry]);
 // Followers and Following are history destinations so Android/system Back
 // returns to the profile that opened them.
 useEffect(()=>{
  const onBack=(event:PopStateEvent)=>{
   const state=event.state&&typeof event.state==='object'?(event.state as {socialConnections?:{profileId?:unknown;kind?:unknown}}).socialConnections:null;
   if(state&&typeof state.profileId==='string'&&(state.kind==='followers'||state.kind==='following')){
    setSelectedProfile(state.profileId);setConnectionKind(state.kind);
    connectionHistoryRef.current=true;
    connectionBackPendingRef.current=false;
    pendingConnectionProfileRef.current='';
   }else if(connectionKind||connectionBackPendingRef.current){
    const target=pendingConnectionProfileRef.current;
    pendingConnectionProfileRef.current='';
    connectionBackPendingRef.current=false;
    connectionHistoryRef.current=false;
    setConnectionKind('');setConnectionSearch('');setConnectionActionError('');
    if(target)setSelectedProfile(target);
   }
  };
  window.addEventListener('popstate',onBack);
  return()=>window.removeEventListener('popstate',onBack);
 },[connectionKind]);
 // Social search is a dedicated history destination with the same Android/system Back behaviour.
 useEffect(()=>{
  const onBack=(event:PopStateEvent)=>{
   const state=event.state&&typeof event.state==='object'?(event.state as {socialSearch?:unknown}).socialSearch:null;
   if(state===true){
    setSearchOpen(true);searchHistoryRef.current=true;searchBackPendingRef.current=false;pendingSearchProfileRef.current='';
    return;
   }
   if(searchOpen||searchBackPendingRef.current){
    const target=pendingSearchProfileRef.current;
    pendingSearchProfileRef.current='';
    searchBackPendingRef.current=false;
    searchHistoryRef.current=false;
    setSearchOpen(false);setSearchQuery('');
    if(target){setSelectedProfile(target);setConnectionKind('');}
   }
  };
  window.addEventListener('popstate',onBack);
  return()=>window.removeEventListener('popstate',onBack);
 },[searchOpen]);
 const normalizedSearchQuery=searchQuery.trim().replace(/^@/,'').toLowerCase();
 const hasSearchQuery=normalizedSearchQuery.length>=2;
 const filteredSearchPosts=useMemo(()=>posts.filter(post=>[post.body,post.author_name,post.author_handle].filter(Boolean).join(' ').toLowerCase().includes(normalizedSearchQuery)).slice(0,20),[posts,normalizedSearchQuery]);
 const filteredCommunities=useMemo(()=>communityRows.filter(row=>[row.name,row.description,row.category_key].filter(Boolean).join(' ').toLowerCase().includes(normalizedSearchQuery)).slice(0,20),[communityRows,normalizedSearchQuery]);
 const visiblePosts=useMemo(()=>posts.filter(post=>!selectedProfile||post.author_id===selectedProfile),[posts,selectedProfile]);
 const placements=useMemo(()=>placeFeedAds(visiblePosts,discoverAds),[visiblePosts,discoverAds]);
 const openConnections=(kind:'followers'|'following')=>{
  if(!selectedProfile)return;
  setConnectionKind(kind);setConnectionSearch('');setConnectionActionError('');
  setConnections([]);setConnectionsState('loading');setConnectionsError('');
  const current:Record<string,unknown>=window.history.state&&typeof window.history.state==='object'?{...(window.history.state as Record<string,unknown>)}:{screen:'social'};
  const next={...current,screen:'social',socialConnections:{profileId:selectedProfile,kind}};
  const url=`${window.location.pathname}${window.location.search}#social`;
  if(connectionHistoryRef.current&&current.socialConnections){window.history.replaceState(next,'',url);}
  else{window.history.pushState(next,'',url);connectionHistoryRef.current=true;}
  connectionBackPendingRef.current=false;
  pendingConnectionProfileRef.current='';
 };
 const closeConnections=()=>{
  if(connectionHistoryRef.current){
   if(connectionBackPendingRef.current)return;
   connectionBackPendingRef.current=true;
   window.history.back();
   return;
  }
  setConnectionKind('');setConnectionSearch('');setConnectionActionError('');
 };
 const openSearch=()=>{
  setSearchOpen(true);setSearchQuery('');setSearchKind('people');
  setSelectedProfile('');setConnectionKind('');setConnectionSearch('');setConnectionActionError('');
  const current:Record<string,unknown>=window.history.state&&typeof window.history.state==='object'?{...(window.history.state as Record<string,unknown>)}:{screen:'social'};
  const next:Record<string,unknown>={...current,screen:'social',socialSearch:true};
  delete next.socialConnections;
  const url=`${window.location.pathname}${window.location.search}#social`;
  if(searchHistoryRef.current&&current.socialSearch){window.history.replaceState(next,'',url);}
  else{window.history.pushState(next,'',url);searchHistoryRef.current=true;}
  searchBackPendingRef.current=false;pendingSearchProfileRef.current='';
 };
 const closeSearch=()=>{
  if(searchBackPendingRef.current)return;
  if(searchHistoryRef.current){
   searchBackPendingRef.current=true;
   window.history.back();
   return;
  }
  setSearchOpen(false);setSearchQuery('');
 };
 const openProfile=(userId:string,fromSearch=false)=>{
  if(fromSearch){
   pendingSearchProfileRef.current=userId;
   if(searchHistoryRef.current){
    if(!searchBackPendingRef.current){searchBackPendingRef.current=true;window.history.back();}
   }else{setSearchOpen(false);setSearchQuery('');setSelectedProfile(userId);}
   onOpenProfile?.(userId);
   return;
  }
  if(connectionHistoryRef.current){
   pendingConnectionProfileRef.current=userId;
   if(!connectionBackPendingRef.current){
    connectionBackPendingRef.current=true;
    window.history.back();
   }
   return;
  }
  setSelectedProfile(userId);setConnectionKind('');setConnectionSearch('');setConnectionActionError('');
 };
 const submitPost=async(e:FormEvent)=>{
  e.preventDefault();if((!postDraft.trim()&&!postPhoto)||busy)return;
  setBusy(true);setError('');setMessage('');
  try{
   let mediaId:string|undefined;
   if(postPhoto){
    if(!supabase)throw new Error("Photo uploads are unavailable right now. Try again later.");
    const reserved=await messagingAction<{id:string;path:string;token:string}>({action:'reserve_media',purpose:'social',mimeType:postPhoto.type,size:postPhoto.size});
    const uploaded=await supabase.storage.from('app-photos').uploadToSignedUrl(reserved.path,reserved.token,postPhoto,{contentType:postPhoto.type,upsert:false});
    if(uploaded.error)throw new Error("Couldn't upload the photo. Try again.");
    await messagingAction({action:'complete_media',id:reserved.id});mediaId=reserved.id;
   }
   await productAction({action:'create_social_post',body:postDraft.trim(),...(mediaId?{mediaId}:{})});setPostDraft('');setPostPhoto(null);if(photoInput.current)photoInput.current.value='';setMessage('Your update has been published.');await load();
  }
  catch(err){setError(err instanceof Error?err.message:"Couldn't publish your post. Try again.");}
  finally{setBusy(false);}
 };
 // Like and save toggle immediately; a server failure reverts the change inline.
 const toggleLike=async(post:SocialPost)=>{
  const previousLiked=post.liked_by_me,previousCount=post.like_count;
  setPosts(rows=>rows.map(row=>row.id===post.id?{...row,liked_by_me:!previousLiked,like_count:Math.max(0,previousCount+(previousLiked?-1:1))}:row));
  setPostError(current=>current?.postId===post.id?null:current);
  try{
   const result=await productAction<{data:{liked:boolean;like_count:number}}>({action:'set_social_post_like',postId:post.id,liked:!previousLiked});
   setPosts(rows=>rows.map(row=>row.id===post.id?{...row,liked_by_me:result.data.liked,like_count:result.data.like_count}:row));
  }catch{
   setPosts(rows=>rows.map(row=>row.id===post.id?{...row,liked_by_me:previousLiked,like_count:previousCount}:row));
   setPostError({postId:post.id,text:"Couldn't like. Try again."});
  }
 };
 const toggleSave=async(post:SocialPost)=>{
  const previous=Boolean(post.saved_by_me);
  setPosts(rows=>rows.map(row=>row.id===post.id?{...row,saved_by_me:!previous}:row));
  setPostError(current=>current?.postId===post.id?null:current);
  try{await setSocialPostSave(post.id,!previous);}
  catch{
   setPosts(rows=>rows.map(row=>row.id===post.id?{...row,saved_by_me:previous}:row));
   setPostError({postId:post.id,text:"Couldn't save. Try again."});
  }
 };
 const copyText=async(text:string)=>{
  try{await navigator.clipboard.writeText(text);return true;}
  catch{
   try{
    const area=document.createElement('textarea');area.value=text;area.setAttribute('readonly','');area.style.position='fixed';area.style.opacity='0';
    document.body.appendChild(area);area.select();const copied=document.execCommand('copy');document.body.removeChild(area);return copied;
   }catch{return false;}
  }
 };
 const postShareUrl=(post:SocialPost)=>`${window.location.origin}${window.location.pathname}?post=${encodeURIComponent(post.id)}#social`;
 const sharePost=async(post:SocialPost)=>{
  if(offline){setMessage("You're offline. Connect to the internet to share.");return;}
  const url=postShareUrl(post);
  try{await Share.share({title:'Project Goke',text:`${post.author_name||'Project Goke member'}: ${post.body.slice(0,140)}`,url});}
  catch{const copied=await copyText(url);setMessage(copied?'Link copied':"Sharing isn't available here. Try again.");}
 };
 const copyLink=async(post:SocialPost)=>{
  setMenuOpen('');
  const copied=await copyText(postShareUrl(post));
  setMessage(copied?'Link copied':'Couldn’t copy the link. Try again.');
 };
 const openComments=async(postId:string)=>{
  if(commentOpen===postId){setCommentOpen('');return;}
  setCommentOpen(postId);setReplyTarget(null);setCommentReport(null);
  if(comments[postId])return;
  setCommentsLoading(true);
  try{const rows=await fetchSocialComments(postId);setComments(current=>({...current,[postId]:rows}));}
  catch(err){setError(err instanceof Error?err.message:"Couldn't load comments. Try again.");}
  finally{setCommentsLoading(false);}
 };
 const submitComment=async(e:FormEvent)=>{
  e.preventDefault();const postId=commentOpen;const body=(commentDrafts[postId]??'').trim();
  if(!postId||!body||busy)return;
  setBusy(true);setError('');
  try{
   await createSocialComment(postId,body);
   setCommentDrafts(current=>({...current,[postId]:''}));
   const rows=await fetchSocialComments(postId);
   setComments(current=>({...current,[postId]:rows}));
   setPosts(current=>current.map(row=>row.id===postId?{...row,comment_count:row.comment_count+1}:row));
  }catch(err){setError(err instanceof Error?err.message:"Couldn't add your comment. Try again.");}
  finally{setBusy(false);}
 };
 const submitReply=async(e:FormEvent,comment:SocialComment)=>{
  e.preventDefault();const postId=commentOpen;const body=replyDraft.trim();
  if(!postId||!body||busy)return;
  setBusy(true);setError('');
  try{
   await createSocialComment(postId,body,comment.id);
   setReplyTarget(null);setReplyDraft('');
   const rows=await fetchSocialComments(postId);
   setComments(current=>({...current,[postId]:rows}));
   setPosts(current=>current.map(row=>row.id===postId?{...row,comment_count:row.comment_count+1}:row));
  }catch(err){setError(err instanceof Error?err.message:"Couldn't add your reply. Try again.");}
  finally{setBusy(false);}
 };
 const closeReportSheet=()=>{if(reportBusy)return;setReportPostId('');setReportError('');};
 const submitPostReport=async(e:FormEvent)=>{e.preventDefault();if(!reportPostId||reportBusy)return;setReportBusy(true);setReportError('');try{await submitReport({targetType:'social_post',targetId:reportPostId,reasonCode:postReportCodes[reportReason],details:reportDetails.trim()});setReportPostId('');setReportDetails('');setMessage('Thanks. Your report has been sent to the review team.');}catch(err){setReportError(err instanceof Error?err.message:"Couldn't send your report. Try again.");}finally{setReportBusy(false);}};
 const submitCommentReport=async(e:FormEvent)=>{e.preventDefault();if(!commentReport||busy)return;setBusy(true);setError('');try{await submitReport({targetType:'social_comment',targetId:commentReport.commentId,reasonCode:commentReportReason,details:commentReportDetails.trim()});setCommentReport(null);setCommentReportDetails('');setMessage('Thanks. Your report has been sent to the review team.');}catch(err){setError(err instanceof Error?err.message:"Couldn't send your report. Try again.");}finally{setBusy(false);}};
 const submitProfileReport=async(e:FormEvent)=>{
  e.preventDefault();if(!profile||profileReportBusy)return;
  setProfileReportBusy(true);setProfileReportError('');
  try{
   await productAction({action:'report_profile',userId:profile.id,reasonCode:postReportCodes[profileReportReason],details:profileReportDetails.trim()});
   setProfileReportOpen(false);setProfileReportDetails('');setMessage('Thanks. Your report has been sent to the review team.');
  }catch(err){setProfileReportError(err instanceof Error?err.message:"Couldn't send your report. Try again.");}
  finally{setProfileReportBusy(false);}
 };
 const muteAuthor=async(post:SocialPost)=>{
  setMenuOpen('');if(busy)return;
  setBusy(true);setError('');
  try{
   await setSocialAuthorMute(post.author_id,true);
   setPosts(rows=>rows.filter(row=>row.author_id!==post.author_id));
   setMessage('You won’t see posts from this member.');
  }catch(err){setError(err instanceof Error?err.message:"Couldn't mute this member. Try again.");}
  finally{setBusy(false);}
 };
 const hidePost=async(post:SocialPost)=>{
  setMenuOpen('');if(busy)return;
  setBusy(true);setError('');
  try{
   await setSocialPostHide(post.id,true);
   setPosts(rows=>rows.filter(row=>row.id!==post.id));
   setMessage('This post is hidden from your feed.');
  }catch(err){setError(err instanceof Error?err.message:"Couldn't hide this post. Try again.");}
  finally{setBusy(false);}
 };
 const submitEdit=async(e:FormEvent,post:SocialPost)=>{
  e.preventDefault();const body=editDraft.trim();
  if(!body||busy)return;
  setBusy(true);setError('');
  try{
   const result=await updateSocialPost(post.id,body);
   setPosts(rows=>rows.map(row=>row.id===post.id?{...row,body:result.body??body,edited_at:result.edited_at??new Date().toISOString()}:row));
   setEditingPost('');setMessage('Post updated.');
  }catch(err){setError(err instanceof Error?err.message:"Couldn't update your post. Try again.");}
  finally{setBusy(false);}
 };
 const confirmDelete=async(post:SocialPost)=>{
  if(busy)return;
  setBusy(true);setError('');
  try{
   await deleteSocialPost(post.id);
   setPosts(rows=>rows.filter(row=>row.id!==post.id));
   setDeletingPost('');setMessage('Post deleted.');
  }catch(err){setError(err instanceof Error?err.message:"Couldn't delete your post. Try again.");}
  finally{setBusy(false);}
 };
 const blockProfile=async()=>{if(!profile||busy||!window.confirm('Block this account? Their posts and profile will be hidden from you.'))return;setBusy(true);setError('');try{await productAction({action:'block_user',userId:profile.id});setSelectedProfile('');setMessage('This account has been blocked.');await load();}catch(err){setError(err instanceof Error?err.message:"Couldn't block this account. Try again.");}finally{setBusy(false);}};
 const toggleFollow=async()=>{
  if(!profile||!user||busy)return;setBusy(true);setError('');
  try{const result=await productAction<{data:{following:boolean;followers_count:number}}>({action:'set_user_follow',userId:profile.id,following:!profile.is_following});setProfile(current=>current?{...current,is_following:result.data.following,followers_count:result.data.followers_count}:current);}
  catch(err){setError(err instanceof Error?err.message:"Couldn't update the follow. Try again.");}
  finally{setBusy(false);}
 };
 const toggleConnectionFollow=async(person:SocialConnection)=>{
  if(!user||connectionBusyId||offline)return;
  const previous=Boolean(person.is_following);
  setConnectionBusyId(person.id);setConnectionActionError('');
  setConnections(rows=>rows.map(row=>row.id===person.id?{...row,is_following:!previous}:row));
  try{
   const result=await productAction<{data:{following:boolean}}>({action:'set_user_follow',userId:person.id,following:!previous});
   const following=Boolean(result.data.following);
   setConnections(rows=>rows.map(row=>row.id===person.id?{...row,is_following:following}:row));
   if(selectedProfile===user.id&&following!==previous)setProfile(current=>current?{...current,following_count:Math.max(0,current.following_count+(following?1:-1))}:current);
  }catch(err){
   setConnections(rows=>rows.map(row=>row.id===person.id?{...row,is_following:previous}:row));
   setConnectionActionError(err instanceof Error?err.message:"Couldn't update the follow. Try again.");
  }finally{setConnectionBusyId('');}
 };
 const renderPost=(post:SocialPost)=>{
  // The seeded official post is never owned by a signed-in member, so it must
  // never expose own-edit/delete controls; it keeps like/reply/share/save/report.
  const isOfficial=isOfficialWelcomePost(post);
  const isOwn=!isOfficial&&post.author_id===user?.id;
  return <article className={isOfficial?'social-post-card official-welcome-card':'social-post-card'} id={`social-post-${post.id}`} key={post.id} tabIndex={-1}>
   <div className="social-post-header">
    {isOfficial
     ?<div className="social-author"><span className="official-welcome-avatar" aria-hidden="true"><BadgeCheck size={18}/></span><span><strong>{post.author_name||'Project Goke Official'}</strong><small>{relativeTime(post.created_at)}</small></span><span className="official-welcome-badge">Official</span></div>
     :<button className="social-author" onClick={()=>openProfile(post.author_id)}><span className="social-avatar">{(post.author_name||'P').slice(0,1).toUpperCase()}</span><span><strong>{post.author_name||'Project Goke member'}</strong><small>{relativeTime(post.created_at)}{post.edited_at?' · Edited':''}</small></span></button>}
    <div className="social-post-menu-wrap">
     <button type="button" className="icon-button social-post-menu-button" aria-label="Post options" aria-expanded={menuOpen===post.id} onClick={()=>setMenuOpen(menuOpen===post.id?'':post.id)}><MoreHorizontal size={18}/></button>
     {menuOpen===post.id&&<div className="social-post-menu">
      <button type="button" onClick={()=>void copyLink(post)}>Copy link</button>
      {!isOwn&&<button type="button" onClick={()=>{setMenuOpen('');setReportPostId(post.id);setReportReason('other');setReportDetails('');setReportError('');}}>Report</button>}
      {!isOwn&&<button type="button" disabled={busy} onClick={()=>void muteAuthor(post)}>Mute author</button>}
      {!isOwn&&<button type="button" disabled={busy} onClick={()=>void hidePost(post)}>Hide post</button>}
      {isOwn&&<button type="button" onClick={()=>{setMenuOpen('');setEditingPost(post.id);setEditDraft(post.body);setDeletingPost('');}}>Edit</button>}
      {isOwn&&<button type="button" onClick={()=>{setMenuOpen('');setDeletingPost(post.id);setEditingPost('');}}>Delete</button>}
     </div>}
    </div>
   </div>
   <p className="social-post-body">{post.body.slice(0,1200)}{post.body.length>1200&&!expandedPosts[post.id]&&<button type="button" className="see-more-button" onClick={()=>{setExpandedPosts(p=>({...p,[post.id]:true}));}}>… See more</button>}{post.body.length>1200&&expandedPosts[post.id]&&post.body}</p>
   {post.media_id&&!isOfficial&&<PrivatePhoto id={post.media_id} social/>}
   {isOfficial&&<OfficialWelcomeArt/>}
   {postError?.postId===post.id&&<p className="social-post-inline-error" role="alert">{postError.text}</p>}
   <div className="social-post-actions">
    <button disabled={!adultVerified||isOwn||offline} aria-pressed={post.liked_by_me} className={post.liked_by_me?'liked':''} onClick={()=>void toggleLike(post)}><Heart size={17}/>{post.liked_by_me?'Liked':'Like'}{post.like_count>0?` · ${formatCount(post.like_count)}`:''}</button>
    <button disabled={!adultVerified||offline} aria-haspopup="dialog" onClick={()=>void openComments(post.id)}><MessageCircle size={17}/> Reply{post.comment_count>0?` · ${formatCount(post.comment_count)}`:''}</button>
    <button disabled={offline} onClick={()=>void sharePost(post)}><Share2 size={16}/> Share</button>
    <button disabled={!adultVerified||offline} aria-pressed={Boolean(post.saved_by_me)} className={post.saved_by_me?'saved':''} onClick={()=>void toggleSave(post)}><Bookmark size={16} fill={post.saved_by_me?'currentColor':'none'}/>{post.saved_by_me?'Saved':'Save'}</button>
   </div>
   {editingPost===post.id&&<form className="social-post-edit" onSubmit={e=>void submitEdit(e,post)}>
    <label>Edit your post<textarea value={editDraft} onChange={e=>setEditDraft(e.target.value)} maxLength={2400}/></label>
    <div><button className="primary-button" disabled={busy||!editDraft.trim()||editDraft.trim()===post.body}>Save changes</button><button type="button" className="text-button" onClick={()=>setEditingPost('')}>Cancel</button></div>
   </form>}
   {deletingPost===post.id&&<div className="social-post-delete" role="alertdialog" aria-label="Delete this post?">
    <p>Delete this post? This can’t be undone.</p>
    <div><button type="button" className="social-delete-button" disabled={busy} onClick={()=>void confirmDelete(post)}>Delete</button><button type="button" className="text-button" onClick={()=>setDeletingPost('')}>Cancel</button></div>
   </div>}
  </article>;
 };
 // Guest Social: a read-only preview of the official welcome post. Share and
 // Copy link work without a session; Like, Reply, Save and Report route to
 // sign-in, and no authenticated RPC, comment fetch or profile effect runs.
 if(!user)return <section className="panel social-shell">
  {offline&&<div className="product-status-message error social-feedback" role="status">You're offline. Check your connection.<button type="button" className="text-button" disabled={officialState==='loading'} onClick={()=>void loadOfficialPreview()}>Retry</button></div>}
  {message&&<div className="product-status-message" role="status">{message}</div>}
  {officialState==='loading'?<div className="official-welcome-skeleton" role="status" aria-label="Loading the official welcome post"><span/><span/><span/></div>
   :officialState==='error'?<div className="product-status-message error social-feedback" role="alert">Couldn't load posts. Try again.<button type="button" className="text-button" onClick={()=>void loadOfficialPreview()}>Retry</button></div>
   :!officialPreview?<div className="social-state" role="status"><Users size={22}/><h3>No posts to show.</h3><p>The official welcome post will appear here once it is published.</p></div>
   :<article className="social-post-card official-welcome-card" id={`social-post-${officialPreview.id}`} tabIndex={-1}>
    <div className="social-post-header">
     <div className="social-author"><span className="official-welcome-avatar" aria-hidden="true"><BadgeCheck size={18}/></span><span><strong>{officialPreview.author_name||'Project Goke Official'}</strong><small>{relativeTime(officialPreview.created_at)}</small></span><span className="official-welcome-badge">Official</span></div>
    </div>
    <p className="social-post-body">{officialPreview.body}</p>
    <OfficialWelcomeArt/>
    <div className="social-post-actions">
     <button onClick={onAccount}><Heart size={17}/> Like</button>
     <button aria-haspopup="dialog" onClick={onAccount}><MessageCircle size={17}/> Reply</button>
     <button disabled={offline} onClick={()=>void sharePost(officialPreview)}><Share2 size={16}/> Share</button>
     <button onClick={onAccount}><Bookmark size={16}/> Save</button>
     <button onClick={onAccount}>Report</button>
    </div>
    <p className="social-notice">Sign in to like, reply, save or report.</p>
   </article>}
  <button className="primary-button" onClick={onAccount}>Sign in</button>
 </section>;
 const sheetPost=commentOpen?posts.find(post=>post.id===commentOpen)??null:null;
 const sheetComments=sheetPost?comments[sheetPost.id]??[]:[];
 const connectionTitle=connectionKind==='followers'?'Followers':'Following';
 const connectionCount=connectionKind==='followers'?(profile?.followers_count??connections.length):(profile?.following_count??connections.length);
 const connectionQuery=connectionSearch.trim().replace(/^@/,'').toLowerCase();
 const filteredConnections=connections.filter(person=>{
  if(!connectionQuery)return true;
  return [person.display_name,person.username,connectionLocation(person)].filter(Boolean).join(' ').toLowerCase().includes(connectionQuery);
 });
 const connectionsView=connectionKind&&selectedProfile&&profile?<section className="social-connections-page" aria-label={connectionTitle}>
  <header className="social-connections-header">
   <button type="button" className="text-button social-connections-back" onClick={closeConnections}><ArrowLeft size={16} aria-hidden="true"/> Back to profile</button>
   <div className="social-connections-heading">
    <h2>{connectionTitle}</h2>
    <span>{connectionCount} {connectionKind==='followers'?(connectionCount===1?'follower':'followers'):'following'}</span>
   </div>
   <div className="social-connections-search">
    <Search size={16} aria-hidden="true"/>
    <input type="search" aria-label={`Search ${connectionKind}`} placeholder="Search by name or @username" value={connectionSearch} maxLength={80} autoComplete="off" onChange={e=>setConnectionSearch(e.target.value)}/>
    {connectionSearch&&<button type="button" className="icon-button social-connections-search-clear" aria-label="Clear search" onClick={()=>setConnectionSearch('')}><X size={14} aria-hidden="true"/></button>}
   </div>
  </header>
  {offline&&connectionsState!=='error'&&<div className="product-status-message error social-feedback" role="status">You're offline. Check your connection.<button type="button" className="text-button" onClick={()=>setConnectionsRetry(value=>value+1)}>Retry</button></div>}
  {connectionActionError&&<p className="social-post-inline-error" role="alert">{connectionActionError}</p>}
  {(connectionsState==='loading'||connectionsState==='idle')&&<div className="social-connections-skeletons" role="status" aria-label={`Loading ${connectionKind}`}>{[0,1,2].map(index=><div className="social-connection-skeleton" key={index} aria-hidden="true"><span className="social-connection-skeleton-avatar"/><span className="social-connection-skeleton-lines"><span/><span/></span></div>)}</div>}
  {connectionsState==='error'&&<div className="social-connections-state" role="alert"><p>{connectionsError}</p><button type="button" className="text-button" onClick={()=>setConnectionsRetry(value=>value+1)}>Try again</button></div>}
  {connectionsState==='ready'&&(filteredConnections.length?<ul className="social-connection-list">{filteredConnections.map(person=>{
   const location=connectionLocation(person);
   return <li className="social-connection-row" key={person.id}>
    <button type="button" className="social-connection-main" onClick={()=>openProfile(person.id)}>
     <span className="social-connection-avatar">{person.photo_url?<img src={person.photo_url} alt=""/>:(person.display_name||'P').slice(0,1).toUpperCase()}</span>
     <span className="social-connection-copy">
      <span className="social-connection-name-row"><strong>{person.display_name||'Project Goke member'}</strong>{person.early_supporter===true&&<EarlySupporterBadge compact/>}{person.id===user.id&&<span className="social-connection-self">You</span>}</span>
      {person.username&&<span className="social-connection-username">@{person.username}</span>}
      {location&&<span className="social-connection-location">{location}</span>}
     </span>
    </button>
    {person.id!==user.id&&<button type="button" className={person.is_following?'social-connection-follow is-following':'social-connection-follow'} disabled={connectionBusyId===person.id||offline} onClick={()=>void toggleConnectionFollow(person)}>{person.is_following?<><UserCheck size={15} aria-hidden="true"/> Following</>:<><UserPlus size={15} aria-hidden="true"/> Follow</>}</button>}
   </li>;
  })}</ul>
   :<div className="social-connections-state" role="status"><p>{connectionQuery?'No people match your search.':connectionKind==='followers'?'No followers to show yet.':'Not following anyone yet.'}</p>{connectionQuery&&<button type="button" className="text-button" onClick={()=>setConnectionSearch('')}>Show all</button>}</div>)}
 </section>:null;
 const searchEmptyCopy=searchQuery.trim().replace(/^@/,'');
 const searchEmpty=<div className="social-search-state" role="status"><p>No results for “{searchEmptyCopy}”</p><p>Try a different name, keyword or community.</p></div>;
 const searchPrompt=<div className="social-search-state" role="status"><Search size={18} aria-hidden="true"/><p>Search people, posts and communities.</p></div>;
 const searchPostResults=!hasSearchQuery?searchPrompt:loading?<div className="social-search-skeletons" role="status" aria-label="Searching posts">{[0,1,2].map(index=><div className="social-search-skeleton" key={index} aria-hidden="true"><span className="social-search-skeleton-avatar"/><span className="social-search-skeleton-lines"><span/><span/></span></div>)}</div>:error?<div className="social-search-state" role="alert"><p>{error}</p><button type="button" className="text-button" onClick={()=>void load()}>Try again</button></div>:!filteredSearchPosts.length?searchEmpty:<ul className="social-search-results">{filteredSearchPosts.map(post=><li className="social-search-row" key={post.id}>
  <span className="social-search-avatar" aria-hidden="true">{(post.author_name||'P').slice(0,1).toUpperCase()}</span>
  <span className="social-search-body">
   <span className="social-search-name-row"><strong>{post.author_name||'Project Goke member'}</strong>{post.author_handle&&<span className="social-search-handle">@{post.author_handle.replace(/^@/,'')}</span>}<small>{relativeTime(post.created_at)}</small></span>
   <span className="social-search-copy">{post.body.length>220?`${post.body.slice(0,220)}…`:post.body}</span>
   <span className="social-search-actions"><button type="button" className="user-search-action" onClick={()=>void openComments(post.id)}>View post</button></span>
  </span>
 </li>)}</ul>;
 const searchCommunityResults=!hasSearchQuery?searchPrompt:(communityState==='loading'||communityState==='idle')?<div className="social-search-skeletons" role="status" aria-label="Searching communities">{[0,1,2].map(index=><div className="social-search-skeleton" key={index} aria-hidden="true"><span className="social-search-skeleton-avatar"/><span className="social-search-skeleton-lines"><span/><span/></span></div>)}</div>:communityState==='error'?<div className="social-search-state" role="alert"><p>{communityError}</p><button type="button" className="text-button" onClick={()=>setCommunityRetry(value=>value+1)}>Try again</button></div>:!filteredCommunities.length?searchEmpty:<ul className="social-search-results">{filteredCommunities.map(row=><li className="social-search-row" key={row.id}>
  <span className="social-search-avatar" aria-hidden="true"><Users size={18}/></span>
  <span className="social-search-body">
   <span className="social-search-name-row"><strong>{row.name}</strong><span className="social-search-tag">{row.category_key}</span></span>
   {row.description&&<span className="social-search-copy">{row.description}</span>}
   <span className="social-search-actions"><button type="button" className="user-search-action" onClick={()=>{setSearchOpen(false);onOpenCommunity?.(row.id);}}>View community</button></span>
  </span>
 </li>)}</ul>;
 const searchKinds:SocialSearchKind[]=['people','posts','communities'];
 const searchKindLabels:Record<SocialSearchKind,string>={people:'People',posts:'Posts',communities:'Communities'};
 const searchView=searchOpen&&!selectedProfile?<section className="social-search-page" aria-label="Search Social">
  <header className="social-search-header">
   <button type="button" className="icon-button social-search-back" aria-label="Back to feed" onClick={closeSearch}><ArrowLeft size={18} aria-hidden="true"/></button>
   <div className="social-search-field" role="search">
    <Search size={17} aria-hidden="true"/>
    <input ref={searchInputRef} type="search" className="social-search-input" placeholder="Search people, posts and communities" aria-label="Search Social" value={searchQuery} maxLength={80} autoComplete="off" autoFocus onChange={e=>setSearchQuery(e.target.value)}/>
    {searchQuery&&<button type="button" className="icon-button social-search-clear" aria-label="Clear search" onClick={()=>setSearchQuery('')}><X size={15} aria-hidden="true"/></button>}
   </div>
  </header>
  <div className="workspace-tabs social-search-tabs" role="tablist" aria-label="Search filters">
   {searchKinds.map(kind=><button key={kind} type="button" role="tab" id={`social-search-tab-${kind}`} aria-selected={searchKind===kind} aria-controls="social-search-panel" onClick={()=>setSearchKind(kind)}>{searchKindLabels[kind]}</button>)}
  </div>
  {searchKind!=='people'&&offline&&!(searchKind==='posts'?Boolean(error):communityState==='error')&&<div className="product-status-message error social-feedback" role="status">You're offline. Check your connection.<button type="button" className="text-button" disabled={searchKind==='posts'&&loading} onClick={()=>{if(searchKind==='posts')void load();else setCommunityRetry(value=>value+1);}}>Retry</button></div>}
  <div id="social-search-panel" role="tabpanel" aria-labelledby={`social-search-tab-${searchKind}`} className="social-search-panel">
   {searchKind==='people'&&<UserSearch user={user} query={searchQuery} onQueryChange={setSearchQuery} hideSearchBar hideOfflineStatus idleMessage="Search people by name or @username." emptyMessage={query=>`No results for “${query}”`} onOpenProfile={userId=>openProfile(userId,true)}/>}
   {searchKind==='posts'&&searchPostResults}
   {searchKind==='communities'&&searchCommunityResults}
  </div>
 </section>:null;
 return <section className="social-shell">
  {!selectedProfile&&!searchOpen&&<div className="social-toolbar">
   <div className="social-feed-tabs"><button type="button" className={!followingFeed?'active':''} onClick={()=>setFollowingFeed(false)}>Discover</button><button type="button" className={followingFeed?'active':''} onClick={()=>setFollowingFeed(true)}>Following</button></div>
   <div className="social-toolbar-actions">
    <button type="button" className="icon-button" aria-label="Search Social" title="Search Social" onClick={openSearch}><Search size={17}/></button>
    <button type="button" className="icon-button" aria-label="Refresh social feed" title="Refresh social feed" disabled={loading||busy} onClick={()=>void load()}><RefreshCw size={17}/></button>
    <button type="button" className="outline-button" onClick={()=>openProfile(user.id)}>My profile</button>
   </div>
  </div>}
  {offline&&!connectionKind&&!searchOpen&&<div className="product-status-message error social-feedback" role="status">You're offline. Check your connection.<button type="button" className="text-button" disabled={loading||busy} onClick={()=>void load()}>Retry</button></div>}
  {error&&!searchOpen&&<div className="product-status-message error social-feedback" role="alert">{error}{!loading&&<button type="button" className="text-button" onClick={()=>void load()}>Retry</button>}</div>}
  {message&&!searchOpen&&<div className="product-status-message" role="status">{message}</div>}
  {!adultVerified&&!connectionKind&&!searchOpen&&<div className="social-notice">Verify your account to post, like, reply or follow.</div>}
  {connectionsView??searchView??<>
  {selectedProfile&&profile&&<section className="social-profile-card">
   <button className="text-button" onClick={()=>{setSelectedProfile('');setConnectionKind('');setConnectionSearch('');setConnectionActionError('');}}><ArrowLeft size={16}/> Back to feed</button>
   <div className="social-profile-main">
    <div className="social-avatar">{profile.photo_url?<img src={profile.photo_url} alt=""/>:(profile.display_name||'P').slice(0,1).toUpperCase()}</div>
    <div className="social-profile-copy">
     <div className="social-profile-name-row"><h3>{profile.display_name||'Project Goke member'}</h3>{profile.early_supporter===true&&<EarlySupporterBadge compact/>}</div>
     {profile.username&&<p className="social-profile-username">@{profile.username}</p>}
     <p className="social-profile-member-since">{memberSince(profile.created_at)}</p>
     {profile.location_label&&<p className="social-profile-location">{profile.location_label}</p>}
    </div>
    {selectedProfile!==user.id&&<div className="social-profile-actions">
     <button className="primary-button" disabled={busy||!adultVerified} onClick={()=>void toggleFollow()}>{profile.is_following?<><UserCheck size={16}/> Following</>:<><UserPlus size={16}/> Follow</>}</button>
     <div className="social-profile-menu-wrap">
      <button type="button" className="icon-button social-profile-menu-button" aria-label="Profile options" aria-expanded={menuOpen==='profile'} onClick={()=>setMenuOpen(menuOpen==='profile'?'':'profile')}><MoreHorizontal size={18}/></button>
      {menuOpen==='profile'&&<div className="social-profile-menu" role="menu" aria-label="Profile options">
       <button type="button" role="menuitem" disabled={busy} onClick={()=>{setMenuOpen('');void blockProfile();}}><Ban size={16}/> Block</button>
       <button type="button" role="menuitem" onClick={()=>{setMenuOpen('');setProfileReportOpen(true);setProfileReportReason('other');setProfileReportDetails('');setProfileReportError('');}}><Flag size={16}/> Report</button>
      </div>}
     </div>
    </div>}
   </div>
   {selectedProfile!==user.id&&profileReportOpen&&<form className="social-profile-report" onSubmit={e=>void submitProfileReport(e)}>
    <h4>Report profile</h4>
    <label>Why are you reporting this profile?<select value={profileReportReason} onChange={e=>setProfileReportReason(e.target.value as PostReportChoice)} disabled={profileReportBusy}>{postReportChoices.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <textarea aria-label="Report details (optional)" value={profileReportDetails} onChange={e=>setProfileReportDetails(e.target.value)} maxLength={2000} placeholder="Add details if helpful (optional)." disabled={profileReportBusy}/>
    {profileReportError&&<p className="social-post-inline-error" role="alert">{profileReportError}</p>}
    <div><button className="primary-button" type="submit" disabled={profileReportBusy}>{profileReportBusy?'Sending…':'Send report'}</button><button type="button" className="text-button" onClick={()=>setProfileReportOpen(false)} disabled={profileReportBusy}>Cancel</button></div>
   </form>}
   {(profile.bio||profile.school_attended||profile.relationship_status)&&<dl className="social-profile-details">{profile.bio&&<div><dt>About</dt><dd><ExpandableBio text={profile.bio} moreLabel="See more" /></dd></div>}{profile.school_attended&&<div><dt>School attended</dt><dd>{profile.school_attended}</dd></div>}{profile.relationship_status&&<div><dt>Relationship status</dt><dd>{relationshipLabel(profile.relationship_status)}</dd></div>}</dl>}
   {profile.businesses?.length>0&&<section className="social-business-profile" aria-label="Approved business listings"><div className="social-business-heading"><Store size={17}/><div><h4>Business profile</h4><p>Approved services offered by this member</p></div></div><div className="social-business-listings">{profile.businesses.map(listing=><article className="social-business-listing" key={listing.id}><div className="social-business-listing-top"><h5>{listing.business_name}</h5><span>{listing.category_key}</span></div><p className="social-business-area">{listing.broad_area}</p><p>{listing.description}</p>{listing.price_note&&<small>Pricing: {listing.price_note}</small>}</article>)}</div></section>}
   <div className="social-profile-stats"><button type="button" onClick={()=>openConnections('followers')}><strong>{profile.followers_count}</strong><span>Followers</span></button><button type="button" onClick={()=>openConnections('following')}><strong>{profile.following_count}</strong><span>Following</span></button><div><strong>{profile.posts_count}</strong><span>Posts</span></div></div>
  </section>}
  {!selectedProfile&&<details className="social-compose"><summary>Share an update</summary><form className="social-compose-form" onSubmit={submitPost}><textarea id="social-post-body" aria-label="Share an update" value={postDraft} onChange={e=>setPostDraft(e.target.value)} maxLength={2400} placeholder="Share something useful with the Project Goke community…" disabled={!adultVerified||busy}/><div className="social-compose-footer"><div className="social-compose-tools"><button type="button" className="outline-button" disabled={!adultVerified||busy} onClick={()=>photoInput.current?.click()}>Add photo</button><input ref={photoInput} id="social-post-photo" type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!adultVerified||busy} onChange={e=>{const file=e.target.files?.[0];if(!file){setPostPhoto(null);return;}if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>2097152){setError('Choose a JPEG, PNG or WebP photo up to 2 MB.');e.target.value='';setPostPhoto(null);return;}setError('');setPostPhoto(file);}}/>{postPhoto&&<span className="social-photo-ready">{postPhoto.name} <button type="button" className="text-button" onClick={()=>{setPostPhoto(null);if(photoInput.current)photoInput.current.value='';}}>Remove</button></span>}</div>{postDraft.length>=2200&&<span className="social-character-note">{postDraft.length}/2400 characters</span>}<button className="primary-button" type="submit" disabled={!adultVerified||busy||(!postDraft.trim()&&!postPhoto)}><Send size={16}/>{busy?'Publishing…':'Publish post'}</button></div></form></details>}
  {loading?<div className="social-feed" role="status" aria-label="Loading posts">{[0,1,2].map(index=><div className="social-post-card social-skeleton" key={index} aria-hidden="true"><div className="social-skeleton-avatar"/><div className="social-skeleton-lines"><span/><span/></div><div className="social-skeleton-actions"><span/><span/><span/></div></div>)}</div>:!visiblePosts.length?<div className="social-state" role="status"><Users size={22}/><h3>{selectedProfile?'No posts yet':followingFeed?'No posts from people you follow yet':'No posts to show.'}</h3>{!selectedProfile&&(followingFeed?<button type="button" className="text-button" onClick={()=>setFollowingFeed(false)}>Explore Discover</button>:<button type="button" className="text-button" disabled={loading||busy} onClick={()=>void load()}>Refresh</button>)}</div>:<div className="social-feed">{placements.map(entry=>entry.type==='item'?renderPost(entry.item):<SponsoredFeedCard key={entry.key} ad={entry.ad}/>)}</div>}
  {!loading&&visiblePosts.length>0&&<p className="social-feed-end">You’re all caught up.</p>}
  </>}
  {sheetPost&&createPortal(<div className="social-sheet-backdrop" onClick={()=>setCommentOpen('')}>
   <section className="social-sheet" role="dialog" aria-modal="true" aria-label="Replies" onClick={event=>event.stopPropagation()}>
    <header className="social-sheet-header">
     <div className="social-sheet-post"><strong>{sheetPost.author_name||'Project Goke member'}</strong><span>{sheetPost.body.slice(0,120)}{sheetPost.body.length>120?'…':''}</span></div>
     <button type="button" className="icon-button" aria-label="Close replies" onClick={()=>setCommentOpen('')}><X size={17}/></button>
    </header>
    <div className="social-sheet-comments">
     {commentsLoading?<div className="social-sheet-skeleton" role="status" aria-label="Loading replies"><span/><span/><span/></div>
      :sheetComments.some(comment=>!comment.parent_id)?sheetComments.filter(comment=>!comment.parent_id).map(comment=>{
       const replies=sheetComments.filter(reply=>reply.parent_id===comment.id);
       return <div className="social-comment" key={comment.id}>
        <div className="social-comment-head"><strong>{comment.profiles?.display_name||'Project Goke member'}</strong><small>{relativeTime(comment.created_at)}</small></div>
        <p>{comment.body}</p>
        <div className="social-comment-actions">
         <button type="button" className="text-button" disabled={!adultVerified||offline||busy} onClick={()=>{setReplyTarget(replyTarget===comment.id?null:comment.id);setReplyDraft('');}}>{replyTarget===comment.id?'Close reply':'Reply'}</button>
         {comment.author_id!==user.id&&<button type="button" className="text-button" onClick={()=>{setCommentReport({postId:sheetPost.id,commentId:comment.id});setCommentReportReason('other');setCommentReportDetails('');}}>Report</button>}
        </div>
        {replyTarget===comment.id&&<form className="social-comment-reply" onSubmit={e=>void submitReply(e,comment)}>
         <input aria-label="Write a reply" value={replyDraft} onChange={e=>setReplyDraft(e.target.value)} maxLength={1000} placeholder="Write a reply…" disabled={busy||offline}/>
         <div><button className="primary-button" disabled={busy||offline||!replyDraft.trim()}>Reply</button><button type="button" className="text-button" onClick={()=>setReplyTarget(null)}>Cancel</button></div>
        </form>}
        {replies.map(reply=><div className="social-comment social-comment-reply-item" key={reply.id}>
         <div className="social-comment-head"><strong>{reply.profiles?.display_name||'Project Goke member'}</strong><small>{relativeTime(reply.created_at)}</small></div>
         <p>{reply.body}</p>
        </div>)}
       </div>;
      }):<p className="social-sheet-empty">No replies yet.</p>}
    </div>
    {commentReport&&commentReport.postId===sheetPost.id&&<form className="social-report-form" onSubmit={submitCommentReport}><label>Why are you reporting this reply?<select value={commentReportReason} onChange={e=>setCommentReportReason(e.target.value as ReportReasonCode)}>{reasonOptions}</select></label><textarea value={commentReportDetails} onChange={e=>setCommentReportDetails(e.target.value)} maxLength={2000} placeholder="Add details if helpful (optional)."/><div><button className="primary-button" disabled={busy}>Send report</button><button type="button" className="text-button" onClick={()=>setCommentReport(null)}>Cancel</button></div></form>}
    <form className="social-sheet-form" onSubmit={e=>void submitComment(e)}>
     <input aria-label="Write a reply" value={commentDrafts[sheetPost.id]??''} onChange={e=>setCommentDrafts(current=>({...current,[sheetPost.id]:e.target.value}))} maxLength={1000} placeholder="Write a respectful reply…" disabled={!adultVerified||busy||offline}/>
     <button className="primary-button" disabled={!adultVerified||busy||offline||!(commentDrafts[sheetPost.id]??'').trim()}>Reply</button>
    </form>
   </section>
  </div>,document.body)}
  {reportPostId&&createPortal(<div className="social-sheet-backdrop" onClick={closeReportSheet}>
   <section className="social-sheet social-report-sheet" role="dialog" aria-modal="true" aria-label="Report post" onClick={event=>event.stopPropagation()}>
    <header className="social-sheet-header">
     <div className="social-sheet-post"><strong>Report post</strong><span>{posts.find(post=>post.id===reportPostId)?.author_name||'Project Goke member'}</span></div>
     <button type="button" className="icon-button" aria-label="Close report" disabled={reportBusy} onClick={closeReportSheet}><X size={17}/></button>
    </header>
    <form className="social-report-form" onSubmit={submitPostReport}>
     <label>Why are you reporting this post?<select value={reportReason} onChange={e=>setReportReason(e.target.value as PostReportChoice)} disabled={reportBusy}>{postReportChoices.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
     <textarea aria-label="Report details (optional)" value={reportDetails} onChange={e=>setReportDetails(e.target.value)} maxLength={2000} placeholder="Add details if helpful (optional)." disabled={reportBusy}/>
     {reportError&&<p className="social-post-inline-error" role="alert">{reportError}</p>}
     <div><button className="primary-button" type="submit" disabled={reportBusy}>{reportBusy?'Sending…':'Send report'}</button><button type="button" className="text-button" onClick={closeReportSheet} disabled={reportBusy}>Cancel</button></div>
    </form>
   </section>
  </div>,document.body)}
 </section>;
}