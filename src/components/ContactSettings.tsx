import { useEffect, useState, type FormEvent } from 'react';
import { readPrivateContactDetails, savePrivateContactDetails } from '../services/contactApi';
import { feedback } from '../lib/feedback';
export default function ContactSettings() {
  const [email,setEmail]=useState(''); const [phone,setPhone]=useState('');
  const [busy,setBusy]=useState(false); const [loading,setLoading]=useState(true); const [failed,setFailed]=useState(false); const [message,setMessage]=useState('');
  const load=async()=>{setLoading(true);setFailed(false);try{const data=await readPrivateContactDetails();setEmail(data.email_for_contact);setPhone(data.phone_for_contact);}catch{setFailed(true);setMessage('Contact details could not be loaded. Retry before editing.');}finally{setLoading(false);}};
  useEffect(()=>{void load();},[]);
  const save=async(event:FormEvent)=>{event.preventDefault();if(busy||failed||loading)return;setBusy(true);setMessage('');try{await savePrivateContactDetails({email_for_contact:email,phone_for_contact:phone});setEmail(email.trim());setPhone(phone.trim());setMessage('Private contact details saved. Changed details revoke earlier sharing permissions.');feedback('success');}catch(e){setMessage(e instanceof Error?e.message:'Contact details could not be saved.');feedback('error');}finally{setBusy(false);}};
  return <section className="panel product-workspace-panel"><h3>Personal contact details</h3>{loading?<p role="status">Loading contact details…</p>:failed?<button type="button" className="outline-button" onClick={()=>void load()}>Retry contact settings</button>:<form className="product-workspace-form" onSubmit={save}><label>Contact email (optional)<input type="email" autoComplete="email" maxLength={254} value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/></label><label>Phone / WhatsApp number (optional)<input type="tel" autoComplete="tel" maxLength={32} placeholder="+234 801 234 5678" value={phone} disabled={busy} onChange={e=>setPhone(e.target.value)}/></label><button className="primary-button" disabled={busy}>{busy?'Saving…':'Save contact details'}</button></form>}{message&&<p role="status">{message}</p>}</section>;
}
