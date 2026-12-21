import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Users, UserRound } from 'lucide-react';
import { fetchSocialConnections, fetchSocialProfile, type SocialProfile } from '../services/productApi';

type Connection = { id: string; display_name: string };

export default function AccountProfileOverview({ user }: { user: User }) {
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [connectionKind, setConnectionKind] = useState<'followers' | 'following' | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [reload, setReload] = useState(0);
  const [connectionsReload, setConnectionsReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void fetchSocialProfile(user.id)
      .then((value) => { if (active) setProfile(value); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Your profile could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user.id, reload]);

  useEffect(() => {
    let active = true;
    if (!connectionKind) {
      setConnections([]);
      setConnectionError('');
      setConnectionsLoading(false);
      return () => { active = false; };
    }
    setConnectionsLoading(true);
    setConnectionError('');
    void fetchSocialConnections(user.id, connectionKind)
      .then((items) => { if (active) setConnections(items); })
      .catch((cause) => { if (active) setConnectionError(cause instanceof Error ? cause.message : 'This list could not be loaded.'); })
      .finally(() => { if (active) setConnectionsLoading(false); });
    return () => { active = false; };
  }, [user.id, connectionKind, connectionsReload]);

  return <section className="panel account-profile-overview" aria-labelledby="account-profile-heading">
    <div className="account-profile-header">
      <span className="account-profile-avatar" aria-hidden="true">{(profile?.display_name || user.email || 'P').slice(0, 1).toUpperCase()}</span>
      <div className="account-profile-identity">
        <span className="eyebrow">YOUR PROFILE</span>
        <h2 id="account-profile-heading">{profile?.display_name || 'Your profile'}</h2>
        {profile?.created_at && <p>Member since {new Date(profile.created_at).toLocaleDateString()}</p>}
      </div>
      <UserRound className="account-profile-mark" size={20} aria-hidden="true"/>
    </div>
    {loading ? <p className="account-profile-status" role="status">Loading your profile…</p> : error ? <div className="account-profile-status" role="alert"><span>{error}</span><button type="button" className="text-button" onClick={() => setReload(value => value + 1)}>Try again</button></div> : profile && <>
      <div className="account-profile-stats" aria-label="Profile activity">
        <button type="button" aria-expanded={connectionKind === 'followers'} onClick={() => setConnectionKind(kind => kind === 'followers' ? null : 'followers')}>
          <strong>{profile.followers_count}</strong><span>Followers</span>
        </button>
        <button type="button" aria-expanded={connectionKind === 'following'} onClick={() => setConnectionKind(kind => kind === 'following' ? null : 'following')}>
          <strong>{profile.following_count}</strong><span>Following</span>
        </button>
        <div><strong>{profile.posts_count}</strong><span>Posts</span></div>
      </div>
      {connectionKind && <div className="account-profile-connections">
        <div className="account-profile-connections-heading"><h3>{connectionKind === 'followers' ? 'Followers' : 'Following'}</h3><button type="button" className="text-button" onClick={() => setConnectionKind(null)}>Close</button></div>
        {connectionsLoading ? <p className="account-profile-status" role="status">Loading {connectionKind}…</p>
          : connectionError ? <p className="account-profile-status" role="alert">{connectionError} <button type="button" className="text-button" onClick={() => setConnectionsReload(value => value + 1)}>Try again</button></p>
          : connections.length ? <ul>{connections.map(person => <li key={person.id}><span className="account-connection-avatar">{(person.display_name || 'P').slice(0, 1).toUpperCase()}</span><span>{person.display_name || 'Project Signal member'}</span></li>)}</ul>
          : <p className="account-profile-status"><Users size={16}/> No {connectionKind} to show yet.</p>}
      </div>}
    </>}
  </section>;
}
