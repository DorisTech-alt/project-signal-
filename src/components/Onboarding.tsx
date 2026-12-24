import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, MapPin, MessageCircle, ShieldCheck, Sparkles, Store, UsersRound } from 'lucide-react';

export const introductionKey = 'signal:introduction:v1';
export function hasSeenIntroduction(): boolean {
  try { return localStorage.getItem(introductionKey) === 'done'; } catch { return false; }
}
export function rememberIntroduction() {
  try { localStorage.setItem(introductionKey, 'done'); } catch { /* The introduction still works without storage. */ }
}
const slides = [
  { label: 'Local services', title: 'Find help, close to home.', text: 'Discover local providers or describe what you need. Review an offer before deciding what to do next.', icon: Store },
  { label: 'People & ideas', title: 'Make useful connections.', text: 'Join professional communities, exchange ideas and catch up on reviewed news. Keep conversations in the app.', icon: UsersRound },
  { label: 'Your next step', title: 'Explore. Choose. Take part.', text: 'Browse surveys, testing and campaign opportunities. Check the requirements and reward terms before applying.', icon: Sparkles },
];
export default function Onboarding({ onComplete, onClose, replay = false }: { onComplete: (choice: 'login' | 'signup' | 'browse') => void; onClose?: () => void; replay?: boolean }) {
  const [step, setStep] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => { if (firstRender.current) { firstRender.current = false; return; } title.current?.focus({ preventScroll: true }); }, [step]);
  const slide = slides[step], Icon = slide.icon;
  return <main className="intro" aria-label={replay ? 'Introduction' : 'Welcome to Project Signal'}>
    <header className="intro-header"><div className="intro-brand"><img src="/signal.svg" width="36" height="36" alt=""/><span>Project <b>Signal</b></span></div><button type="button" className="intro-text-button" onClick={onClose ?? (() => onComplete('login'))}>{onClose ? 'Close introduction' : 'Skip intro'}</button></header>
    <div className="intro-body">
      <div className={`intro-art intro-art-${step}`} key={`art-${step}`} aria-hidden="true">
        <div className="intro-orbit"/><div className="intro-orbit intro-orbit-inner"/>
        <span className="intro-floating intro-location"><MapPin size={22}/></span><span className="intro-floating intro-chat"><MessageCircle size={22}/></span>
        <div className="intro-phone"><div className="intro-phone-top"><img src="/signal.svg" width="25" height="25" alt=""/><span>Project Signal</span><span className="intro-online"/></div><span className="intro-demo-label">A LOOK INSIDE</span>
          {step === 0 ? <><h3>Help is around you.</h3><div className="intro-search"><MapPin size={13}/> Your local area</div>{['Home repairs', 'Learning & skills', 'Everyday services'].map((item, index) => <div className="intro-sample" key={item}><span className={`intro-sample-icon sample-${index}`}><Store size={18}/></span><span><b>{item}</b><small>Discover local providers</small></span><ArrowRight size={14}/></div>)}</>
          : step === 1 ? <><h3>Find your people.</h3><div className="intro-community"><span><UsersRound size={27}/></span><b>Ideas grow together</b><small>Learn · Share · Connect</small><div className="intro-avatars"><i>A</i><i>B</i><i>C</i><i>+</i></div></div><div className="intro-message"><MessageCircle size={16}/><span>A conversation starts here.</span></div></>
          : <><h3>A new opportunity.</h3><div className="intro-opportunity"><Sparkles size={29}/><span>Surveys & testing</span><b>Your perspective matters.</b><small>Read the terms. Choose what fits.</small></div><div className="intro-message"><ShieldCheck size={18}/><span>You choose when to take part.</span></div></>}
        </div><span className="intro-trust"><ShieldCheck size={16}/>{step === 0 ? 'You stay in control' : step === 1 ? 'Connect with care' : 'Clear terms first'}</span>
      </div>
      <section className="intro-copy" aria-labelledby="intro-title"><div className="intro-slide-label"><Icon size={15}/>{slide.label}<span>{step + 1} / {slides.length}</span></div><h1 id="intro-title" ref={title} tabIndex={-1}>{slide.title}</h1><p>{slide.text}</p>{step === 2 && <p className="intro-reward-note">Opportunities depend on availability. Rewards are not guaranteed.</p>}</section>
    </div>
    <footer className="intro-footer"><nav className="intro-progress" aria-label="Introduction steps">{slides.map((item, index) => <button type="button" key={item.label} aria-label={`Step ${index + 1}: ${item.label}`} aria-current={step === index ? 'step' : undefined} onClick={() => setStep(index)}><span/></button>)}</nav>
      <div className="intro-actions">{step > 0 && <button type="button" className="intro-back" onClick={() => setStep(step - 1)} aria-label="Previous introduction step"><ArrowLeft size={20}/></button>}{step < slides.length - 1 ? <button type="button" className="intro-primary" onClick={() => setStep(step + 1)}>Next <ArrowRight size={18}/></button> : replay ? <button type="button" className="intro-primary" onClick={onClose ?? (() => onComplete('browse'))}>Done <Check size={18}/></button> : <button type="button" className="intro-primary" onClick={() => onComplete('signup')}>Create an account <ArrowRight size={18}/></button>}</div>
      {!replay && step === slides.length - 1 ? <div className="intro-account"><button type="button" onClick={() => onComplete('login')}>Already have an account? <b>Log in</b></button><button type="button" onClick={() => onComplete('browse')}>Browse first</button></div> : <p className="intro-footer-note"><Check size={13}/> Your choices. Your pace.</p>}
    </footer>
  </main>;
}
