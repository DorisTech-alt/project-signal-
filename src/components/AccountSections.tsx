import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { UserRound, ShieldCheck, BadgeCheck, Settings2 } from 'lucide-react';
import { productAction } from '../services/productApi';
type Tab = 'profile' | 'security' | 'verification' | 'staff';
const tabs = [{key:'profile',label:'Profile',icon:UserRound},{key:'security',label:'Security',icon:ShieldCheck},{key:'verification',label:'Verification',icon:BadgeCheck},{key:'staff',label:'Staff tools',icon:Settings2}] as const;
export default function AccountSections({ profile, security, verification, staff, initialTab = 'profile', onSensitiveRoute }: Record<Tab, ReactNode> & { initialTab?: Tab; onSensitiveRoute: (routeName: string | null) => void }) {
  const [selected, setSelected] = useState<Tab>(initialTab), [canStaff, setCanStaff] = useState(false);
  useEffect(()=>setSelected(initialTab),[initialTab]);
  useLayoutEffect(() => {
    onSensitiveRoute(selected === 'verification' || selected === 'staff'
      ? 'kyc'
      : selected === 'security'
        ? 'password'
        : null);
  }, [selected, onSensitiveRoute]);
  useEffect(() => () => onSensitiveRoute(null), [onSensitiveRoute]);
  useEffect(()=>{window.dispatchEvent(new CustomEvent('signal:guide-context',{detail:selected==='profile'?'account':selected}));},[selected]);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    let active = true;
    void productAction<{data:{roles:string[]}}>({action:'get_account_access'}).then(result=>{
      if(active)setCanStaff(Array.isArray(result.data?.roles)&&result.data.roles.some(role=>['admin','moderator','support','editor','community_moderator','campaign_reviewer','finance_reviewer'].includes(role)));
    }).catch(()=>{if(active)setCanStaff(false);});
    return ()=>{active=false;};
  },[]);
  const visible = tabs.filter(tab=>tab.key!=='staff'||canStaff);
  return <div className="account-sections"><div className="account-tabs" role="tablist" aria-label="Account settings" aria-orientation="horizontal">{visible.map((tab,index)=>{const Icon=tab.icon;return <button key={tab.key} id={`account-tab-${tab.key}`} role="tab" type="button" aria-selected={selected===tab.key} aria-controls={`account-panel-${tab.key}`} tabIndex={selected===tab.key?0:-1} ref={button=>{buttons.current[index]=button;}} onClick={()=>setSelected(tab.key)} onKeyDown={event=>{
    let next=index;if(event.key==='ArrowRight')next=(index+1)%visible.length;else if(event.key==='ArrowLeft')next=(index+visible.length-1)%visible.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=visible.length-1;else return;event.preventDefault();setSelected(visible[next].key);buttons.current[next]?.focus();
  }}><Icon size={18}/><span>{tab.label}</span></button>;})}</div><div role="tabpanel" id={`account-panel-${selected}`} aria-labelledby={`account-tab-${selected}`} tabIndex={0} className="account-tab-panel">{{profile,security,verification,staff}[selected]}</div></div>;
}
