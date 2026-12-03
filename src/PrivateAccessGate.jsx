import React from 'react';
import {ShieldCheck,RefreshCw} from 'lucide-react';
import {Brand} from './components';
import './PrivateAccessGate.css';
export default function PrivateAccessGate({error,mode}){
  return <main className="private-access-page"><header><Brand/></header><section><span className="private-access-emblem"><ShieldCheck size={38} strokeWidth={1.3}/></span><div className="eyebrow">CMS BRANCH WORKSPACE</div><h1>Your private dashboard.</h1><p>{mode==='demo'?'Open the local workspace to continue.':'Open your saved private dashboard link to go straight to your workspace. No email or password is needed.'}</p>{error&&<div className="private-access-error" role="alert">{error}</div>}<button className="button button-primary" onClick={()=>window.location.reload()}><RefreshCw size={17}/>{mode==='demo'?'Open workspace':'Try again'}</button><small>Your employee records and document images remain protected.</small></section></main>;
}
