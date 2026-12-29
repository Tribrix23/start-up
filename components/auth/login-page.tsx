"use client";

import { ViewTransition, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import LoginFactor from "./login-factor";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeSlash, ShieldCheck } from "@phosphor-icons/react";
import PhilippinesNetwork from "./philippines-network";
import DatabaseNetwork from "./database-network";
import EmailVerification from "./email-verification";
import LegalPanel, { type LegalDocument } from "./legal-panel";
import Brand from "@/components/brand/polybase-brand";
import { useSiteActions } from "@/components/site/site-shell";
import { meetsPasswordPolicy, minimumPasswordLength, passwordStrength, passwordStrengthLabels } from "@/lib/auth/password-policy";
import { readAuthResponse } from "@/lib/auth/client-response";
import styles from "./login-page.module.css";

type GithubFactor={email:string;emailEnabled:boolean;emailSent:boolean;authenticatorEnabled:boolean;passkeyEnabled:boolean;recoveryEnabled:boolean};

export default function LoginPage({ register = false,returnTo,githubFactor,initialMessage="" }: { register?: boolean;returnTo?:string;githubFactor?:GithubFactor;initialMessage?:string }) {
  const { open } = useSiteActions();
  const [factorPending,setFactorPending]=useState(!!githubFactor);
  const [factorLeaving,setFactorLeaving]=useState(false);
  useEffect(()=>{if(!factorLeaving)return;const timer=window.setTimeout(()=>{setFactorLeaving(false);setFactorPending(true);},280);return()=>window.clearTimeout(timer);},[factorLeaving]);
  const [factorInfo,setFactorInfo]=useState(githubFactor??{email:'',emailEnabled:false,emailSent:false,authenticatorEnabled:false,passkeyEnabled:false,recoveryEnabled:false});
  const [visible, setVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const [verificationFirstName, setVerificationFirstName] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(initialMessage);
  const [githubBusy,setGithubBusy]=useState(false);
  const [googleBusy,setGoogleBusy]=useState(false);
  const [emailConflict, setEmailConflict] = useState(false);
  const [emailShaking, setEmailShaking] = useState(false);
  const [retrySeconds, setRetrySeconds] = useState(0);
  useEffect(() => {
    if (retrySeconds <= 0) return;
    const timer = window.setTimeout(() => setRetrySeconds(current => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [retrySeconds]);
  const passwordInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const confirmPasswordInput = useRef<HTMLInputElement>(null);
  const option = useSearchParams().get("option");
  const legal = option === "terms" ? "terms" : option === "policy" ? "privacy" : null;
  const legalTrigger = useRef<HTMLButtonElement | null>(null);
  const strength = passwordStrength(password);
  const passwordAllowed = meetsPasswordPolicy(password);
  const passwordsMatch = password === confirmation;

  function setLegal(document: LegalDocument | null) {
    const url = new URL(window.location.href);
    if (document === null) url.searchParams.delete("option");
    else url.searchParams.set("option", document === "privacy" ? "policy" : "terms");
    if (url.href !== window.location.href) window.history.pushState(null, "", url.href);
  }

  function showLegal(document: LegalDocument, trigger: HTMLButtonElement) {
    legalTrigger.current = trigger;
    setLegal(document);
  }

  function closeLegal() {
    setLegal(null);
    legalTrigger.current?.focus({ preventScroll: true });
  }

  function validatePasswords() {
    const confirmationInput = confirmPasswordInput.current;
    const passwordValue = passwordInput.current?.value ?? "";
    const confirmationValue = confirmationInput?.value ?? "";
    setPassword(passwordValue);
    setConfirmation(confirmationValue);
    if (register && passwordInput.current) {
      passwordInput.current.setCustomValidity(passwordValue && !meetsPasswordPolicy(passwordValue) ? "Use at least 8 characters and reach Good password strength or higher." : "");
    }
    if (register && confirmationInput) {
      confirmationInput.setCustomValidity(confirmationValue && confirmationValue !== passwordValue ? "Passwords do not match." : "");
    }
  }

  async function signInGithub(){
    if(githubBusy||googleBusy||sending)return;setGithubBusy(true);setSendError('');
    try{
      const response=await fetch('/api/auth/github',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({intent:register?'register':'login',returnTo}),signal:AbortSignal.timeout(15000)});
      const result=await readAuthResponse(response,'Could not connect to GitHub.');if(!response.ok)throw Error(result.error||'Could not connect to GitHub.');
      const destination=result.redirect??result.url;
      if(!destination)throw Error('GitHub did not return a sign-in destination. Please try again.');
      window.location.assign(destination);
    }catch(error){setSendError((error as Error).message);setGithubBusy(false)}
  }

  async function signInGoogle(){
    if(googleBusy||githubBusy||sending)return;
    setGoogleBusy(true);setSendError('');
    try{
      const response=await fetch('/api/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({intent:register?'register':'login',returnTo}),signal:AbortSignal.timeout(15000)});
      const result=await readAuthResponse(response,'Could not start Google sign-in.');
      if(!response.ok)throw Error(result.error||'Could not start Google sign-in.');
      const destination=result.redirect??result.url;
      if(!destination)throw Error('Google did not return a sign-in destination. Please try again.');
      window.location.assign(destination);
    }catch(error){setSendError(error instanceof Error?error.message:'Could not start Google sign-in.');setGoogleBusy(false);}
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    if (!event) return;
    event.preventDefault();
    if(factorPending||factorLeaving)return;
    if (register) validatePasswords();
    if (!event.currentTarget.reportValidity() || sending || googleBusy || githubBusy || retrySeconds > 0) return;
    const form = event.currentTarget;
    const email = (form.elements.namedItem("email") as HTMLInputElement).value.trim();
    const password = passwordInput.current!.value;
    const firstName = register ? (form.elements.namedItem("firstName") as HTMLInputElement).value.trim() : "";
    const lastName = register ? (form.elements.namedItem("lastName") as HTMLInputElement).value.trim() : "";
    setSending(true); setSendError(""); setEmailConflict(false); setEmailShaking(false);
    try {
      const response = await fetch(register ? "/api/auth/email/send" : "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(register ? { email, firstName, lastName, password } : { email, password,returnTo }) });
      const result = await readAuthResponse(response,"Unable to continue. Please try again.");
      if (!response.ok && typeof result.retryAfter === "number") setRetrySeconds(result.retryAfter);
      if (register && response.status === 409) {
        setEmailConflict(true); setEmailShaking(true);
        window.requestAnimationFrame(() => emailInput.current?.focus({ preventScroll: true }));
      }
      if (!response.ok) throw new Error(result.error || "Unable to continue. Please try again.");
      if(result.mfaRequired){setFactorInfo({email,emailEnabled:!!result.emailEnabled,emailSent:!!result.emailSent,authenticatorEnabled:!!result.authenticatorEnabled,passkeyEnabled:!!result.passkeyEnabled,recoveryEnabled:!!result.recoveryEnabled});setFactorLeaving(true);return;}
      if (register) {
        setVerificationEmail(email);
        setVerificationFirstName(firstName);
        setLeaving(true);
        passwordInput.current!.value = "";
        if (confirmPasswordInput.current) confirmPasswordInput.current.value = "";
        setPassword(""); setConfirmation("");
      } else {
        if(!result.redirect)throw Error('Sign-in did not return a destination. Please try again.');
        window.location.replace(result.redirect);
      }
    } catch (error) { setSendError(error instanceof Error ? error.message : "Unable to continue. Please try again."); }
    finally { setSending(false); }
  }

  return (
    <main className={`${styles.page} ${register ? styles.register : styles.signIn}`}>
      <section className={styles.left}>
        <div className={styles.top}><ViewTransition name="auth-brand" default="none" share={{ "auth-entry": "auth-entry-morph", default: "none" }}><Brand /></ViewTransition><button onClick={() => open("docs")}>Docs</button></div>
        <div className={styles.formWrap}>
          <ViewTransition name="auth-form" default="none" share={{ "auth-switch": "auth-form-morph", "auth-entry": "auth-entry-morph", default: "none" }} enter={{ "auth-entry": "auth-entry-morph", default: "none" }}>
          <div className={`${styles.signupDetails} ${leaving || factorLeaving ? styles.signupLeaving : verificationEmail ? styles.signupHidden : ""}`} inert={!!verificationEmail} aria-hidden={!!verificationEmail} onAnimationEnd={event => { if (event.target === event.currentTarget) { if(leaving)setLeaving(false);if(factorLeaving){setFactorLeaving(false);setFactorPending(true);} } }}>
          {factorPending ? <LoginFactor {...factorInfo} returnTo={returnTo}/> : <>
          <div className={styles.heading}>
            {!register && <span className={styles.signInEyebrow}>YOUR POLLYBASE ACCOUNT</span>}
            <h1>{register ? "Start building with Pollybase" : "Welcome back"}</h1>
            <p>{register ? "Start connecting databases and modeling topologies for free." : "Sign in to your Pollybase control plane."}</p>
          </div>
          <>
            <div className={`${styles.sso} ${register ? styles.registerSso : ""}`}>
              <button type="button" className="button" disabled={githubBusy||googleBusy||sending} onClick={()=>void signInGithub()}><Image src="/providers/github.svg" alt="" width={18} height={18} />{githubBusy?"Connecting to GitHub…":register?"GitHub":"Continue with GitHub"}</button>
              <button type="button" className="button" disabled={googleBusy||githubBusy||sending} onClick={() => void signInGoogle()}><Image src="/providers/google.svg" alt="" width={18} height={18} />{googleBusy ? "Connecting to Google…" : register ? "Google" : "Continue with Google"}</button>
            </div>
            <div className={styles.divider}><span />or<span /></div>
          </>
          <form onSubmit={submit} aria-busy={sending||githubBusy||googleBusy} inert={sending||githubBusy||googleBusy}>
            {register && <div className={styles.nameFields}>
              <div><label htmlFor="register-first-name">First name</label><input id="register-first-name" name="firstName" autoComplete="given-name" placeholder="Alex" maxLength={100} required /></div>
              <div><label htmlFor="register-last-name">Last name</label><input id="register-last-name" name="lastName" autoComplete="family-name" placeholder="Morgan" maxLength={100} required /></div>
            </div>}
            <label htmlFor="login-email">Email</label>
            <input ref={emailInput} id="login-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" inputMode="email" maxLength={254} required className={`${emailConflict ? styles.emailConflict : ""} ${emailShaking ? styles.emailShake : ""}`} aria-invalid={emailConflict || undefined} aria-describedby={emailConflict ? "signup-error" : undefined} onInput={() => { if (emailConflict) { setEmailConflict(false); setEmailShaking(false); setSendError(""); } }} onAnimationEnd={() => setEmailShaking(false)} />
            <>
              <div className={styles.passwordLabel}><label htmlFor="login-password">Password</label>{!register && <Link href="/authenticate/forgot-password">Forgot password?</Link>}</div>
              <div className={styles.password}>
                <input ref={passwordInput} id="login-password" name="password" type={visible ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} placeholder={register ? "Minimum 8 characters" : "Enter your password"} minLength={register ? minimumPasswordLength : undefined} maxLength={128} onInput={validatePasswords} aria-invalid={register && password ? !passwordAllowed : undefined} aria-describedby={register ? "register-password-strength" : undefined} required />
                <button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
              </div>
              {register && <div className={styles.passwordFeedback}>
                <div className={styles.strengthMeter} role="meter" aria-label="Estimated password strength" aria-valuemin={0} aria-valuemax={4} aria-valuenow={strength} aria-valuetext={passwordStrengthLabels[strength] || "No password entered"} data-strength={strength}>
                  {[1, 2, 3, 4].map(level => <span key={level} data-active={level <= strength} />)}
                </div>
                <p id="register-password-strength" aria-live="polite">{password ? `Estimated strength: ${passwordStrengthLabels[strength]}. ` : ""}{passwordAllowed ? "Meets the minimum password requirements." : "Use at least 8 characters and reach Good strength. Add varied characters or use a longer password."}</p>
              </div>}
            </>
            {register && <>
              <div className={styles.passwordLabel}><label htmlFor="register-confirm-password">Confirm password</label></div>
              <div className={styles.password}>
                <input ref={confirmPasswordInput} id="register-confirm-password" name="confirmPassword" type={confirmVisible ? "text" : "password"} autoComplete="new-password" placeholder="Re-enter your password" minLength={minimumPasswordLength} maxLength={128} onInput={validatePasswords} aria-invalid={confirmation ? !passwordsMatch : undefined} aria-describedby="register-password-match" required />
                <button type="button" aria-label={confirmVisible ? "Hide confirm password" : "Show confirm password"} aria-pressed={confirmVisible} onClick={() => setConfirmVisible(!confirmVisible)}>{confirmVisible ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
              </div>
              <p id="register-password-match" className={`${styles.matchFeedback} ${confirmation ? passwordsMatch ? styles.matchSuccess : styles.matchError : ""}`} aria-live="polite">{confirmation ? passwordsMatch ? "Passwords match." : "Passwords do not match." : "Re-enter your password to confirm."}</p>
            </>}
            <button className="button button-primary" type="submit" disabled={sending || retrySeconds > 0 || (register && (!passwordAllowed || !passwordsMatch))}>{retrySeconds > 0 ? `Try again in ${Math.floor(retrySeconds / 60)}:${String(retrySeconds % 60).padStart(2, "0")}` : sending ? register ? "Sending verification email…" : "Signing in…" : factorPending ? "Verify and sign in" : register ? "Sign up" : "Sign in"}</button>
            {sendError && <p id="signup-error" className={`${styles.matchFeedback} ${styles.matchError}`} role="alert">{sendError}</p>}
          </form>
          <p className={styles.signup}>{register ? <>Already have an account? <Link href={"/authenticate/login"+(returnTo?"?next="+encodeURIComponent(returnTo):"")} scroll={false} transitionTypes={["auth-switch"]}>Sign in</Link></> : <>Don’t have an account? <Link href={"/authenticate/register"+(returnTo?"?next="+encodeURIComponent(returnTo):"")} scroll={false} transitionTypes={["auth-switch"]}>Sign up</Link></>}</p>
          <p className={styles.consent}>By continuing, you agree to Pollybase’s <button type="button" onClick={event => showLegal("terms", event.currentTarget)}>Terms and Agreements</button> and <button type="button" onClick={event => showLegal("privacy", event.currentTarget)}>Privacy Policy</button>.</p>
          </>}
          </div>
          </ViewTransition>
          {!!verificationEmail && !leaving && <div className={styles.verificationSlot}><EmailVerification email={verificationEmail} firstName={verificationFirstName} onBack={() => { setVerificationEmail(""); window.requestAnimationFrame(() => emailInput.current?.focus({ preventScroll: true })); }} /></div>}
        </div>
        <div className={styles.bottom}><span><ShieldCheck size={14} />{register ? "Developer tier · Free up to 2 nodes" : "Your infrastructure. Your control."}</span>{register && <button onClick={event => showLegal("terms", event.currentTarget)}>Terms</button>}</div>
      </section>
      <ViewTransition name="auth-illustration" default="none" share={{ "auth-switch": "auth-illustration-morph", "auth-entry": "auth-entry-morph", default: "none" }} enter={{ "auth-entry": "auth-entry-morph", default: "none" }}>
      <aside className={`${styles.mapCanvas} ${legal ? styles.legalOpen : ""}`} aria-label={legal ? "Legal document" : register ? "Connected database star topology" : "Japan and Philippines database network"}>
        {legal ? <LegalPanel document={legal} onChange={setLegal} onClose={closeLegal} /> : register ? <DatabaseNetwork /> : <PhilippinesNetwork />}
      </aside>
      </ViewTransition>
    </main>
  );
}
