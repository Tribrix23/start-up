"use client";
import {useEffect,useId,useRef,useState} from 'react';
import Image from 'next/image';
import VerificationCodeFields from '../auth/verification-code-fields';
import {EnvelopeSimple,DeviceMobile,Key,Password} from '@phosphor-icons/react';
import styles from './account-settings.module.css';
import motion from './account-mfa.module.css';
import {startAuthentication,startRegistration} from '@simplewebauthn/browser';
type Settings={idleMinutes:number;enabled:boolean;emailEnabled:boolean;recentlyVerified:boolean;requireDestructive:boolean;passkeys:{id:string;created_at:string}[]};
type Stage='starting'|'password'|'verify'|'email'|'qr'|'complete'|'unavailable';
export default function AccountMfa(){
 const [state,setState]=useState<Settings|null>(null),[password,setPassword]=useState(''),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [setup,setSetup]=useState<{secret:string;qr:string}|null>(null),[codes,setCodes]=useState<string[]>([]),[stage,setStage]=useState<Stage>('password');
 const [open,setOpen]=useState(false),[selectedKey,setSelectedKey]=useState(''),[mode,setMode]=useState('totp'),[closing,setClosing]=useState(false),[useRecovery,setUseRecovery]=useState(false),[emailSent,setEmailSent]=useState(false),[cooldown,setCooldown]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null),lock=useRef(false),title=useId();
 const hasFactor=!!(state?.enabled||state?.emailEnabled||state?.passkeys.length);
 useEffect(()=>{if(!closing)return;const timer=window.setTimeout(()=>{dialog.current?.close();setOpen(false);setClosing(false);setCodes([]);setSetup(null);setPassword('');setCode('');},160);return()=>window.clearTimeout(timer);},[closing]);
 useEffect(()=>{if(cooldown<=0)return;const timer=window.setTimeout(()=>setCooldown(value=>value-1),1000);return()=>window.clearTimeout(timer);},[cooldown]);
 useEffect(()=>{if(dialog.current?.open)input.current?.focus();},[stage,mode]);
 async function request(action:string,extra:Record<string,unknown>={}){const response=await fetch('/api/auth/security',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,password,code,...extra})});const data=await response.json();if(!response.ok)throw new Error(data.error??'Security action failed.');return data;}
 async function refresh(){const response=await fetch('/api/auth/security',{cache:'no-store'});if(!response.ok)throw new Error('Could not load security settings.');const data:Settings=await response.json();setState(data);return data;}
 useEffect(()=>{let active=true;fetch('/api/auth/security',{cache:'no-store'}).then(async response=>{if(!response.ok)throw new Error('Could not load security settings.');return response.json();}).then(data=>{if(active)setState(data);}).catch(error=>{if(active)setMessage(error.message);});return()=>{active=false;};},[]);
 function show(next:string){
  const disabling=(next==='email'&&state?.emailEnabled)||(next==='totp'&&state?.enabled)||next==='remove';
  setMode(next);setStage(next==='recovery'&&!hasFactor?'unavailable':disabling?'password':next==='reauth'?'verify':'starting');setMessage('');setPassword('');setCode('');setCodes([]);setSetup(null);setEmailSent(false);setUseRecovery(false);setCooldown(0);dialog.current?.showModal();setOpen(true);window.setTimeout(()=>input.current?.focus(),0);
  if(!disabling&&next!=='reauth'&&!(next==='recovery'&&!hasFactor))void run(async()=>{const latest=await refresh();if((latest.enabled||latest.emailEnabled||latest.passkeys.length)&&!latest.recentlyVerified){setStage('verify');return;}await begin(next);});
 }
 async function run(work:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setMessage('');try{await work();}catch(error){setMessage(error instanceof Error?(error.name==='NotAllowedError'?'Passkey setup was canceled or timed out. Try again when your device is ready.':error.message):'Security action failed.');}finally{lock.current=false;setBusy(false);}}
 async function finish(action:string,extra:Record<string,unknown>={}){const result=await request(action,extra);setCodes(result.codes??[]);setCode('');setSetup(null);setStage('complete');setMessage('Security settings updated.');await refresh();}
 async function begin(next=mode){
  if(next==='email'){await request(state?.emailEnabled?'email-disable-start':'email-start');setCode('');setCooldown(60);setStage('email');return;}
  if(next==='totp'){if(state?.enabled){await finish('totp-disable');return;}setSetup(await request('totp-start'));setCode('');setStage('qr');return;}
  if(next==='passkey'){const options=await request('passkey-options');const credential=await startRegistration({optionsJSON:options});await finish('passkey-register',{credential});return;}
  if(next==='remove'){await finish('passkey-remove',{id:selectedKey});return;}
  if(next==='recovery'){await finish('recovery');return;}
  setStage('verify');
 }
 async function submit(enteredCode=code){
  if(stage==='password'){
   // The server also enforces recent verification; the UI makes this requirement a separate step.
   const latest=await refresh();
   if(mode==='reauth'||(mode!=='email'&&hasFactor&&!latest.recentlyVerified)||(mode==='email'&&!latest.emailEnabled&&hasFactor&&!latest.recentlyVerified)){setStage('verify');setCode('');return;}
   await begin();return;
  }
  if(stage==='verify'){await request('reauth',{code:enteredCode});setCode('');await refresh();if(mode==='reauth'){setStage('complete');setMessage('Your identity is verified for five minutes.');}else await begin();return;}
  if(stage==='email'){await finish(state?.emailEnabled?'email-disable':'email-confirm',{code:enteredCode});return;}
  if(stage==='qr')await finish('totp-confirm',{code:enteredCode});
 }
 const headings:Record<string,string>={email:state?.emailEnabled?'Disable email MFA':'Enable email MFA',totp:state?.enabled?'Disable authenticator':'Set up Google Authenticator',passkey:'Add a passkey',remove:'Remove passkey',recovery:'Recovery codes',reauth:'Verify your identity'};
 if(!state)return <section className={styles.section} aria-busy={!message}><div className={styles.pageHeader}><h2 className={styles.sectionTitle}>Multi-factor authentication (MFA)</h2><p className={styles.pageSubtitle}>Add a second verification step to protect your account and clusters.</p></div>{message?<div className={styles.card}><p role="alert" className={motion.loadingError}>{message}</p><button type="button" className="button" onClick={()=>{setMessage('');void refresh().catch(error=>setMessage(error.message));}}>Retry</button></div>:<div className={styles.card} role="status" aria-label="Loading MFA settings">{[0,1,2,3].map(row=><div key={row} className={motion.skeletonRow} aria-hidden="true"><span className={motion.skeletonIcon}/><div><span className={motion.skeletonTitle}/><span className={motion.skeletonHint}/></div><span className={motion.skeletonAction}/></div>)}</div>}</section>;
 return <section className={styles.section}>
 <div className={styles.pageHeader}><h2 className={styles.sectionTitle}>Multi-factor authentication (MFA)</h2><p className={styles.pageSubtitle}>Add a second verification step to protect your account and clusters.</p></div>
 <div className={styles.card}>
 {[{id:'email',title:'Email verification code',description:'Receive a six-digit code at your verified email address when signing in.',icon:EnvelopeSimple,enabled:state?.emailEnabled,button:''}, {id:'totp',title:'Authenticator app (TOTP)',description:'Scan a QR code using Google Authenticator, Authy, or 1Password.',icon:DeviceMobile,enabled:state?.enabled,button:state?.enabled?'Disable authenticator':'Enable authenticator'}, {id:'passkey',title:'Passkeys & hardware keys',description:`Use Touch ID, Face ID, or a FIDO2 key (${state?.passkeys.length??0} registered).`,icon:Key,enabled:!!state?.passkeys.length,button:'Add passkey'}, {id:'recovery',title:'Recovery codes',description:hasFactor?'One-use backup codes. Generating new codes replaces all previous codes.':'Enable an MFA method to create backup recovery codes.',icon:Password,enabled:hasFactor,button:'Manage codes'}].map(row=><div key={row.id} className={styles.mfaRow}><div className={styles.mfaLeft}><div className={styles.connectionIcon}><row.icon size={18}/></div><div className={styles.fieldMeta}><span className={styles.fieldLabel}>{row.title} <span className={row.enabled?styles.connectedBadge:styles.warningBadge}>{row.enabled?'Enabled':'Not configured'}</span></span><p className={styles.fieldHint}>{row.description}</p></div></div>{row.id==='email'?<button type="button" role="switch" aria-checked={state?.emailEnabled??false} aria-label="Email MFA" className={motion.switch} disabled={!state} onClick={()=>show('email')}><span/></button>:<button className={row.enabled?styles.secondaryBtn:styles.primaryBtn} disabled={!state} onClick={()=>show(row.id)}>{row.button}</button>}</div>)}
 </div>
 {!!state?.passkeys.length&&<div className={motion.keys}>{state.passkeys.map((key,index)=><p key={key.id}>Passkey {index+1} · {new Date(key.created_at).toLocaleDateString()} <button type="button" className="button" onClick={()=>{show('remove');setSelectedKey(key.id);}}>Remove</button></p>)}</div>}
 <p className={styles.fieldHint} style={{marginTop:12}}>{state && <>You’ll be signed out after {state.idleMinutes} minutes of inactivity. </>}Verify MFA within five minutes before deleting a cluster or database, saving database credentials, changing production keys, promoting a replica or restoring a backup. Disabling an MFA method also requires your password. <button type="button" disabled={!hasFactor} onClick={()=>show('reauth')}>Verify MFA</button></p>
 <label className={styles.fieldHint}><input type="checkbox" checked={state?.requireDestructive??false} disabled/> Also require recent MFA for other destructive actions <button type="button" disabled={!hasFactor} onClick={()=>show('reauth')}>Manage policy</button></label>
 {!open&&message&&<p role="status">{message}</p>}
 <dialog ref={dialog} className={`${motion.dialog} ${closing?motion.closing:''}`} aria-labelledby={title} onCancel={event=>{event.preventDefault();if(!busy)setClosing(true);}}>
 <h2 id={title}>{headings[mode]}</h2>
 <form key={stage} className={motion.step} onSubmit={event=>{event.preventDefault();void run(submit);}}>
 {stage==='starting'&&<p role="status">{busy?'Preparing verification…':'Could not start setup. Close this dialog and try again.'}</p>}
 {stage==='password'&&<><p>Confirm your current password to disable this security method.{mode==='totp'&&!state?.enabled?' Next, scan your personal QR code.':mode==='passkey'?' Next, your device will ask you to create a passkey.':mode==='email'?' Next, we will send a six-digit confirmation code to your email.':''}</p><label>Current password<input ref={input} required type="password" autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)} disabled={busy}/></label></>}
 {stage==='verify'&&<><p>{emailSent?'Enter the six-digit code sent to your email.':'Verify an existing MFA method before changing security settings. Enter an authenticator or recovery code, or request an email code.'}</p>{useRecovery?<label>Recovery code<input ref={input} required autoComplete="off" value={code} maxLength={64} onChange={event=>setCode(event.target.value)} disabled={busy}/></label>:<VerificationCodeFields label={emailSent?'Email verification code':'Authenticator code'} value={code} onChange={setCode} disabled={busy} onComplete={value=>void run(()=>submit(value))}/>}<button type="button" className={motion.textButton} disabled={busy} onClick={()=>{setUseRecovery(value=>!value);setCode('');}}>{useRecovery?'Use a six-digit code':'Use a recovery code'}</button>{state?.emailEnabled&&<button type="button" className="button" disabled={busy||cooldown>0} onClick={()=>void run(async()=>{await request('email-reauth');setEmailSent(true);setUseRecovery(false);setCode('');setCooldown(60);})}>{cooldown>0?`Resend in ${cooldown}s`:'Email me a code'}</button>}{!!state?.passkeys.length&&<button type="button" className="button" disabled={busy} onClick={()=>void run(async()=>{
   const options=await request('reauth-passkey-options');
   const credential=await startAuthentication({optionsJSON:options});
   await request('reauth-passkey',{credential});
   setCode('');await refresh();
   if(mode==='reauth'){setStage('complete');setMessage('Your identity is verified for five minutes.');}
   else await begin();
 })}>Verify with a passkey</button>}</>}
 {stage==='email'&&<><p>We sent a six-digit code to your account email. Enter it to {state?.emailEnabled?'disable':'enable'} email MFA. The code expires in five minutes.</p><VerificationCodeFields label="Email confirmation code" value={code} onChange={setCode} disabled={busy} onComplete={value=>void run(()=>submit(value))}/><button type="button" className="button" disabled={busy||cooldown>0} onClick={()=>void run(async()=>{await request(state?.emailEnabled?'email-disable-start':'email-start');setCooldown(60);})}>{cooldown>0?`Resend in ${cooldown}s`:'Resend code'}</button></>}
 {stage==='qr'&&setup&&<><p>In Google Authenticator, tap +, choose Scan a QR code, then scan this code. Enter the six-digit code from the app to finish.</p><div className={motion.qr}><Image src={setup.qr} alt="Scan this QR code in Google Authenticator" width={220} height={220} unoptimized/></div><details><summary>Cannot scan? Enter a setup key</summary><code>{setup.secret}</code></details><VerificationCodeFields label="Code from Google Authenticator" value={code} onChange={setCode} disabled={busy} onComplete={value=>void run(()=>submit(value))}/></>}
 {stage==='unavailable'&&<p>Recovery codes are backups for an enabled MFA method. Enable email MFA, Google Authenticator, or a passkey first, then return here to generate your codes.</p>}
 {stage==='complete'&&codes.length>0&&<div><p>Save these one-use recovery codes now. They will not be shown again. Previous recovery codes no longer work.</p><pre className={motion.codes}>{codes.join('\n')}</pre><button type="button" className="button" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(codes.join('\n'));setMessage('Recovery codes copied.');})}>Copy codes</button></div>}
 {stage!=='starting'&&stage!=='complete'&&stage!=='unavailable'&&<button type="submit" className="button button-primary" disabled={busy}>{busy?'Please wait…':stage==='password'?'Continue':stage==='verify'?'Verify and continue':stage==='qr'?'Enable authenticator':state?.emailEnabled?'Confirm and disable':'Confirm and enable'}</button>}
 </form>
 {mode==='reauth'&&stage==='complete'&&<div className={motion.step}><label>Current password (required to disable this policy)<input type="password" autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)}/></label><label><input type="checkbox" checked={state?.requireDestructive??false} disabled={busy} onChange={event=>void run(async()=>{await request('policy',{enabled:event.target.checked});await refresh();setMessage('Policy updated.');})}/> Also require recent MFA for other destructive actions</label></div>}
 {message&&<p role="status">{message}</p>}
 <footer><button type="button" className="button" disabled={busy} onClick={()=>setClosing(true)}>{stage==='complete'||stage==='unavailable'?'Done':'Cancel'}</button></footer>
 </dialog>
 </section>;
}
