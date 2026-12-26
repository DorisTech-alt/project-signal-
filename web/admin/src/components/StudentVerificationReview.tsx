import { useEffect, useRef, useState, type FormEvent } from 'react';
import { productAction } from '../services/productApi';
import { isAndroidDevice } from '../lib/deviceNotifications';
import { formatStatus } from '../lib/presentation';

type StudentReviewItem = {
  id:string;
  user_id:string;
  date_of_birth:string;
  guardian_consent_at:string|null;
  course:string;
  academic_level:string;
  campus_name:string|null;
  status:string;
  decision_reason:string|null;
  documents:{id:string;kind:string;received_at:string|null;purged_at:string|null}[];
};

export default function StudentVerificationReview() {
  const [allowed,setAllowed]=useState(false),[items,setItems]=useState<StudentReviewItem[]>([]);
  const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false),[message,setMessage]=useState('');
  const [preview,setPreview]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);

  const load=async()=>{
    setBusy(true);setFailed(false);setMessage('');
    try {
      const access=await productAction<{data:{roles:string[];aal:string}}>({action:'get_account_access'});
      const can=access.data.aal==='aal2'&&access.data.roles.some(r=>['admin','support'].includes(r));
      setAllowed(can);
      if(can){
        const data=await productAction<{data:StudentReviewItem[]}>({action:'get_student_verification_queue'});
        if(!Array.isArray(data.data))throw new Error('Invalid student verification queue');
        setItems(data.data);
      }
    } catch {setFailed(true);setItems([]);setMessage('The student verification queue could not be loaded.');}
    finally{setBusy(false);}
  };
  useEffect(()=>{void load();},[]);

  useEffect(()=>{
    if(preview&&!dialog.current?.open)dialog.current?.showModal();
    if(!preview&&dialog.current?.open)dialog.current.close();
  },[preview]);

  const view=async(documentId:string)=>{
    const reason=window.prompt('Reason for accessing this private student document (do not repeat its contents):');
    if(!reason)return;
    setBusy(true);
    try{
      const data=await productAction<{data:{url:string}}>({action:'read_student_verification_document',documentId,reason});
      setPreview(data.data.url);
    }catch(error){setMessage(error instanceof Error?error.message:'Student document access failed.');}
    finally{setBusy(false);}
  };
  const review=async(event:FormEvent<HTMLFormElement>,id:string)=>{
    event.preventDefault();const values=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);setMessage('');
    try{
      await productAction({action:'review_student_verification',applicationId:id,decision:values.decision,reason:values.reason,reference:values.reference||undefined});
      await load();setMessage('Student academic verification decision recorded.');
    }catch(error){setMessage(error instanceof Error?error.message:'Student review failed.');}
    finally{setBusy(false);}
  };
  if(isAndroidDevice()||!allowed)return null;
  return <section className="panel product-workspace-panel">
    <h3>Student academic review queue</h3>
    <button type="button" className="outline-button" disabled={busy} onClick={()=>void load()}>Refresh student queue</button>
    {!busy&&!failed&&items.length===0&&<p>No student applications awaiting review.</p>}
    {items.map(item=><article className="product-data-card" key={item.id}>
      <h4>Academic application</h4>
      <p>{formatStatus(item.status)} · {item.course} · {formatStatus(item.academic_level)}{item.campus_name?` · ${item.campus_name}`:''}</p>
      <p>Under-18 safeguarding: {item.guardian_consent_at?'Guardian consent recorded':'Not required or not recorded'}</p>
      <div className="product-data-meta">{item.documents.map(doc=><button type="button" key={doc.id} className="outline-button" disabled={busy||!doc.received_at||!!doc.purged_at} onClick={()=>void view(doc.id)}>View {formatStatus(doc.kind)}</button>)}</div>
      <form className="product-workspace-form" onSubmit={event=>void review(event,item.id)}>
        <label>Academic decision<select name="decision" required>{item.status!=='approved'&&<><option value="under_review">Begin review</option><option value="approved">Approve independently checked evidence</option></>}<option value="changes_requested">Request corrections</option><option value="rejected">Reject</option></select></label>
        <label>Decision reason<textarea name="reason" required minLength={10} maxLength={1000}/></label>
        <label>Independent academic review reference<input name="reference" minLength={8} maxLength={240}/></label>
        <button type="submit" className="primary-button" disabled={busy}>Save student decision</button>
      </form>
    </article>)}
    <dialog ref={dialog} className="kyc-preview" aria-label="Private student verification document" onCancel={()=>setPreview('')}><button type="button" className="outline-button" onClick={()=>setPreview('')}>Close private student document</button><p>Audited access · closes only when manually closed</p>{preview&&<img src={preview} alt="Private academic evidence" referrerPolicy="no-referrer"/>}</dialog>
    {message&&<p role="status">{message}</p>}
  </section>;
}
