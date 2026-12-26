import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useAccount } from './lib/useAccount';
import AuthAccess from './components/AuthAccess';
import SponsorPortalScreen from './components/SponsorPortalScreen';
import './styles.css';

function App() {
  const { user, loading, error, offline, signOut } = useAccount();
  const [login,setLogin] = useState(location.hash === '#account');
  const [help,setHelp] = useState(false);
  const showPortal = () => { setLogin(false); setHelp(false); history.replaceState(null,'','#sponsor'); };
  return <main>
    <header><h1>Sponsor Portal</h1>{user ? <button onClick={()=>void signOut()}>Sign out</button> : !login && <button onClick={()=>setLogin(true)}>Sign in or create an account</button>}</header>
    {error && <p role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></p>}
    {help && <p role="status">Use your Project Signal email and password. To verify your identity, open Settings → Verification in the Project Signal app.</p>}
    {loading ? <p role="status">Checking account…</p> : login && !user ? <>
      {offline && <p role="status">You’re offline. Reconnect to sign in.</p>}
      <AuthAccess onHelp={()=>setHelp(!help)} onBrowse={showPortal} onAuthenticated={showPortal} onSensitiveRoute={route=>{ document.body.dataset.step = route ?? 'login'; }}/>
    </> : <SponsorPortalScreen key={user?.id ?? 'guest'} user={user} onAccount={()=>setLogin(true)}/>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
