import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Pencil, WifiOff } from 'lucide-react';
import { fetchNeedCategories, submitNeed } from '../services/signalApi';

type Step = 1 | 2 | 3;
type NeedDraft = { title: string; description: string; category: string; budgetMin: string; budgetMax: string; timing: string; area: string; over18: boolean };
type SavedDraft = { step: Step; draft: NeedDraft };
type Props = { signedIn: boolean; onBack: () => void; onRequireSignIn: () => void; onSaveDraft: () => void };
const storageKey = 'signal:need-create-draft:v1';
const categoryStorageKey = 'signal:need-categories:v1';
function readCategoryCache(): string[] {
  try { const value = JSON.parse(localStorage.getItem(categoryStorageKey) ?? '[]'); return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []; }
  catch { return []; }
}
const blankDraft: NeedDraft = { title: '', description: '', category: '', budgetMin: '', budgetMax: '', timing: '', area: '', over18: false };

function readSavedDraft(): SavedDraft {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { step: 1, draft: blankDraft };
    const value = JSON.parse(raw) as Partial<SavedDraft>;
    const draft = value.draft as Partial<NeedDraft> | undefined;
    if (!draft || typeof draft !== 'object') return { step: 1, draft: blankDraft };
    return {
      step: value.step === 2 || value.step === 3 ? value.step : 1,
      draft: {
        title: typeof draft.title === 'string' ? draft.title.slice(0, 80) : '',
        description: typeof draft.description === 'string' ? draft.description.slice(0, 240) : '',
        category: typeof draft.category === 'string' ? draft.category : '',
        budgetMin: typeof draft.budgetMin === 'string' ? draft.budgetMin : '',
        budgetMax: typeof draft.budgetMax === 'string' ? draft.budgetMax : '',
        timing: typeof draft.timing === 'string' ? draft.timing : '',
        area: typeof draft.area === 'string' ? draft.area.slice(0, 80) : '',
        over18: draft.over18 === true,
      },
    };
  } catch { return { step: 1, draft: blankDraft }; }
}

export default function NeedCreateFlow({ signedIn, onBack, onRequireSignIn, onSaveDraft }: Props) {
  const [initial] = useState(readSavedDraft);
  const [step, setStep] = useState<Step>(initial.step);
  const [draft, setDraft] = useState<NeedDraft>(initial.draft);
  const [categories, setCategories] = useState<string[]>(readCategoryCache);
  const [categoriesLoading, setCategoriesLoading] = useState(() => readCategoryCache().length === 0);
  const [categoryError, setCategoryError] = useState('');
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [error, setError] = useState('');
  const [signInPrompt, setSignInPrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState(false);
  const requestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoryError('');
    try {
      const loaded = await fetchNeedCategories();
      setCategories(loaded);
      try { localStorage.setItem(categoryStorageKey, JSON.stringify(loaded)); } catch { /* Category cache is optional. */ }
    } catch { setCategoryError('Categories could not be loaded.'); }
    finally { setCategoriesLoading(false); }
  }, []);

  useEffect(() => {
    void loadCategories();
    const updateConnection = () => {
      const connected = navigator.onLine;
      setOffline(!connected);
      if (connected) void loadCategories();
    };
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, [loadCategories]);

  useEffect(() => {
    const hasContent = Boolean(draft.title || draft.description || draft.category || draft.area || draft.budgetMin || draft.budgetMax || draft.timing || step > 1);
    try {
      if (hasContent) localStorage.setItem(storageKey, JSON.stringify({ step, draft }));
      else localStorage.removeItem(storageKey);
    } catch { /* Keep the form usable if browser storage is unavailable. */ }
  }, [step, draft]);

  const update = (key: keyof NeedDraft, value: string | boolean) => {
    setDraft(current => ({ ...current, [key]: value } as NeedDraft));
    setError('');
    setSignInPrompt(false);
  };

  const continueWhat = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.title.trim()) { setError('Enter a title.'); return; }
    if (draft.title.trim().length > 80) { setError('Title must be 80 characters or fewer.'); return; }
    if (!draft.description.trim()) { setError('Add a short description.'); return; }
    if (draft.description.trim().length > 240) { setError('Description must be 240 characters or fewer.'); return; }
    if (!draft.category || !categories.includes(draft.category)) { setError('Choose a category.'); return; }
    setError('');
    setStep(2);
  };

  const continueDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const min = draft.budgetMin.trim() ? Number(draft.budgetMin) : null;
    const max = draft.budgetMax.trim() ? Number(draft.budgetMax) : null;
    if ((min !== null && (!Number.isFinite(min) || min < 0)) || (max !== null && (!Number.isFinite(max) || max < 0))) {
      setError('Enter a valid budget amount.');
      return;
    }
    if (min !== null && max !== null && min > max) { setError('Minimum budget cannot exceed maximum budget.'); return; }
    setError('');
    setStep(3);
  };

  const publish = async () => {
    if (busy || offline) return;
    if (!signedIn) { setSignInPrompt(true); return; }
    if (!draft.over18) { setError('Confirm that you are 18 or older to publish.'); return; }
    setBusy(true);
    setError('');
    try {
      const payload = {
        title: draft.title.trim(), description: draft.description.trim(), category: draft.category,
        budgetMin: draft.budgetMin.trim(), budgetMax: draft.budgetMax.trim(),
        timing: draft.timing, area: draft.area.trim(), over18: true as const,
      };
      const fingerprint = JSON.stringify(payload);
      if (!requestRef.current || requestRef.current.fingerprint !== fingerprint) {
        requestRef.current = { fingerprint, key: crypto.randomUUID() };
      }
      await submitNeed(payload, requestRef.current.key);
      requestRef.current = null;
      try { localStorage.removeItem(storageKey); } catch { /* A saved draft must not turn a successful publish into a retry. */ }
      setPublished(true);
    } catch { setError("Couldn't publish your need. Try again."); }
    finally { setBusy(false); }
  };

  const saveDraft = () => {
    try { localStorage.setItem(storageKey, JSON.stringify({ step, draft })); } catch { /* Keep editing in memory. */ }
    onSaveDraft();
  };

  if (published) return (
    <section className="need-create need-create-result" aria-live="polite">
      <span className="need-create-success-icon"><CheckCircle2 size={24} /></span>
      <h2>Your need is under review.</h2>
      <p>Your need will stay private while it is reviewed.</p>
      <button type="button" className="primary-button" onClick={onBack}>Back to Home</button>
    </section>
  );

  return (
    <section className="need-create" aria-label="Create a need">
      <header className="need-create-heading">
        <span className="need-create-step">Step {step} of 3</span>
        <h2>{step === 1 ? 'What do you need?' : step === 2 ? 'Add details' : 'Review your need'}</h2>
      </header>
      {offline && <div className="need-create-offline" role="status"><WifiOff size={16} /><p>You're offline. Publish when you're back.</p></div>}

      {step === 1 && (
        <form className="need-create-card" onSubmit={continueWhat}>
          <div className="need-create-fields">
            <div className="need-create-field">
              <label htmlFor="need-title">Title</label>
              <input id="need-title" value={draft.title} maxLength={80} required onChange={event => update('title', event.target.value)} placeholder="What do you need?" />
              <small>{draft.title.length}/80</small>
            </div>
            <div className="need-create-field">
              <label htmlFor="need-description">Short description</label>
              <textarea id="need-description" value={draft.description} maxLength={240} required rows={4} onChange={event => update('description', event.target.value)} placeholder="Add a short description." />
              <small>{draft.description.length}/240</small>
            </div>
            <div className="need-create-field">
              <label htmlFor="need-category">Category</label>
              {categoriesLoading ? (
                <div className="need-create-category-skeleton" aria-label="Loading categories" role="status"><span /><span /><span /></div>
              ) : (
                <>
                  {categories.length > 0 && <select id="need-category" required value={draft.category} onChange={event => update('category', event.target.value)}>
                    <option value="">Choose a category</option>
                    {categories.map(category => <option key={category} value={category}>{category}</option>)}
                  </select>}
                  {categoryError && <div className="need-create-inline-error" role="alert"><p>{categoryError}</p><button type="button" className="text-button" onClick={() => void loadCategories()}>Retry</button></div>}
                </>
              )}
            </div>
          </div>
          {error && <p className="need-create-error" role="alert">{error}</p>}
          <div className="need-create-actions">
            <button type="button" className="outline-button" onClick={onBack}><ArrowLeft size={16} /> Back</button>
            <button type="submit" className="primary-button" disabled={categoriesLoading || Boolean(categoryError) || !categories.length}>Continue <ArrowRight size={16} /></button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form className="need-create-card" onSubmit={continueDetails}>
          <div className="need-create-fields">
            <fieldset className="need-create-field need-create-budget">
              <legend>Budget range <span>Optional</span></legend>
              <label htmlFor="need-budget-min">Minimum budget (₦)</label>
              <input id="need-budget-min" type="number" min="0" step="0.01" value={draft.budgetMin} onChange={event => update('budgetMin', event.target.value)} placeholder="No minimum" />
              <label htmlFor="need-budget-max">Maximum budget (₦)</label>
              <input id="need-budget-max" type="number" min="0" step="0.01" value={draft.budgetMax} onChange={event => update('budgetMax', event.target.value)} placeholder="No maximum" />
              {draft.budgetMin && draft.budgetMax && Number(draft.budgetMin) > Number(draft.budgetMax) && <small className="need-create-validation">Minimum budget cannot exceed maximum budget.</small>}
            </fieldset>
            <div className="need-create-field">
              <label htmlFor="need-timing">Timeline</label><span className="need-create-optional">Optional</span>
              <select id="need-timing" value={draft.timing} onChange={event => update('timing', event.target.value)}>
                <option value="">No preference</option><option value="As soon as practical">As soon as practical</option>
                <option value="Within a week">Within a week</option><option value="Within a month">Within a month</option><option value="Longer term">Longer term</option>
              </select>
            </div>
            <div className="need-create-field">
              <label htmlFor="need-area">Location</label><span className="need-create-optional">Optional</span>
              <input id="need-area" value={draft.area} maxLength={80} onChange={event => update('area', event.target.value)} placeholder="Neighbourhood or general area" />
              <small>Use a broad area, not an exact address.</small>
            </div>
          </div>
          {error && <p className="need-create-error" role="alert">{error}</p>}
          <div className="need-create-actions">
            <button type="button" className="outline-button" onClick={() => setStep(1)}><ArrowLeft size={16} /> Back</button>
            <button type="submit" className="primary-button">Review need <ArrowRight size={16} /></button>
          </div>
        </form>
      )}

      {step === 3 && (
        <section className="need-create-card need-create-review">
          <div className="need-create-review-section">
            <div><h3>What you need</h3><button type="button" className="need-create-edit" onClick={() => setStep(1)}><Pencil size={14} /> Edit</button></div>
            <dl><dt>Title</dt><dd>{draft.title}</dd><dt>Short description</dt><dd>{draft.description}</dd><dt>Category</dt><dd>{draft.category}</dd></dl>
          </div>
          <div className="need-create-review-section">
            <div><h3>Details</h3><button type="button" className="need-create-edit" onClick={() => setStep(2)}><Pencil size={14} /> Edit</button></div>
            <dl><dt>Budget range</dt><dd>{draft.budgetMin || draft.budgetMax ? `₦${draft.budgetMin || '0'} – ₦${draft.budgetMax || 'No maximum'}` : 'Not provided'}</dd>
              <dt>Timeline</dt><dd>{draft.timing || 'No preference'}</dd><dt>Location</dt><dd>{draft.area || 'Not provided'}</dd></dl>
          </div>
          <label className="need-create-attestation"><input type="checkbox" checked={draft.over18} onChange={event => update('over18', event.target.checked)} /><span>I confirm I am 18 or older.</span></label>
          {signInPrompt && <div className="need-create-signin" role="status"><p>Sign in to publish your need.</p><button type="button" className="text-button" onClick={onRequireSignIn}>Sign in</button></div>}
          {error && <div className="need-create-inline-error" role="alert"><p>{error}</p><button type="button" className="text-button" onClick={() => void publish()}>Retry</button></div>}
          <div className="need-create-actions need-create-review-actions">
            <button type="button" className="outline-button" onClick={saveDraft}>Save draft</button>
            <button type="button" className="primary-button" onClick={() => void publish()} disabled={offline || busy}>Publish need</button>
          </div>
        </section>
      )}
    </section>
  );
}
