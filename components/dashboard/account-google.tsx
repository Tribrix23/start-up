"use client";
import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import Image from 'next/image';
import {useRouter,useSearchParams} from 'next/navigation';
import {EnvelopeSimple,Key,Password,DeviceMobile,CaretRight} from '@phosphor-icons/react';
import {startAuthentication} from '@simplewebauthn/browser';
import VerificationCodeFields from '../auth/verification-code-fields';
import {googleMessage} from '@/lib/auth/google-messages';
import styles from './account-settings.module.css';
import motion from './account-mfa.module.css';
import google from './account-github.module.css';

export default function AccountGoogle({placement='security'}:{placement?:'preferences'|'security'}){
 const router=useRouter();
 const [state,setState]=useState<{linked:boolean;configured:boolean}|null>(null),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [intent,setIntent]=useState<'link'|'unlink'>('link'),[notice,setNotice]=useState('');
 const [stage,setStage]=useState<'password'|'mfa'>('password'),[method,setMethod]=useState<'authenticator'|'email'|'passkey'|'recovery'>('authenticator'),[code,setCode]=useState(''),[emailSent,setEmailSent]=useState(false),[cooldown,setCooldown]=useState(0);
 const [factors,setFactors]=useState({authenticatorEnabled:false,emailEnabled:false,passkeyEnabled:false,recoveryEnabled:false});
 const dialog=useRef<HTMLDialogElement>(null),title=useId(),params=useSearchParams(),lock=useRef(false);
 useEffect(()=>{if(!cooldown)return;const timer=setTimeout(()=>setCooldown(value=>Math.max(0,value-1)),1000);return()=>clearTimeout(timer)},[cooldown]);
 useEffect(()=>{const controller=new AbortController();fetch('/api/auth/google',{cache:'no-store',signal:controller.signal}).then(async response=>{if(!response.ok)throw Error('Could not load Google connection.');return response.json()}).then(data=>{if(!controller.signal.aborted)setState(data)}).catch(reason=>{if(!controller.signal.aborted)setError(reason.message)});return()=>controller.abort()},[]);
 async function security(action:string,extra:Record<string,unknown>={}){
  const response=await fetch('/api/auth/security',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(20000)});
  const result=await response.json();if(!response.ok)throw Error(result.error||'Could not verify your identity.');return result;
 }
 async function authorize(){
  const response=await fetch('/api/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({intent,password}),signal:AbortSignal.timeout(15000)});const result=await response.json();
  if(result.mfaRequired&&result.factors){setFactors(result.factors);setMethod(result.factors.authenticatorEnabled?'authenticator':result.factors.emailEnabled?'email':result.factors.passkeyEnabled?'passkey':'recovery');setStage('mfa');setCode('');return}
  if(!response.ok)throw Error(result.error||'Could not connect Google.');
  setPassword('');
  if(intent==='unlink'){
   router.refresh();
   const response=await fetch('/api/auth/google',{cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error('Google was disconnected, but its status could not be refreshed. Reload this page.');
   const current=await response.json();setState(current);setNotice('Google disconnected. You can still sign in with your email and password.');setCode('');setStage('password');dialog.current?.close();return;
  }
  window.location.assign(result.url);
 }
 async function verifyMfa(entered=code){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   if(method==='passkey'){
    const options=await security('reauth-passkey-options');
    const credential=await startAuthentication({optionsJSON:options});
    await security('reauth-passkey',{credential});
   }else await security('reauth',{code:entered});
   setCode('');await authorize();
  }catch(reason){const error=reason as Error;setError(error.name==='NotAllowedError'?'Passkey verification was canceled. Try again or choose another method.':error.message)}finally{lock.current=false;setBusy(false)}
 }
 async function connect(event:FormEvent){
  event.preventDefault();if(stage==='mfa'){await verifyMfa();return}
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{await authorize()}catch(reason){setError((reason as Error).message)}finally{lock.current=false;setBusy(false)}
 }
 async function sendEmail(){
  if(lock.current||cooldown)return;lock.current=true;setBusy(true);setError('');
  try{await security('email-reauth');setEmailSent(true);setCooldown(60)}catch(reason){setError((reason as Error).message)}finally{lock.current=false;setBusy(false)}
 }
 function choose(next:typeof method){setMethod(next);setCode('');setError('')}
 function close(){setPassword('');setCode('');setError('');setStage('password');dialog.current?.close()}
 const result=params.get('google');
 const feedback=error||notice||(result==='connected'&&state?.linked?'Google connected successfully.':googleMessage(result??undefined));
 function showConnect(next:'link'|'unlink'='link'){setIntent(next);setNotice('');setStage('password');setCode('');setEmailSent(false);setCooldown(0);setPassword('');if(next==='link'&&!state?.configured){setError('Google sign-in is not configured yet.');return}setError('');dialog.current?.showModal()}
 const alternatives=[
  {id:'authenticator' as const,label:'Use authenticator app',Icon:DeviceMobile,enabled:factors.authenticatorEnabled},
  {id:'email' as const,label:'Use email',Icon:EnvelopeSimple,enabled:factors.emailEnabled},
  {id:'passkey' as const,label:'Use passkey',Icon:Key,enabled:factors.passkeyEnabled},
  {id:'recovery' as const,label:'Use recovery code',Icon:Password,enabled:factors.recoveryEnabled},
 ].filter(option=>option.enabled&&option.id!==method);
 return <section className={styles.section}>
  <div className={styles.pageHeader}><h2 className={styles.sectionTitle}>{placement==='preferences'?'Connections':'Google sign-in'}</h2><p className={styles.pageSubtitle}>{placement==='preferences'?'Connect your Pollybase account with other services.':'Connect Google to sign in to this Pollybase account.'}</p></div>
  <div className={styles.card}>
   <div className={styles.connectionRow}>
    <div className={styles.connectionLeft}>
     <span className={styles.connectionIcon}><Image src="/providers/google.svg" alt="" width={20} height={20}/></span>
     <div className={styles.fieldMeta}>
      <div className={google.heading}><span className={styles.fieldLabel}>Google</span>{state?.linked&&<span className={styles.connectedBadge}>Connected</span>}</div>
      <p className={styles.fieldHint}>{!state?(error?'Connection status unavailable.':'Checking connection…'):state.linked?'Google is connected to your Pollybase account.':'Use Google to sign in to your Pollybase account.'}</p>
     </div>
    </div>
    {state&&<button type="button" className={`${styles.secondaryBtn} ${state.linked?google.disconnect:''}`} onClick={()=>showConnect(state.linked?'unlink':'link')}>{state.linked?'Disconnect':'Connect'}</button>}
   </div>
   {feedback&&<p role="status" className={google.feedback}>{feedback}</p>}
  </div>
  <dialog ref={dialog} className={motion.dialog} aria-labelledby={title} onCancel={event=>{if(busy)event.preventDefault();else{setPassword('');setCode('');setStage('password')}}}>
   <form onSubmit={connect} className={google.form} aria-busy={busy}>
    <div key={stage} className={google.step}>
     <h2 id={title}>{stage==='password'?(intent==='unlink'?'Disconnect Google?':'Connect Google'):'Verify your identity'}</h2>
     <p>{stage==='password'?(intent==='unlink'?'Google will no longer sign in to this Pollybase account. Confirm your password to disconnect it.':'Confirm your Pollybase password to continue to Google.'):method==='authenticator'?'Enter the six-digit code from your authenticator app.':method==='email'?'Send a verification code to your account email, then enter it here.':method==='passkey'?'Use your registered passkey to confirm this change.':'Enter one of your unused recovery codes.'}</p>
     {stage==='password'?<label>Current password<input autoFocus type="password" required maxLength={128} autoComplete="current-password" value={password} disabled={busy} onChange={event=>setPassword(event.target.value)}/></label>:<>
      {method==='recovery'?<label>Recovery code<input autoFocus required autoComplete="off" value={code} disabled={busy} onChange={event=>setCode(event.target.value)}/></label>:method!=='passkey'&&<VerificationCodeFields key={method} value={code} onChange={setCode} onComplete={value=>void verifyMfa(value)} disabled={busy||method==='email'&&!emailSent}/>}
      {method==='email'&&<button type="button" className="button" disabled={busy||cooldown>0} onClick={()=>void sendEmail()}>{cooldown?`Resend in ${cooldown}s`:emailSent?'Resend code':'Send code'}</button>}
      {alternatives.length>0&&<div className={google.methods} aria-label="Other verification methods">
       <span className={google.methodsLabel}>Other ways to verify</span>
       {alternatives.map(({id,label,Icon})=><button key={id} type="button" disabled={busy} onClick={()=>choose(id)}><Icon size={17}/><span>{label}</span><CaretRight size={14}/></button>)}
      </div>}
     </>}
    </div>
    {error&&<p role="alert">{error}</p>}
    <footer className={motion.actions}><button type="button" className="button" disabled={busy} onClick={close}>Cancel</button><button type="submit" className={`button button-primary ${intent==='unlink'?google.destructive:''}`} disabled={busy||stage==='mfa'&&method!=='passkey'&&(!code.trim()||method==='email'&&!emailSent)}>{busy?'Verifying…':stage==='password'?(intent==='unlink'?'Disconnect Google':'Continue'):method==='passkey'?'Verify with passkey':intent==='unlink'?'Verify and disconnect':'Verify and continue'}</button></footer>
   </form>
  </dialog>
 </section>;
}
