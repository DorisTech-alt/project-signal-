import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Mail } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { createAuthFlowClient, supabase } from '../lib/supabase';
import { deviceAccess, installationSecret } from '../lib/deviceAccess';
import { feedback } from '../lib/feedback';
import { fetchInstitutions, type Institution } from '../services/institutionApi';

type Mode = 'login' | 'signup' | 'recover';
type Step = 'details' | 'code' | 'password';
const cooldownKey = 'signal:email-code-next-at';
function readCooldown() { try { return Math.min(Number(sessionStorage.getItem(cooldownKey)) || 0, Date.now() + 60000); } catch { return 0; } }
function formatWait(seconds: number) {
 const value = seconds >= 60 ? Math.ceil(seconds / 60) : seconds;
 const unit = seconds >= 60 ? 'minute' : 'second';
 return `${value} ${unit}${value === 1 ? '' : 's'}`;
}
function institutionOption(institution: Institution) {
 const type=institution.institution_type==='university'?'University':'Polytechnic';
 return `${institution.name} — ${institution.ownership} ${type}`;
}
export default function AuthAccess({ onHelp, onBrowse, initialMode = 'login' }: { onHelp: () => void; onBrowse: () => void; initialMode?: 'login' | 'signup' }) {
 const [mode,setMode]=useState<Mode>(initialMode),[step,setStep]=useState<Step>('details');
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[code,setCode]=useState('');
 const [accountType,setAccountType]=useState<'regular'|'student'>('regular'),[institutionName,setInstitutionName]=useState(''),[institutions,setInstitutions]=useState<Institution[]>([]),[directoryLoaded,setDirectoryLoaded]=useState(false),[directoryError,setDirectoryError]=useState('');
 const [visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [clock,setClock]=useState(Date.now()),[nextSend,setNextSend]=useState(readCooldown);
 const lock=useRef(false),input=useRef<HTMLInputElement>(null);
 const passwordClient=useRef<ReturnType<typeof createAuthFlowClient>|null>(null),proofClient=useRef<ReturnType<typeof createAuthFlowClient>|null>(null);
 const pending=useRef<Session|null>(null),device=useRef('');
 const remaining=Math.max(0,Math.ceil((nextSend-clock)/1000));
 const clear=()=>{const clients=[passwordClient.current,proofClient.current];passwordClient.current=null;proofClient.current=null;pending.current=null;device.current='';for(const client of clients)void client?.auth.signOut({scope:'local'}).catch(()=>{});};
 useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),1000);return()=>{window.clearInterval(timer);clear();};},[]);
 useEffect(()=>{if(step==='code')input.current?.focus();},[step]);
 useEffect(()=>{if(mode!=='signup'||accountType!=='student'||directoryLoaded)return;let active=true;void fetchInstitutions().then(items=>{if(active){setInstitutions(items);setDirectoryLoaded(true);}}).catch(()=>{if(active){setDirectoryError('The institution directory could not be loaded. You can still enter your institution or choose None.');setDirectoryLoaded(true);}});return()=>{active=false;};},[mode,accountType,directoryLoaded]);
 const reset=(next:Mode)=>{if(lock.current)return;clear();setMode(next);setStep('details');setPassword('');setConfirm('');setCode('');setVisible(false);setError('');setMessage('');setAccountType('regular');setInstitutionName('');setInstitutions([]);setDirectoryLoaded(false);setDirectoryError('');};
 const wait=()=>{const until=Date.now()+60000;setNextSend(until);setClock(Date.now());try { sessionStorage.setItem(cooldownKey,String(until)); } catch { /* Keep the resend timer in memory. */ }};
 const adopt=async(session:Session)=>{
  if(!supabase)throw new Error('unavailable');
  // The main app receives only the password session authorised by the backend.
  const owner=passwordClient.current;passwordClient.current=null;
  const result=await supabase.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
  if(result.error){await owner?.auth.signOut({scope:'local'}).catch(()=>{});throw result.error;}
  passwordClient.current=null;pending.current=null;setPassword('');setCode('');feedback('success');
 };
 const send=async(resend=false)=>{
  if(Date.now()<nextSend)throw new Error('Please wait before requesting another code.');
  const client=proofClient.current??createAuthFlowClient('email-proof');proofClient.current=client;
  const result=mode==='recover'?await client.auth.resetPasswordForEmail(email.trim()):mode==='signup'&&resend?await client.auth.resend({type:'signup',email:email.trim()}):await client.auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:false}});
  if(result.error){if(result.error.status===429)wait();throw new Error('Code request failed. Please try again shortly.');}
  wait();setStep('code');setCode('');setMessage('Check your inbox for the code.');feedback('success');
 };
 const start=async(event:FormEvent)=>{
  event.preventDefault();if(lock.current||!supabase)return;lock.current=true;setBusy(true);setError('');setMessage('');
  try{
   clear();
   if(mode==='recover'){await send();return;}
   const client=createAuthFlowClient('password-login');passwordClient.current=client;
   if(mode==='signup'){
    if(!name.trim())throw new Error('Enter your name.');
    if(Date.now()<nextSend)throw new Error('Please wait before requesting another code.');
    const school=institutionName.trim();
    const selectedInstitution=institutions.find(item=>institutionOption(item)===school);
    const institutionChoice=accountType!=='student'||!school||school==='None (no institution)'?'none':selectedInstitution?'listed':'not_listed';
    const result=await client.auth.signUp({email:email.trim(),password,options:{data:{display_name:name.trim(),account_type:accountType,institution_id:selectedInstitution?.id??null,institution_name:institutionChoice==='not_listed'?school:null,institution_choice:institutionChoice}}});
    if(result.error)throw new Error('Account could not be created. Check your details or try logging in.');
    if(result.data.session){await client.auth.signOut({scope:'local'});await send();}else{wait();setStep('code');setMessage('Check your inbox for the code.');}
   }else{
    const result=await client.auth.signInWithPassword({email:email.trim(),password});
    if(result.error||!result.data.session)throw new Error('Email or password is incorrect.');
    pending.current=result.data.session;device.current=installationSecret(result.data.session.user.id);setPassword('');
    const verified=await deviceAccess(result.data.session,{action:'authorize',device:device.current});
    if(verified)await adopt(result.data.session);else{setStep('code');await send();}
   }
  }catch(cause){setError(cause instanceof Error?cause.message:'Please try again.');feedback('error');if(mode==='login')setPassword('');}
  finally{lock.current=false;setBusy(false);}
 };
 const resend=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await send(true);}catch(cause){setError(cause instanceof Error?cause.message:'Please try again.');}finally{lock.current=false;setBusy(false);}};
 const verify=async(event:FormEvent)=>{
  event.preventDefault();if(lock.current||!supabase)return;lock.current=true;setBusy(true);setError('');setMessage('');
  try{
   const proof=proofClient.current??createAuthFlowClient('email-proof');proofClient.current=proof;
   const result=await proof.auth.verifyOtp({email:email.trim(),token:code.trim(),type:mode==='recover'?'recovery':'email'});
   if(result.error||!result.data.session)throw new Error('Invalid or expired code. Try again or request a new one.');
   if(mode==='recover'){setCode('');setPassword('');setStep('password');feedback('success');return;}
   let session=pending.current;
   if(mode==='signup'){
    const login=await passwordClient.current!.auth.signInWithPassword({email:email.trim(),password});
    if(login.error||!login.data.session)throw new Error('Email verified. Return to log in with your password.');
    session=login.data.session;pending.current=session;device.current=installationSecret(session.user.id);
   }
   if(!session)throw new Error('Return to log in and enter your password again.');
   if(!await deviceAccess(session,{action:'authorize',device:device.current,proof:result.data.session.access_token}))throw new Error('Device verification failed. Please log in again.');
   await proof.auth.signOut({scope:'local'}).catch(()=>{});proofClient.current=null;
   await adopt(session);
  }catch(cause){setError(cause instanceof Error?cause.message:'Verification failed. Please try again.');feedback('error');}
  finally{lock.current=false;setBusy(false);}
 };
 const save=async(event:FormEvent)=>{
  event.preventDefault();if(lock.current||!proofClient.current)return;
  if(password!==confirm){setError('Passwords do not match.');return;}
  lock.current=true;setBusy(true);setError('');
  try{
   const result=await proofClient.current.auth.updateUser({password});if(result.error)throw result.error;
   clear();setPassword('');setConfirm('');setStep('details');setMode('login');setMessage('Password saved. Log in with your new password.');feedback('success');
  }catch{setError('Password could not be saved. Check the requirements and try again.');feedback('error');}
  finally{lock.current=false;setBusy(false);}
 };
 const title=step==='password'?'Set a new password':step==='code'?'Check your email':mode==='signup'?'Create your account':mode==='recover'?'Reset password':'Welcome back';
 return <section className="auth-card" aria-busy={busy}>
  <div className="auth-mark"><img src="/signal.svg" width="42" height="42" alt=""/></div>
  {step==='details'&&mode!=='recover'&&<div className="auth-tabs" aria-label="Account access"><button type="button" aria-pressed={mode==='login'} disabled={busy} onClick={()=>reset('login')}>Log in</button><button type="button" aria-pressed={mode==='signup'} disabled={busy} onClick={()=>reset('signup')}>Sign up</button></div>}
  <div className="auth-step" key={`${mode}:${step}`}><h2>{title}</h2>
   <p className="auth-caption">{step==='code'?<>Code sent to <b>{email.trim()}</b></>:step==='password'?'Use at least 8 characters.':mode==='signup'?'Create an account, then verify your email. Student and regular accounts start with the same access; verification is separate.':mode==='recover'?'We’ll send a code to your email.':'Sign in to your account.'}</p>
   <form className="auth-form" onSubmit={step==='code'?verify:step==='password'?save:start}>
    {step==='details'&&<>{mode==='signup'&&<><label htmlFor="auth-name">Full name<input id="auth-name" autoComplete="name" required maxLength={80} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label><fieldset className="auth-account-type"><legend>Account type</legend><label><input type="radio" name="accountType" value="regular" checked={accountType==='regular'} disabled={busy} onChange={()=>setAccountType('regular')}/> Regular user</label><label><input type="radio" name="accountType" value="student" checked={accountType==='student'} disabled={busy} onChange={()=>setAccountType('student')}/> Student</label></fieldset>{accountType==='student'&&<div className="auth-institution-field"><label htmlFor="auth-institution">Institution (optional)</label><input id="auth-institution" autoComplete="organization" list="auth-institutions" maxLength={160} placeholder="Search or enter an institution" value={institutionName} disabled={busy} onChange={e=>setInstitutionName(e.target.value)}/><datalist id="auth-institutions"><option value="None (no institution)"/>{institutions.map(item=><option key={item.id} value={institutionOption(item)}/>)}</datalist><small className="auth-field-help">Choose a listed university or polytechnic, enter one that is not listed, or choose None. This does not verify student status.</small>{!directoryError&&directoryLoaded&&institutions.length===0&&<small className="auth-field-help">No approved institutions are listed yet. Enter your institution or choose None.</small>}{directoryError&&<small className="auth-directory-error" role="status">{directoryError}</small>}</div>}</>}<label htmlFor="auth-email">Email address<input id="auth-email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} placeholder="you@example.com" value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/></label></>}
    {step==='code'&&<label htmlFor="auth-code">Email code<input ref={input} id="auth-code" className="auth-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required maxLength={10} value={code} disabled={busy} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,10))}/></label>}
    {(step==='password'||step==='details'&&mode!=='recover')&&<><label htmlFor="auth-password">{step==='password'?'New password':'Password'}<span className="auth-password"><input id="auth-password" type={visible?'text':'password'} autoComplete={mode==='signup'||step==='password'?'new-password':'current-password'} required minLength={mode==='signup'||step==='password'?8:1} maxLength={128} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={visible?'Hide password':'Show password'} disabled={busy} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>{step==='password'&&<label htmlFor="auth-confirm">Confirm password<input id="auth-confirm" type={visible?'text':'password'} autoComplete="new-password" required minLength={8} maxLength={128} value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label>}</>}
    <button type="submit" className="primary-button auth-submit" disabled={busy||!supabase||step==='details'&&mode!=='login'&&remaining>0}>{busy?'Please wait…':step==='code'?'Verify code':step==='password'?'Save password':mode==='signup'?'Create account':mode==='recover'?'Send reset code':'Sign in'}<ArrowRight size={17}/></button>
    {step==='code'&&<div className="auth-code-actions"><button type="button" className="text-button" disabled={busy||remaining>0} onClick={()=>void resend()}>{remaining>0?`Resend in ${formatWait(remaining)}`:'Resend code'}</button><button type="button" className="text-button" disabled={busy} onClick={()=>reset(mode)}>{mode==='login'?'Back to log in':'Change email'}</button></div>}
    {step==='details'&&mode!=='login'&&remaining>0&&<p className="auth-inline-note" role="status">Request another code in {formatWait(remaining)}.</p>}
   </form>
   {!supabase&&<p className="auth-feedback error" role="alert">Sign-in is unavailable. Please try again later.</p>}{error&&<p className="auth-feedback error" role="alert">{error}</p>}{message&&<p className="auth-feedback" role="status">{message}</p>}
   {step==='details'&&mode==='login'&&<div className="auth-alternatives"><button type="button" className="text-button" disabled={busy} onClick={()=>reset('recover')}>Forgot password?</button></div>}
   {mode==='recover'&&<button type="button" className="text-button" disabled={busy} onClick={()=>reset('login')}><ArrowLeft size={14}/> Back to log in</button>}
  </div><div className="auth-bottom"><button type="button" className="text-button" disabled={busy} onClick={onHelp}>Need help?</button><button type="button" className="text-button" disabled={busy} onClick={onBrowse}>Browse first</button></div><div className="auth-footnote"><Mail size={13}/> Email verification</div>
 </section>;
}
