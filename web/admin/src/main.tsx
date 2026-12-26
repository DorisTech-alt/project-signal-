import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { Session, User } from '@supabase/supabase-js';
import { createAuthFlowClient, supabase } from './lib/supabase';
import { installationSecret, deviceAccess } from './lib/deviceAccess';
import { useAccount } from './lib/useAccount';
import { productAction } from './services/productApi';
import AccountSecurity from './components/AccountSecurity';
import AdminConsole from './components/AdminConsole';
import KycReview from './components/KycReview';
import StudentVerificationReview from './components/StudentVerificationReview';
import ReviewDesk from './components/ReviewDesk';
import './styles.css';

function Login() {
  const [pending, setPending] = useState<Session>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [login] = useState(() => createAuthFlowClient('staff-login'));
  const [proof] = useState(() => createAuthFlowClient('staff-proof'));
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !supabase) return;
    setBusy(true); setError('');
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get('email')).trim();
    try {
      const session = pending ?? (await login.auth.signInWithPassword({email,password:String(fields.get('password'))})).data.session;
      if (!session) throw new Error();
      const evidence = pending ? (await proof.auth.verifyOtp({email,token:String(fields.get('code')),type:'email'})).data.session : null;
      if (pending && !evidence) throw new Error();
      if (!await deviceAccess(session,{action:'authorize',device:installationSecret(session.user.id),proof:evidence?.access_token})) {
        if (pending) throw new Error();
        const result = await proof.auth.signInWithOtp({email,options:{shouldCreateUser:false}});
        if (result.error) throw new Error();
        setPending(session); return;
      }
      if (evidence) await proof.auth.signOut({scope:'local'});
      if ((await supabase.auth.setSession(session)).error) throw new Error();
    } catch { setError(pending ? 'Check your email code or sign in again.' : 'Could not sign in. Check your details and try again.'); }
    finally { setBusy(false); }
  }
  return <form className="auth-card" onSubmit={submit}>
    <label>Email<input type="email" name="email" autoComplete="email" required readOnly={!!pending}/></label>
    {pending ? <label>Email code<input name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{8}"/></label>
      : <label>Password<input type="password" name="password" autoComplete="current-password" required/></label>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} className="primary-button">{busy ? 'Checking…' : pending ? 'Verify' : 'Sign in'}</button>
    {pending && <button type="button" disabled={busy} onClick={() => setPending(undefined)}>Back to sign in</button>}
  </form>;
}

const staff = ['admin','moderator','support','editor','community_moderator','campaign_reviewer','finance_reviewer'];
function Workspace({user}:{user:User}) {
  const [view,setView] = useState<'home'|'staff'|'security'>('home');
  const [access,setAccess] = useState<{roles:string[];aal:string}>();
  const [failed,setFailed] = useState(false);
  const [revision,retry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false); setAccess(undefined);
    void productAction<{data:{roles:string[];aal:string}}>({action:'get_account_access'}).then(({data}) => {
      if (!Array.isArray(data?.roles)) throw new Error();
      if (active) setAccess(data);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [revision,view]);
  if (failed) return <p role="alert">Could not check access. <button onClick={() => retry(n=>n+1)}>Try again</button></p>;
  if (!access) return <p role="status">Checking access…</p>;
  if (!access.roles.some(role => staff.includes(role))) return <p role="alert">This account does not have access to reviews.</p>;
  if (view === 'home') return <><h2>Team account</h2><nav>
    <button onClick={()=>setView('security')}>Security</button>
    <button onClick={()=>setView('staff')}>Staff tools</button>
  </nav></>;
  return <><button onClick={()=>setView('home')}>Back to team account</button>
    {view === 'security' ? <><h2>Security</h2><AccountSecurity/></> : <>
      <AdminConsole/>
      {access.aal === 'aal2' && <><KycReview/><StudentVerificationReview/>
        {access.roles.some(r => r !== 'support' && staff.includes(r)) && <ReviewDesk user={user}/>}
      </>}
    </>}
  </>;
}
function App(){
  const {user,error,offline,loading,signOut} = useAccount();
  return <main><header><h1>Project Signal reviews</h1>{user && <button onClick={()=>void signOut()}>Sign out</button>}</header>
    {error && <p role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></p>}
    {offline ? <p role="status">You’re offline. Reconnect to continue.</p> : loading ? <p role="status">Checking account…</p> : user ? <Workspace key={user.id} user={user}/> : supabase && <Login/>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
