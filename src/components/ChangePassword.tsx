import { useState, type FormEvent } from 'react';
import { supabase, createPasswordCheckClient } from '../lib/supabase';
import { feedback } from '../lib/feedback';
export default function ChangePassword() {
  const [current,setCurrent]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[nonce,setNonce]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [nonceSentAt,setNonceSentAt]=useState(0);
  const sendCode=async()=>{if(!supabase||busy)return;if(Date.now()-nonceSentAt<60000){setMessage('Wait one minute before requesting another security code.');return;}setBusy(true);try{const {error}=await supabase.auth.reauthenticate();if(error)throw error;setNonceSentAt(Date.now());setMessage('Check your account email for the security code.');}catch{setMessage('The security code could not be sent. Try again later.');}finally{setBusy(false);}};
  const change=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||busy)return;
    if(password!==confirm){setMessage('The new passwords do not match.');return;}
    if(password===current){setMessage('Choose a password different from your current password.');return;}
    setBusy(true);setMessage('');const check=createPasswordCheckClient();
    try{
      const {data:owner,error:ownerError}=await supabase.auth.getUser();if(ownerError||!owner.user?.email)throw new Error('session');
      const {data,error}=await check.auth.signInWithPassword({email:owner.user.email,password:current});
      if(error||data.user?.id!==owner.user.id){setMessage('Your current password could not be verified.');feedback('error');return;}
      const result=await supabase.auth.updateUser({password,current_password:current,...(nonce.trim()?{nonce:nonce.trim()}:{})});
      if(result.error){const code=result.error.code;if(code==='reauthentication_needed'||code==='reauthentication_not_valid')setMessage('Request a security code, enter the latest code from your account email and try again.');else setMessage('Password could not be changed. Check password requirements and complete your authenticator verification if enabled.');feedback('error');return;}
      setMessage('Password changed. Log in again to verify this device.');
      await supabase.auth.signOut({scope:'local'});setNonce('');feedback('success');
    }catch{setMessage('Password could not be changed. Check your connection and sign in again if needed.');}
    finally{await check.auth.signOut({scope:'local'}).catch(()=>{});setCurrent('');setPassword('');setConfirm('');setBusy(false);}
  };
  return <section className="panel product-workspace-panel"><h3>Change password</h3><p>Confirm your current password before choosing a new one.</p><form className="product-workspace-form" onSubmit={change}><label>Current password<input type="password" autoComplete="current-password" required maxLength={128} value={current} disabled={busy} onChange={e=>setCurrent(e.target.value)}/></label><label>New account password<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm new password<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label><details><summary>Security code requested?</summary><p className="settings-help">Older sessions may need an additional code from your account email.</p><button type="button" className="outline-button" disabled={busy} onClick={()=>void sendCode()}>Send security code</button><label>Email security code<input inputMode="numeric" autoComplete="one-time-code" maxLength={10} pattern="[0-9]{6,10}" value={nonce} disabled={busy} onChange={e=>setNonce(e.target.value)}/></label></details><button className="primary-button" disabled={busy}>{busy?'Updating…':'Change password'}</button></form>{message&&<p role="status">{message}</p>}</section>;
}
