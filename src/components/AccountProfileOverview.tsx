import { useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { Check, Pencil, Users, X } from 'lucide-react';
import { fetchMySocialPosts, fetchSocialConnections, fetchSocialProfile, updateMyProfileUsername, type MySocialPost, type SocialProfile } from '../services/productApi';
import PrivatePhoto from './PrivatePhoto';

type Connection = { id: string; display_name: string };

export default function AccountProfileOverview({ user }: { user: User }) {
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [posts, setPosts] = useState<MySocialPost[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [connectionKind, setConnectionKind] = useState<'followers' | 'following' | null>(null);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [error, setError] = useState('');
  const [postsError, setPostsError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [reload, setReload] = useState(0);
  const [connectionsReload, setConnectionsReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    void fetchSocialProfile(user.id)
      .then(value => { if (active) { setProfile(value); setUsername(value.username ?? ''); } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Your profile could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user.id, reload]);

  useEffect(() => {
    let active = true;
    setPostsLoading(true); setPostsError('');
    void fetchMySocialPosts()
      .then(items => { if (active) setPosts(items); })
      .catch(cause => { if (active) setPostsError(cause instanceof Error ? cause.message : 'Your posts could not be loaded.'); })
      .finally(() => { if (active) setPostsLoading(false); });
    return () => { active = false; };
  }, [user.id, reload]);

  useEffect(() => {
    let active = true;
    if (!connectionKind) { setConnections([]); setConnectionError(''); setConnectionsLoading(false); return () => { active = false; }; }
    setConnectionsLoading(true); setConnectionError('');
    void fetchSocialConnections(user.id, connectionKind)
      .then(items => { if (active) setConnections(items); })
      .catch(cause => { if (active) setConnectionError(cause instanceof Error ? cause.message : 'This list could not be loaded.'); })
      .finally(() => { if (active) setConnectionsLoading(false); });
    return () => { active = false; };
  }, [user.id, connectionKind, connectionsReload]);

  const saveDisplayName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingName) return;
    setSavingName(true); setNameMessage('');
    try {
      const saved = await updateMyProfileUsername(username);
      setProfile(current => current ? { ...current, display_name: saved } : current);
      setUsername(saved); setEditing(false); setNameMessage('Your username was updated.');
      window.dispatchEvent(new Event('signal:profile-updated'));
    } catch (cause) {
      setNameMessage(cause instanceof Error ? cause.message : 'Your profile name could not be saved.');
    } finally { setSavingName(false); }
  };

  return <div className="account-profile-overview" aria-labelledby="account-profile-heading">
    <section className="panel">
      <div className="account-profile-header">
        <span className="account-profile-avatar" aria-hidden="true">{(profile?.display_name || user.email || 'P').slice(0, 1).toUpperCase()}</span>
        <div className="account-profile-identity">
          <span className="eyebrow">YOUR PROFILE</span>
          <h2 id="account-profile-heading">{profile?.display_name || 'Your profile'}</h2>{profile?.username && <p className="account-profile-username">@{profile.username}</p>}
          {profile?.created_at && <p>Member since {new Date(profile.created_at).toLocaleDateString()}</p>}
        </div>
        <button type="button" className="account-profile-edit" aria-label="Edit username" title="Edit username" onClick={() => { setEditing(value => !value); setNameMessage(''); }}>
          {editing ? <X size={18}/> : <Pencil size={17}/>}
        </button>
      </div>
      {editing && <form className="account-profile-edit-form" onSubmit={event => void saveDisplayName(event)}>
        <label htmlFor="account-profile-username">Username</label>
        <input id="account-profile-username" value={username} onChange={event => setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={24} minLength={3} pattern="[a-z0-9][a-z0-9_]{2,23}" required disabled={savingName}/>
        <small>Your unique public handle. Use 3–24 lowercase letters, numbers or underscores.</small>
        <div className="account-profile-edit-actions">
          <button type="submit" className="primary-button" disabled={savingName || !/^[a-z0-9][a-z0-9_]{2,23}$/.test(username)}>{savingName ? 'Saving…' : 'Save name'} <Check size={15}/></button>
          <button type="button" className="outline-button" disabled={savingName} onClick={() => { setUsername(profile?.username ?? ''); setEditing(false); }}>Cancel</button>
        </div>
      </form>}
      {nameMessage && <p role="status" className="account-profile-status">{nameMessage}</p>}
      {loading ? <p className="account-profile-status" role="status">Loading your profile…</p>
        : error ? <div className="account-profile-status" role="alert"><span>{error}</span><button type="button" className="text-button" onClick={() => setReload(value => value + 1)}>Try again</button></div>
        : profile && <div className="account-profile-stats" aria-label="Profile activity">
          <button type="button" aria-expanded={connectionKind === 'followers'} onClick={() => setConnectionKind(kind => kind === 'followers' ? null : 'followers')}>
            <strong>{profile.followers_count}</strong><span>Followers</span>
          </button>
          <button type="button" aria-expanded={connectionKind === 'following'} onClick={() => setConnectionKind(kind => kind === 'following' ? null : 'following')}>
            <strong>{profile.following_count}</strong><span>Following</span>
          </button>
          <div><strong>{profile.posts_count}</strong><span>Posts</span></div>
        </div>}
      {profile?.businesses?.length ? <section className="social-business-profile" aria-label="Approved business listings"><div className="social-business-heading"><div><h4>Business profile</h4><p>Approved services offered by you</p></div></div><div className="social-business-listings">{profile.businesses.map(listing=><article className="social-business-listing" key={listing.id}><div className="social-business-listing-top"><h5>{listing.business_name}</h5><span>{listing.category_key}</span></div><p className="social-business-area">{listing.broad_area}</p><p>{listing.description}</p>{listing.price_note&&<small>Pricing: {listing.price_note}</small>}</article>)}</div></section> : null}
      {connectionKind && <div className="account-profile-connections">
        <div className="account-profile-connections-heading"><h3>{connectionKind === 'followers' ? 'Followers' : 'Following'}</h3><button type="button" className="text-button" onClick={() => setConnectionKind(null)}>Close</button></div>
        {connectionsLoading ? <p className="account-profile-status" role="status">Loading {connectionKind}…</p>
          : connectionError ? <p className="account-profile-status" role="alert">{connectionError} <button type="button" className="text-button" onClick={() => setConnectionsReload(value => value + 1)}>Try again</button></p>
          : connections.length ? <ul>{connections.map(person => <li key={person.id}><span className="account-connection-avatar">{(person.display_name || 'P').slice(0, 1).toUpperCase()}</span><span>{person.display_name || 'Project Signal member'}</span></li>)}</ul>
          : <p className="account-profile-status"><Users size={16}/> No {connectionKind} to show yet.</p>}
      </div>}
    </section>
    <section className="panel account-profile-posts" aria-labelledby="account-profile-posts-heading">
      <h3 id="account-profile-posts-heading">Your posts</h3>
      {postsLoading ? <p className="account-profile-status" role="status">Loading your posts…</p>
        : postsError ? <div className="account-profile-status" role="alert">{postsError} <button type="button" className="text-button" onClick={() => setReload(value => value + 1)}>Try again</button></div>
        : posts.length ? posts.map(post => <article className="account-profile-post-card" key={post.id}>
          {post.body && <p>{post.body}</p>}
          {post.media_id && <PrivatePhoto id={post.media_id} social/>}
          <time dateTime={post.created_at}>{new Date(post.created_at).toLocaleString()}</time>
        </article>)
        : <div className="account-profile-empty">Your published posts will appear here.</div>}
    </section>
  </div>;
}
