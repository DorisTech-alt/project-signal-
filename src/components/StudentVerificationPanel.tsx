import { useEffect, useState, type FormEvent } from 'react';
import { formatStatus } from '../lib/presentation';
import { feedback } from '../lib/feedback';
import { studentVerificationAction, uploadStudentVerificationImage, type StudentVerification } from '../services/studentVerificationApi';

function isStudentVerification(value: unknown): value is StudentVerification {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const application = value as Partial<StudentVerification>;
  return typeof application.id === 'string'
    && typeof application.status === 'string'
    && Array.isArray(application.documents);
}

const documentLabels: Record<string,string> = {
  student_id: 'Current student ID',
  school_evidence: 'School admission or registration evidence',
  portrait: 'Clear portrait photo',
};

export default function StudentVerificationPanel() {
  const [item,setItem]=useState<StudentVerification|null>(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [loadFailed,setLoadFailed]=useState(false);
  const [level,setLevel]=useState('undergraduate');
  const [minorConsent,setMinorConsent]=useState(false);
  const [accountType,setAccountType]=useState<'regular'|'student'|null>(null);

  const load=async()=>{
    setLoading(true);setLoadFailed(false);setMessage('');
    try {
      const [data,age]=await Promise.all([
        studentVerificationAction<StudentVerification|null>({action:'get_student_verification'}),
        studentVerificationAction<{accountType:'regular'|'student'}>({action:'get_my_age_status'}),
      ]);
      setAccountType(age.accountType==='student'?'student':'regular');
      if(data!==null&&!isStudentVerification(data))throw new Error('Student verification details could not be checked. Please try again.');
      setItem(data);
    } catch(error) {
      setLoadFailed(true);
      setMessage(error instanceof Error?error.message:'Student verification could not be loaded.');
    } finally { setLoading(false); }
  };
  useEffect(()=>{void load();},[]);

  const start=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();if(busy)return;
    const values=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);setMessage('');
    try {
      await studentVerificationAction({action:'start_student_verification',dateOfBirth:values.dateOfBirth,course:values.course,level:values.level,campus:values.campus,consent:values.guardianConsent==='on'});
      await load();feedback('success');
    } catch(error) {
      setMessage(error instanceof Error?error.message:'Student verification could not be started.');
      feedback('error');
    } finally { setBusy(false); }
  };
  const upload=async(kind:string,file?:File)=>{
    if(!file||!item||busy)return;setBusy(true);setMessage('Uploading privately…');
    try {await uploadStudentVerificationImage(item.id,kind,file);await load();setMessage('Document received privately. You can replace it before submitting.');feedback('success');}
    catch(error){setMessage(error instanceof Error?error.message:'Upload could not be completed.');feedback('error');}
    finally{setBusy(false);}
  };
  const action=async(name:'submit'|'withdraw')=>{
    if(!item||busy)return;
    if(name==='withdraw'&&!window.confirm('Withdraw this academic verification and queue its documents for deletion?'))return;
    setBusy(true);setMessage('');
    try {
      await studentVerificationAction({action:name==='submit'?'submit_student_verification':'withdraw_student_verification',applicationId:item.id});
      await load();
      setMessage(name==='submit'?'Submitted for academic review. Student verification does not grant adult or seller privileges.':'Student verification withdrawn. Document deletion is queued.');
      window.dispatchEvent(new Event('signal:student-verification-updated'));
    } catch(error){setMessage(error instanceof Error?error.message:'Student verification could not be updated.');}
    finally{setBusy(false);}
  };

  const required=['portrait','student_id','school_evidence'];
  const complete=required.every(kind=>item?.documents.some(d=>d.kind===kind&&d.received_at&&!d.purged_at));
  return <section className="panel product-workspace-panel">
    <h3>Student academic verification</h3>
    {loading?<p role="status">Loading student verification…</p>:loadFailed?<p role="status">{message}</p>:accountType==='regular'?<p>Student academic verification is available only to accounts registered as students. Regular users can continue with normal features and apply for seller KYC separately.</p>:item?<>
      <div className="product-data-meta"><span className="product-data-pill">{formatStatus(item.status)}</span><span>{item.course} · {formatStatus(item.academic_level)}</span></div>
      {item.decision_reason&&<p>{item.decision_reason}</p>}
      {item.status==='draft'?<>
        <div className="kyc-upload-grid">{required.map(kind=>{
          const doc=item.documents.find(d=>d.kind===kind);
          return <label className="kyc-upload" key={kind}><b>{documentLabels[kind]}</b><span>{doc?.received_at&&!doc.purged_at?'Received · select a photo to replace':'Required photo'}</span><input aria-label={documentLabels[kind]} type="file" accept="image/jpeg,image/png,image/webp" capture={kind==='portrait'?'user':undefined} disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void upload(kind,file);}}/></label>;
        })}</div>
        <button type="button" className="primary-button" disabled={busy||!complete} onClick={()=>void action('submit')}>Submit academic verification</button>
      </>:<p>{item.status==='approved'?'Academic eligibility is approved. This is separate from adult KYC and seller approval.':'This application is awaiting academic review. Student verification does not create adult or seller privileges.'}</p>}
      <button type="button" className="text-button" disabled={busy} onClick={()=>void action('withdraw')}>{item.status==='draft'?'Discard draft':'Withdraw student verification'}</button>
    </>:<form className="product-workspace-form" onSubmit={start}>
      <label>Date of birth<input name="dateOfBirth" type="date" required/></label>
      <label>Course of study<input name="course" required minLength={2} maxLength={160}/></label>
      <label>Academic level<select name="level" value={level} onChange={e=>setLevel(e.target.value)}><option value="certificate">Certificate</option><option value="diploma">Diploma</option><option value="undergraduate">Undergraduate</option><option value="postgraduate">Postgraduate</option><option value="other">Other</option></select></label>
      <label>Campus (optional)<input name="campus" maxLength={160}/></label>
      <label className="kyc-consent"><input type="checkbox" name="guardianConsent" checked={minorConsent} onChange={e=>setMinorConsent(e.target.checked)}/> I am at least 18, or my parent/guardian has given the applicable consent for this student-verification submission.</label>
      <button type="submit" className="primary-button" disabled={busy}>Start student verification</button>
    </form>}
    {!loading&&<button type="button" className="outline-button" disabled={busy} onClick={()=>void load()}>Check student status</button>}
    {!loadFailed&&message&&<p role="status">{message}</p>}
  </section>;
}
