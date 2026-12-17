"use client";

import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Eye, EyeSlash, Key, ShieldCheck } from "@phosphor-icons/react";
import PhilippinesNetwork from "./philippines-network";
import DatabaseNetwork from "./database-network";
import LegalPanel, { type LegalDocument } from "./legal-panel";
import Brand from "@/components/brand/polybase-brand";
import { useSiteActions } from "@/components/site/site-shell";
import styles from "./login-page.module.css";

export default function LoginPage({ register = false }: { register?: boolean }) {
  const { open } = useSiteActions();
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [legal, setLegal] = useState<LegalDocument | null>(null);
  const legalTrigger = useRef<HTMLButtonElement | null>(null);

  function showLegal(document: LegalDocument, trigger: HTMLButtonElement) {
    legalTrigger.current = trigger;
    setLegal(document);
  }

  function closeLegal() {
    setLegal(null);
    legalTrigger.current?.focus();
  }

  function preview(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
  }

  function switchMode(next: typeof mode) {
    setMode(next);
    setVisible(false);
  }

  return (
    <main className={`${styles.page} ${register ? styles.register : ""}`}>
      <section className={styles.left}>
        <div className={styles.top}><Brand /><button onClick={() => open("docs")}>Docs</button></div>
        <div className={styles.formWrap}>
          <div className={styles.heading}>
            <h1>{register ? "Create your workspace" : mode === "reset" ? "Reset your password" : "Welcome back"}</h1>
            <p>{register ? "Start connecting databases and modeling topologies for free." : mode === "reset" ? "Enter the email associated with your account." : "Sign in to your Pollybase control plane."}</p>
          </div>
          {mode !== "reset" && <>
            <div className={`${styles.sso} ${register ? styles.registerSso : ""}`}>
              <button className="button" onClick={() => preview()}><Image src="/providers/github.svg" alt="" width={18} height={18} />{register ? "GitHub" : "Continue with GitHub"}</button>
              <button className="button" onClick={() => preview()}><Key size={18} />{register ? "SAML SSO" : "Continue with SAML SSO"}</button>
            </div>
            <div className={styles.divider}><span />or<span /></div>
          </>}
          <form key={mode} onSubmit={preview}>
            {register && <><label htmlFor="register-name">Full name</label><input id="register-name" autoComplete="name" placeholder="Alex Morgan" maxLength={100} required /></>}
            <label htmlFor="login-email">{register ? "Work email" : "Email"}</label>
            <input id="login-email" type="email" autoComplete="email" placeholder="you@company.com" inputMode="email" maxLength={254} required />
            {register && <><label htmlFor="register-workspace">Workspace slug</label><input id="register-workspace" className={styles.slug} placeholder="acme-prod-infra" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Use lowercase letters and numbers separated by hyphens" maxLength={63} required /></>}
            {mode !== "reset" && <>
              <div className={styles.passwordLabel}><label htmlFor="login-password">Password</label>{!register && mode === "login" && <button type="button" onClick={() => switchMode("reset")}>Forgot password?</button>}</div>
              <div className={styles.password}>
                <input id="login-password" type={visible ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} placeholder={register ? "Minimum 12 characters" : "Enter your password"} minLength={register ? 12 : undefined} maxLength={128} required />
                <button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
              </div>
            </>}
            {register && <label className={styles.terms}><input type="checkbox" required /><span>I’ve read the <button type="button" aria-controls="auth-legal-panel" onClick={event => showLegal("terms", event.currentTarget)}>Terms and Agreements</button> and <button type="button" aria-controls="auth-legal-panel" onClick={event => showLegal("privacy", event.currentTarget)}>Privacy Policy</button>.</span></label>}
            <button className="button button-primary" type="submit">{register ? "Create workspace" : mode === "reset" ? "Send reset link" : "Sign in"}</button>
          </form>
          <p className={styles.signup}>{register ? <>Already have an account? <Link href="/login">Sign in</Link></> : mode === "login" ? <>Don’t have an account? <Link href="/register">Sign up</Link></> : <button onClick={() => switchMode("login")}>Back to sign in</button>}</p>
        </div>
        <div className={styles.bottom}><span><ShieldCheck size={14} />{register ? "Developer tier · Free up to 2 nodes" : "Your infrastructure. Your control."}</span>{register && <button onClick={event => showLegal("terms", event.currentTarget)}>Terms</button>}</div>
      </section>
      <aside className={`${styles.mapCanvas} ${legal ? styles.legalOpen : ""}`} aria-label={legal ? "Legal document" : register ? "Connected database star topology" : "Philippines database network"}>
        {legal ? <LegalPanel document={legal} onChange={setLegal} onClose={closeLegal} /> : register ? <DatabaseNetwork /> : <PhilippinesNetwork />}
      </aside>
    </main>
  );
}
