import { productAreaCopy, type ProductArea } from './productHelp';
import { operationGuides } from './operationGuides';
import { useEffect, useRef, useState } from 'react';
import { CircleHelp, X } from 'lucide-react';
export default function HelpDialog({ open, onClose, topic, onIntroduction }: { open: boolean; onClose: () => void; topic?: string; onIntroduction?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const match = (text: string) => !query.trim() || text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const products = (Object.keys(productAreaCopy) as ProductArea[]).filter(area => { const copy = productAreaCopy[area]; return match(area+' '+copy.intro+' '+copy.items.map(item=>item.title+' '+item.body).join(' ')+' '+(operationGuides.find(guide=>guide.key===area+'-details')?.paragraphs.join(' ')??'')); }).sort((a,b)=>Number(b===topic)-Number(a===topic));
  const guides = operationGuides.filter(guide=>!guide.key.endsWith('-details')&&match(guide.title+' '+guide.paragraphs.join(' '))).sort((a,b)=>Number(b.key===topic)-Number(a.key===topic));
  useEffect(() => { if (open) { setQuery(''); if (!dialog.current?.open) dialog.current?.showModal(); if(dialog.current)dialog.current.scrollTop=0; } else if (dialog.current?.open) dialog.current.close(); }, [open]);
  const productCards=products.map(area=>{const copy=productAreaCopy[area];return <details key={`${area}:${topic}:${query}`} open={topic===area || Boolean(query.trim())}><summary>{area==='crypto'?'Campaign links':area.charAt(0).toUpperCase()+area.slice(1)}</summary><p>{copy.intro}</p>{copy.items.map(item=><p key={item.title}><strong>{item.title}.</strong> {item.body}</p>)}<p>{copy.next}</p>{operationGuides.find(guide=>guide.key===area+'-details')?.paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}{area==='services'&&<p>A listing is not a guarantee of quality, licensing or safety.</p>}</details>;});
  const guideCards=guides.map(guide=><details key={`${guide.key}:${topic}:${query}`} open={topic===guide.key || Boolean(query.trim())}><summary>{guide.title}</summary>{guide.paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}</details>);
  return <dialog ref={dialog} className="help-dialog" aria-labelledby="help-title" onCancel={onClose} onClose={onClose}>
    <div className="help-heading"><CircleHelp size={22}/><h2 id="help-title">Help</h2><button type="button" className="icon-button" aria-label="Close help" onClick={onClose}><X size={19}/></button></div>
    <label className="help-search"><input type="search" aria-label="Search help" placeholder="Search guides" value={query} onChange={event=>setQuery(event.target.value)}/></label>
    <div className="help-topics">{guides.some(guide=>guide.key===topic)?<>{guideCards}{productCards}</>:<>{productCards}{guideCards}</>}
      {onIntroduction && !query.trim() && <button type="button" className="outline-button" onClick={onIntroduction}>Watch the introduction</button>}
      {!products.length && !guides.length && <p role="status">No matching guide. Try a shorter search.</p>}
    </div>
  </dialog>;
}
