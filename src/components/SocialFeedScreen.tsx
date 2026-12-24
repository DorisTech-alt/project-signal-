import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { ArrowLeft, Heart, MessageCircle, Users, UserPlus, UserCheck, Send, RefreshCw, Flag, Store } from 'lucide-react';
import '../styles/social.css';
import { submitReport, type ReportReasonCode } from '../services/reportApi';
import { messagingAction } from '../services/messagingApi';
import { supabase } from '../lib/supabase';
import PrivatePhoto from './PrivatePhoto';
import { fetchSocialPosts, fetchSocialProfile, fetchSocialComments, fetchSocialConnections, productAction, type SocialPost, type SocialProfile } from '../services/productApi';

type Comment = { id:string; author_id:string; body:string; created_at:string; profiles:{display_name:string|null}|null };
type Connection = { id:string; display_name:string };
function relationshipLabel(value:string){return ({single:'Single',in_a_relationship:'In a relationship',engaged:'Engaged',married:'Married',prefer_not_to_say:'Prefer not to say'} as Record<string,string>)[value]??value;}
type SocialFeedScreenProps = { user: User | null; noticeTarget?: { type: 'profile' | 'post'; id: string } | null; onAccount: () => void };
export default function SocialFeedScreen({ user, noticeTarget = null, onAccount }: SocialFeedScreenProps) {
 const [posts,setPosts]=useState<SocialPost[]>([]);
 const [profile,setProfile]=useState<SocialProfile|null>(null);
 const [selectedProfile,setSelectedProfile]=useState('');
 const [connections,setConnections]=useState<Connection[]>([]);
 const [connectionKind,setConnectionKind]=useState<'followers'|'following'|''>('');
 const [comments,setComments]=useState<Record<string,Comment[]>>({});
 const [commentOpen,setCommentOpen]=useState('');
 const [commentDraft,setCommentDraft]=useState('');
 const [postDraft,setPostDraft]=useState('');
 const [postPhoto,setPostPhoto]=useState<File|null>(null);
 const photoInput=useRef<HTMLInputElement>(null);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [adultVerified,setAdultVerified]=useState(false);
 const [followingFeed,setFollowingFeed]=useState(false);
 const [reportPostId,setReportPostId]=useState('');
 const [reportReason,setReportReason]=useState<ReportReasonCode>('other');
 const [reportDetails,setReportDetails]=useState('');
 const load=async()=>{
  if(!user)return;
  setLoading(true);setError('');
  try{
   const [feed,age]=await Promise.all([fetchSocialPosts(followingFeed),productAction<{data:{adultVerified:boolean}}>({action:'get_my_age_status'})]);
   setPosts(feed);setAdultVerified(Boolean(age.data?.adultVerified));
  }catch(e){setError(!navigator.onLine?'You’re offline. Connect to the internet to refresh the feed.':e instanceof Error?e.message:'The social feed could not be loaded.');}
  finally{setLoading(false);}
 };
 useEffect(()=>{setPosts([]);setProfile(null);setSelectedProfile('');setComments({});setConnectionKind('');if(user)void load();else setLoading(false);},[user?.id,followingFeed]);
 useEffect(()=>{if(!user)return;const online=()=>{if(!document.hidden)void load();};window.addEventListener('online',online);return()=>window.removeEventListener('online',online);},[user?.id,followingFeed]);
 useEffect(()=>{if(noticeTarget?.type==='profile')setSelectedProfile(noticeTarget.id);else if(noticeTarget?.type==='post'){setSelectedProfile('');setCommentOpen(noticeTarget.id);void fetchSocialComments(noticeTarget.id).then(rows=>setComments(current=>({...current,[noticeTarget.id]:rows}))).catch(e=>setError(e instanceof Error?e.message:'Comments could not be loaded.'));document.getElementById(`social-post-${noticeTarget.id}`)?.scrollIntoView({behavior:'smooth',block:'center'});}},[noticeTarget?.type,noticeTarget?.id,posts.length]);
 useEffect(()=>{
  if(!selectedProfile){setProfile(null);return;}
  let active=true;
  fetchSocialProfile(selectedProfile).then(value=>{if(active)setProfile(value);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Profile unavailable.');});
  return()=>{active=false;};
 },[selectedProfile]);
 useEffect(()=>{
  if(!selectedProfile||!connectionKind){setConnections([]);return;}
  let active=true;
  fetchSocialConnections(selectedProfile,connectionKind).then(value=>{if(active)setConnections(value);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Connections unavailable.');});
  return()=>{active=false;};
 },[selectedProfile,connectionKind]);
 const visiblePosts=useMemo(()=>posts.filter(post=>!selectedProfile||post.author_id===selectedProfile),[posts,selectedProfile]);
 const submitPost=async(e:FormEvent)=>{
  e.preventDefault();if((!postDraft.trim()&&!postPhoto)||busy)return;
  setBusy(true);setError('');setMessage('');
  try{
   let mediaId:string|undefined;
   if(postPhoto){
    if(!supabase)throw new Error('Photo uploads are unavailable. Please try again later.');
    const reserved=await messagingAction<{id:string;path:string;token:string}>({action:'reserve_media',purpose:'social',mimeType:postPhoto.type,size:postPhoto.size});
    const uploaded=await supabase.storage.from('app-photos').uploadToSignedUrl(reserved.path,reserved.token,postPhoto,{contentType:postPhoto.type,upsert:false});
    if(uploaded.error)throw new Error('The photo could not be uploaded. Please try again.');
    await messagingAction({action:'complete_media',id:reserved.id});mediaId=reserved.id;
   }
   await productAction({action:'create_social_post',body:postDraft.trim(),...(mediaId?{mediaId}:{})});setPostDraft('');setPostPhoto(null);if(photoInput.current)photoInput.current.value='';setMessage('Your update has been published.');await load();
  }
  catch(err){setError(err instanceof Error?err.message:'Your post could not be published.');}
  finally{setBusy(false);}
 };
 const toggleLike=async(post:SocialPost)=>{
  if(busy)return;setBusy(true);setError('');
  try{const result=await productAction<{data:{liked:boolean;like_count:number}}>({action:'set_social_post_like',postId:post.id,liked:!post.liked_by_me});setPosts(rows=>rows.map(row=>row.id===post.id?{...row,liked_by_me:result.data.liked,like_count:result.data.like_count}:row));}
  catch(err){setError(err instanceof Error?err.message:'Like could not be updated.');}
  finally{setBusy(false);}
 };
 const openComments=async(postId:string)=>{
  if(commentOpen===postId){setCommentOpen('');return;}
  setCommentOpen(postId);
  if(comments[postId])return;
  try{const rows=await fetchSocialComments(postId);setComments(current=>({...current,[postId]:rows}));}
  catch(err){setError(err instanceof Error?err.message:'Comments could not be loaded.');}
 };
 const submitComment=async(e:FormEvent,postId:string)=>{
  e.preventDefault();if(!commentDraft.trim()||busy)return;
  setBusy(true);setError('');
  try{await productAction({action:'create_social_comment',postId,body:commentDraft.trim()});setCommentDraft('');const rows=await fetchSocialComments(postId);setComments(current=>({...current,[postId]:rows}));setPosts(current=>current.map(row=>row.id===postId?{...row,comment_count:row.comment_count+1}:row));}
  catch(err){setError(err instanceof Error?err.message:'Comment could not be added.');}
  finally{setBusy(false);}
 };
 const submitPostReport=async(e:FormEvent)=>{e.preventDefault();if(!reportPostId||busy)return;setBusy(true);setError('');try{await submitReport({targetType:'social_post',targetId:reportPostId,reasonCode:reportReason,details:reportDetails.trim()});setReportPostId('');setReportDetails('');setMessage('Thanks. Your report has been sent to the review team.');}catch(err){setError(err instanceof Error?err.message:'The report could not be sent.');}finally{setBusy(false);}};
 const blockProfile=async()=>{if(!profile||busy||!window.confirm('Block this account? Their posts and profile will be hidden from you.'))return;setBusy(true);setError('');try{await productAction({action:'block_user',userId:profile.id});setSelectedProfile('');setMessage('This account has been blocked.');await load();}catch(err){setError(err instanceof Error?err.message:'This account could not be blocked.');}finally{setBusy(false);}};
 const toggleFollow=async()=>{
  if(!profile||!user||busy)return;setBusy(true);setError('');
  try{const result=await productAction<{data:{following:boolean;followers_count:number}}>({action:'set_user_follow',userId:profile.id,following:!profile.is_following});setProfile(current=>current?{...current,is_following:result.data.following,followers_count:result.data.followers_count}:current);}
  catch(err){setError(err instanceof Error?err.message:'Follow status could not be updated.');}
  finally{setBusy(false);}
 };
 if(!user)return <section className="panel social-shell"><h2>Social</h2><p>Sign in to see posts.</p><button className="primary-button" onClick={onAccount}>Sign in</button></section>;
 return <section className="social-shell">
  <div className="social-toolbar">
   {!selectedProfile&&<div className="social-feed-tabs"><button type="button" className={!followingFeed?'active':''} onClick={()=>setFollowingFeed(false)}>Discover</button><button type="button" className={followingFeed?'active':''} onClick={()=>setFollowingFeed(true)}>Following</button></div>}
   <div className="social-toolbar-actions">
    <button type="button" className="icon-button" aria-label="Refresh social feed" title="Refresh social feed" disabled={loading||busy} onClick={()=>void load()}><RefreshCw size={17}/></button>
    {!selectedProfile&&<button type="button" className="outline-button" onClick={()=>setSelectedProfile(user.id)}>My profile</button>}
   </div>
  </div>
  {error&&<div className="product-status-message error social-feedback" role="alert">{error}{!loading&&<button type="button" className="text-button" onClick={()=>void load()}>Retry feed</button>}</div>}
  {message&&<div className="product-status-message" role="status">{message}</div>}
  {!adultVerified&&<div className="social-notice">Verify your account to post, like, comment or follow.</div>}
  {selectedProfile&&profile&&<section className="social-profile-card">
   <button className="text-button" onClick={()=>{setSelectedProfile('');setConnectionKind('');}}><ArrowLeft size={16}/> Back to feed</button>
   <div className="social-profile-main"><div className="social-avatar">{profile.photo_url?<img src={profile.photo_url} alt=""/>:(profile.display_name||'P').slice(0,1).toUpperCase()}</div><div><h3>{profile.display_name||'Project Signal member'}</h3>{profile.username&&<p className="social-profile-username">@{profile.username}</p>}<p>Member since {new Date(profile.created_at).toLocaleDateString()}</p>{profile.location_label&&<p className="social-profile-location">{profile.location_label}</p>}</div>{selectedProfile!==user.id&&<><button className="primary-button" disabled={busy||!adultVerified} onClick={()=>void toggleFollow()}>{profile.is_following?<><UserCheck size={16}/> Following</>:<><UserPlus size={16}/> Follow</>}</button><button className="outline-button" disabled={busy} onClick={()=>void blockProfile()}>Block</button></>}</div>
   {(profile.bio||profile.school_attended||profile.relationship_status)&&<dl className="social-profile-details">{profile.bio&&<div><dt>About</dt><dd>{profile.bio}</dd></div>}{profile.school_attended&&<div><dt>School attended</dt><dd>{profile.school_attended}</dd></div>}{profile.relationship_status&&<div><dt>Relationship status</dt><dd>{relationshipLabel(profile.relationship_status)}</dd></div>}</dl>}
   {profile.businesses?.length>0&&<section className="social-business-profile" aria-label="Approved business listings"><div className="social-business-heading"><Store size={17}/><div><h4>Business profile</h4><p>Approved services offered by this member</p></div></div><div className="social-business-listings">{profile.businesses.map(listing=><article className="social-business-listing" key={listing.id}><div className="social-business-listing-top"><h5>{listing.business_name}</h5><span>{listing.category_key}</span></div><p className="social-business-area">{listing.broad_area}</p><p>{listing.description}</p>{listing.price_note&&<small>Pricing: {listing.price_note}</small>}</article>)}</div></section>}
   <div className="social-profile-stats"><button onClick={()=>setConnectionKind('followers')}><strong>{profile.followers_count}</strong><span>Followers</span></button><button onClick={()=>setConnectionKind('following')}><strong>{profile.following_count}</strong><span>Following</span></button><div><strong>{profile.posts_count}</strong><span>Posts</span></div></div>
   {connectionKind&&<div className="social-connections"><div className="social-section-heading"><h4>{connectionKind==='followers'?'Followers':'Following'}</h4><button className="text-button" onClick={()=>setConnectionKind('')}>Close</button></div>{connections.length?connections.map(person=><button key={person.id} className="social-connection" onClick={()=>{setConnectionKind('');setSelectedProfile(person.id);}}><span className="social-avatar small">{(person.display_name||'P').slice(0,1).toUpperCase()}</span>{person.display_name||'Project Signal member'}</button>):<p>No {connectionKind} to show yet.</p>}</div>}
  </section>}
  {!selectedProfile&&<details className="social-compose"><summary>Share an update</summary><form className="social-compose-form" onSubmit={submitPost}><textarea id="social-post-body" aria-label="Share an update" value={postDraft} onChange={e=>setPostDraft(e.target.value)} maxLength={2400} placeholder="Share something useful with the Project Signal community…" disabled={!adultVerified||busy}/><div className="social-compose-footer"><div className="social-compose-tools"><button type="button" className="outline-button" disabled={!adultVerified||busy} onClick={()=>photoInput.current?.click()}>Add photo</button><input ref={photoInput} id="social-post-photo" type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!adultVerified||busy} onChange={e=>{const file=e.target.files?.[0];if(!file){setPostPhoto(null);return;}if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>2097152){setError('Choose a JPEG, PNG or WebP photo up to 2 MB.');e.target.value='';setPostPhoto(null);return;}setError('');setPostPhoto(file);}}/>{postPhoto&&<span className="social-photo-ready">{postPhoto.name} <button type="button" className="text-button" onClick={()=>{setPostPhoto(null);if(photoInput.current)photoInput.current.value='';}}>Remove</button></span>}</div>{postDraft.length>=2200&&<span className="social-character-note">{postDraft.length}/2400 characters</span>}<button className="primary-button" type="submit" disabled={!adultVerified||busy||(!postDraft.trim()&&!postPhoto)}><Send size={16}/>{busy?'Publishing…':'Publish post'}</button></div></form></details>}
  {loading?<div className="social-state" role="status"><span className="social-state-dot" aria-hidden="true"/><p>{selectedProfile?'Loading profile posts…':followingFeed?'Loading posts from people you follow…':'Loading Discover posts…'}</p></div>:!visiblePosts.length?<div className="social-state"><Users size={22}/><h3>{selectedProfile?'No posts yet':followingFeed?'No posts from people you follow yet':'Your community starts here'}</h3><p>{selectedProfile?'This member has not shared a post yet.':followingFeed?'Follow members to see their updates here.':'Be the first to share a useful update.'}</p>{!selectedProfile&&followingFeed&&<button type="button" className="text-button" onClick={()=>setFollowingFeed(false)}>Explore Discover</button>}</div>:<div className="social-feed">{visiblePosts.map(post=><article className="social-post-card" id={`social-post-${post.id}`} key={post.id}>
   <button className="social-author" onClick={()=>setSelectedProfile(post.author_id)}><span className="social-avatar">{(post.author_name||'P').slice(0,1).toUpperCase()}</span><span><strong>{post.author_name||'Project Signal member'}</strong><small>{new Date(post.created_at).toLocaleString()}</small></span></button>
   <p className="social-post-body">{post.body}</p>
   {post.media_id&&<PrivatePhoto id={post.media_id} social/>}
   <div className="social-post-actions"><button disabled={busy||!adultVerified||post.author_id===user.id} aria-pressed={post.liked_by_me} className={post.liked_by_me?'liked':''} onClick={()=>void toggleLike(post)}><Heart size={17} fill={post.liked_by_me?'currentColor':'none'}/>{post.liked_by_me?'Liked':'Like'} · {post.like_count}</button><button onClick={()=>void openComments(post.id)}><MessageCircle size={17}/> Comment · {post.comment_count}</button>{post.author_id!==user.id&&<button onClick={()=>{setReportPostId(post.id);setReportReason('other');setReportDetails('');}}><Flag size={16}/> Report</button>}</div>
   {reportPostId===post.id&&<form className="social-report-form" onSubmit={submitPostReport}><label>Why are you reporting this post?<select value={reportReason} onChange={e=>setReportReason(e.target.value as ReportReasonCode)}><option value="privacy">Privacy concern</option><option value="misleading_terms">Misleading information</option><option value="harassment">Harassment</option><option value="safety">Safety concern</option><option value="spam">Spam</option><option value="other">Other</option></select></label><textarea value={reportDetails} onChange={e=>setReportDetails(e.target.value)} maxLength={2000} placeholder="Add details if helpful (optional)."/><div><button className="primary-button" disabled={busy}>Submit report</button><button type="button" className="text-button" onClick={()=>setReportPostId('')}>Cancel</button></div></form>}
   {commentOpen===post.id&&<div className="social-comments">{(comments[post.id]??[]).map(comment=><div className="social-comment" key={comment.id}><strong>{comment.profiles?.display_name||'Project Signal member'}</strong><p>{comment.body}</p></div>)}<form onSubmit={e=>void submitComment(e,post.id)}><input value={commentDraft} onChange={e=>setCommentDraft(e.target.value)} maxLength={1000} placeholder="Write a respectful comment…" disabled={!adultVerified||busy}/><button className="primary-button" disabled={!adultVerified||busy||!commentDraft.trim()}>Send</button></form></div>}
  </article>)}</div>}
  <p className="social-footnote">Business updates are separate from reviewed service listings.</p>
 </section>;
}
