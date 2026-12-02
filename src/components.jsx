import React,{useEffect,useRef} from 'react';
import {X,Check,AlertCircle,FileText,Truck,UserRound,ShieldCheck,CarFront} from 'lucide-react';
import {fileUrl} from './api';
import {compliance,TYPE_LABELS} from '../shared/domain';
export const typeIcons={custodian:UserRound,guard:ShieldCheck,driver:CarFront,vehicle:Truck};
export function Brand({light=false}){return <div className={`brand ${light?'brand-light':''}`}><span className="cms-logo">cms<span>®</span></span><span className="brand-divider"/><div><strong>BRANCH KYC</strong><span>Operations workspace</span></div></div>;}
export function Avatar({record,size='normal'}){const photo=record.documents?.find(d=>d.key==='photo'),Icon=typeIcons[record.type]||UserRound;return <span className={`avatar avatar-${size} avatar-${record.type}`}>{photo?<img src={fileUrl(photo)} alt={record.name||'Employee'} />:record.type==='vehicle'?<Icon size={size==='large'?30:19}/>:<span>{record.name?.split(' ').map(x=>x[0]).filter(x=>x!=='.').slice(0,2).join('')}</span>}</span>;}
export function Badge({children,tone='neutral',dot=false}){return <span className={`badge badge-${tone}`}>{dot&&<span className="badge-dot"/>}{children}</span>;}
export function StatusBadge({status}){return <Badge tone={status==='active'?'green':'neutral'} dot>{status==='active'?'Active':'Inactive'}</Badge>;}
export function Readiness({record,compact=false}){const c=compliance(record);return <div className="readiness"><span className={`readiness-icon ${c.ready?'good':'pending'}`}>{c.ready?<Check size={13}/>:<AlertCircle size={13}/>}</span><span>{c.ready?'Ready':c.expired.length?'Expired documents':c.missing.length?`${c.uploaded} of ${c.total} documents`:'Expiry dates needed'}</span>{!compact&&<div className="mini-progress"><i style={{width:`${c.uploaded/c.total*100}%`}}/></div>}</div>;}
export function Empty({icon:Icon=FileText,title,description,action}){return <div className="empty"><span><Icon size={26}/></span><h3>{title}</h3><p>{description}</p>{action}</div>;}
export function Dialog({title,subtitle,onClose,children,wide=false,footer}) {
  const root=useRef(null),close=useRef(onClose);close.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement;const old=document.body.style.overflow;document.body.style.overflow='hidden';
    root.current?.querySelector('button,input,select')?.focus();
    function key(e){if(e.key==='Escape')close.current();if(e.key==='Tab'){const els=[...root.current.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]')].filter(x=>x.offsetParent!==null);const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}
    document.addEventListener('keydown',key);return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',key);previous?.focus();};
  },[]);
  return <div className="dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section ref={root} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className={`dialog ${wide?'dialog-wide':''}`}><header className="dialog-header"><div><h2 id="dialog-title">{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></header>{children}{footer&&<footer className="dialog-footer">{footer}</footer>}</section></div>;
}
export function Field({label,required,help,error,children}){return <label className="field"><span>{label}{required&&<b> *</b>}</span>{children}{help&&<small>{help}</small>}{error&&<small className="error-text">{error}</small>}</label>;}
export function PageHeading({eyebrow,title,description,children}){return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children&&<div className="heading-actions">{children}</div>}</div>;}
export function TypeLabel({type}){const Icon=typeIcons[type];return <span className="inline-flex items-center gap-2"><Icon size={15}/>{TYPE_LABELS[type]}</span>;}
