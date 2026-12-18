"use client";

import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeSlash, Key, ShieldCheck } from "@phosphor-icons/react";
import PhilippinesNetwork from "./philippines-network";
import DatabaseNetwork from "./database-network";
import LegalPanel, { type LegalDocument } from "./legal-panel";
import Brand from "@/components/brand/polybase-brand";
import { useSiteActions } from "@/components/site/site-shell";
import styles from "./login-page.module.css";

export default function LoginPage({ register = false }: { register?: boolean }) {
  const { open } = useSiteActions();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [legal, setLegal] = useState<LegalDocument | null>(null);
  const legalTrigger = useRef<HTMLButtonElement | null>(null);

  function showLegal(document: LegalDocument, trigger: HTMLButtonElement) {
    legalTrigger.current = trigger;
    setLegal(document);
  }

  function closeLegal() {
    setLegal(null);
    legalTrigger.current?.focus({ preventScroll: true });
  }

  function preview(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    router.push("/dashboard/demo-user/cluster");
  }

  return (
    <main className={`${styles.page} ${register ? styles.register : ""}`}>
      <section className={styles.left}>
        <div className={styles.top}><Brand /><button onClick={() => open("docs")}>Docs</button></div>
        <div className={styles.formWrap}>
          <div className={styles.heading}>
            <h1>{register ? "Start building with Pollybase" : "Welcome back"}</h1>
            <p>{register ? "Start connecting databases and modeling topologies for free." : "Sign in to your Pollybase control plane."}</p>
          </div>
          <>
            <div className={`${styles.sso} ${register ? styles.registerSso : ""}`}>
              <button className="button" onClick={() => preview()}><Image src="/providers/github.svg" alt="" width={18} height={18} />{register ? "GitHub" : "Continue with GitHub"}</button>
              <button className="button" onClick={() => preview()}><Key size={18} />{register ? "SAML SSO" : "Continue with SAML SSO"}</button>
            </div>
            <div className={styles.divider}><span />or<span /></div>
          </>
          <form onSubmit={preview}>
            {register && <><label htmlFor="register-name">Full name</label><input id="register-name" autoComplete="name" placeholder="Alex Morgan" maxLength={100} required /></>}
            <label htmlFor="login-email">{register ? "Work email" : "Email"}</label>
            <input id="login-email" type="email" autoComplete="email" placeholder="you@company.com" inputMode="email" maxLength={254} required />
            {register && <><label htmlFor="register-workspace">Workspace slug</label><input id="register-workspace" className={styles.slug} placeholder="acme-prod-infra" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Use lowercase letters and numbers separated by hyphens" maxLength={63} required /></>}
            <>
              <div className={styles.passwordLabel}><label htmlFor="login-password">Password</label>{!register && <Link href="/authenticate/forgot-password">Forgot password?</Link>}</div>
              <div className={styles.password}>
                <input id="login-password" type={visible ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} placeholder={register ? "Minimum 12 characters" : "Enter your password"} minLength={register ? 12 : undefined} maxLength={128} required />
                <button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
              </div>
            </>
            <button className="button button-primary" type="submit">{register ? "Sign up" : "Sign in"}</button>
          </form>
          <p className={styles.signup}>{register ? <>Already have an account? <Link href="/authenticate/login">Sign in</Link></> : <>Don’t have an account? <Link href="/authenticate/register">Sign up</Link></>}</p>
          <p className={styles.consent}>By continuing, you agree to Pollybase’s <button type="button" onClick={event => showLegal("terms", event.currentTarget)}>Terms and Agreements</button> and <button type="button" onClick={event => showLegal("privacy", event.currentTarget)}>Privacy Policy</button>.</p>
        </div>
        <div className={styles.bottom}><span><ShieldCheck size={14} />{register ? "Developer tier · Free up to 2 nodes" : "Your infrastructure. Your control."}</span>{register && <button onClick={event => showLegal("terms", event.currentTarget)}>Terms</button>}</div>
      </section>
      <aside className={`${styles.mapCanvas} ${legal ? styles.legalOpen : ""}`} aria-label={legal ? "Legal document" : register ? "Connected database star topology" : "Philippines database network"}>
        {legal ? <LegalPanel document={legal} onChange={setLegal} onClose={closeLegal} /> : register ? <DatabaseNetwork /> : <PhilippinesNetwork />}
      </aside>
    </main>
  );
}
