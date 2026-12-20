"use client";

import { useEffect, useRef, useState, type FormEvent, type ClipboardEvent } from "react";
import Link from "next/link";
import { CheckCircle, Eye, EyeSlash } from "@phosphor-icons/react";
import Brand from "@/components/brand/polybase-brand";
import { meetsPasswordPolicy, passwordStrength, passwordStrengthLabels } from "@/lib/auth/password-policy";
import styles from "./forgot-password-page.module.css";

export default function ForgotPasswordPage() {
  const [stage, setStage] = useState<"email" | "reset" | "complete">("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [visible, setVisible] = useState([false, false]);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [nextStage, setNextStage] = useState<typeof stage | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const emailInput = useRef<HTMLInputElement>(null);
  const confirmInput = useRef<HTMLInputElement>(null);
  const previousStage = useRef(stage);

  useEffect(() => {
    if (previousStage.current !== stage) {
      heading.current?.focus({ preventScroll: true });
      previousStage.current = stage;
    }
  }, [stage]);

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function requestCode(address: string) {
    if (busy) return false;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/password-reset/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: address }) });
      const result = await response.json();
      if (!response.ok) { if (typeof result.retryAfter === "number") setCooldown(result.retryAfter); throw new Error(result.error || "Could not request a reset code."); }
      setCooldown(60);
      return true;
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not request a reset code. Try again."); return false; }
    finally { setBusy(false); }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = emailInput.current!.value.trim();
    if (await requestCode(address)) { setEmail(address); setNextStage("reset"); }
  }

  function fillCode(value: string, start: number) {
    const numbers = value.replace(/\D/g, "").slice(0, 6 - start);
    setDigits(current => {
      const next = [...current];
      if (!numbers) next[start] = "";
      else [...numbers].forEach((digit, offset) => { next[start + offset] = digit; });
      return next;
    });
    if (numbers) inputs.current[Math.min(5, start + numbers.length)]?.focus();
  }

  function pasteCode(event: ClipboardEvent<HTMLInputElement>, index: number) {
    event.preventDefault();
    fillCode(event.clipboardData.getData("text"), index);
  }

  async function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const password = (form.elements.namedItem("new-password") as HTMLInputElement).value;
    const confirmation = confirmInput.current!.value;
    if (password !== confirmation) {
      setError("Passwords do not match.");
      confirmInput.current?.focus();
      return;
    }
    if (!meetsPasswordPolicy(password)) { setError("Use at least 8 characters and Good password strength or higher."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/password-reset/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: digits.join(""), password, confirmation }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not reset your password.");
      form.reset(); setPassword(""); setConfirmation(""); setDigits(Array(6).fill("")); setVisible([false, false]); setNextStage("complete");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not reset your password. Try again."); }
    finally { setBusy(false); }
  }

  function changeEmail() {
    setNextStage("email");
    setDigits(Array(6).fill(""));
    setVisible([false, false]);
    setError("");
    setResent(false);
    setCooldown(0);
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}><Brand /></header>
      <main className={styles.main}>
        <div className={`${styles.content} ${nextStage ? styles.leaving : ""}`} inert={!!nextStage} onAnimationEnd={event => { if (event.target === event.currentTarget && nextStage) { setStage(nextStage); setNextStage(null); } }}>
          <div className={styles.heading}>
            <h1 tabIndex={-1} ref={heading}>{stage === "email" ? "Forgot your password?" : stage === "reset" ? "Check your email" : "Password updated"}</h1>
            <p>{stage === "email" ? "Enter your email and we’ll send you a code to reset the password." : stage === "reset" ? <>If an account exists for <strong>{email}</strong>, you’ll receive a six-digit code. Enter it below and set a new password.</> : "Your password is updated and previous sessions have been signed out."}</p>
          </div>
          {error && <p className={styles.error} role="alert">{error}</p>}

          {stage === "email" && <>
            <form className={styles.emailForm} onSubmit={submitEmail} aria-busy={busy} inert={busy}>
              <div className={styles.field}>
                <label htmlFor="reset-email">Email</label>
                <input id="reset-email" ref={emailInput} type="email" inputMode="email" autoComplete="email" placeholder="alex@acme-infra.io" defaultValue={email} maxLength={254} required />
              </div>
              <hr />
              <button className={styles.primary} type="submit" disabled={busy || cooldown > 0}>{busy ? "Sending…" : cooldown > 0 ? `Try again in ${cooldown}s` : "Send reset code"}</button>
            </form>
            <p className={styles.links}>Already have an account? <Link href="/authenticate/login">Sign in</Link></p>
          </>}

          {stage === "reset" && <>
            <form className={styles.resetForm} onSubmit={submitReset} aria-busy={busy} inert={busy}>
              <div className={styles.field}>
                <div className={styles.codeLabel}>
                  <label htmlFor="reset-code-1">Reset code</label>
                  <button type="button" disabled={busy || cooldown > 0} onClick={async () => { if (await requestCode(email)) { setResent(true); setDigits(Array(6).fill("")); } }}>{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}</button>
                </div>
                <div className={styles.code}>
                  {digits.map((digit, index) => <input key={index} id={`reset-code-${index + 1}`} ref={element => { inputs.current[index] = element; }} value={digit} type="text" inputMode="numeric" pattern="[0-9]" autoComplete={index === 0 ? "one-time-code" : "off"} aria-label={`Digit ${index + 1}`} maxLength={6} required onPaste={event => pasteCode(event, index)} onChange={event => fillCode(event.target.value, index)} onFocus={event => event.currentTarget.select()} onKeyDown={event => {
                    if (event.key === "Backspace" && !digits[index] && index > 0) inputs.current[index - 1]?.focus();
                    if (event.key === "ArrowLeft" && index > 0) { event.preventDefault(); inputs.current[index - 1]?.focus(); }
                    if (event.key === "ArrowRight" && index < 5) { event.preventDefault(); inputs.current[index + 1]?.focus(); }
                  }} />)}
                </div>
                <span className={styles.status} role="status">{resent ? "Code resent." : ""}</span>
              </div>
              {["New password", "Confirm new password"].map((label, index) => <div className={styles.field} key={label}>
                <label htmlFor={index === 0 ? "new-password" : "confirm-password"}>{label}</label>
                <div className={styles.password}>
                  <input id={index === 0 ? "new-password" : "confirm-password"} name={index === 0 ? "new-password" : undefined} ref={index === 1 ? confirmInput : undefined} value={index === 0 ? password : confirmation} disabled={busy} type={visible[index] ? "text" : "password"} autoComplete="new-password" placeholder="Minimum 8 characters" minLength={8} maxLength={128} required aria-describedby={index === 0 ? "password-help" : "password-match"} aria-invalid={index === 1 && confirmation ? password !== confirmation : undefined} onChange={event => { if (index === 0) setPassword(event.target.value); else setConfirmation(event.target.value); if (error) setError(""); }} />
                  <button type="button" aria-label={`${visible[index] ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible[index]} onClick={() => setVisible(current => current.map((value, position) => position === index ? !value : value))}>{visible[index] ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
                </div>
                {index === 0 && <span id="password-help" className={styles.help} aria-live="polite">{password ? `Estimated strength: ${passwordStrengthLabels[passwordStrength(password)]}. ` : ""}Minimum 8 characters and Good strength.</span>}
                {index === 1 && <span id="password-match" className={styles.help} aria-live="polite">{confirmation ? password === confirmation ? "Passwords match." : "Passwords do not match." : "Re-enter your new password."}</span>}
              </div>)}
              <hr />
              <button className={styles.primary} type="submit" disabled={busy || !meetsPasswordPolicy(password) || password !== confirmation || digits.some(digit => !digit)}>{busy ? "Resetting…" : "Reset password"}</button>
            </form>
            <div className={styles.links}><button type="button" disabled={busy} onClick={changeEmail}>Change email</button><span aria-hidden="true">·</span><Link href="/authenticate/login">Back to sign in</Link></div>
          </>}

          {stage === "complete" && <div className={styles.success} role="status">
            <div><CheckCircle size={20} weight="fill" /><strong>Password updated</strong></div>
            <p>Your Pollybase password has been reset. You can now sign in with your new credentials.</p>
            <Link className={styles.primary} href="/authenticate/login">Sign in</Link>
          </div>}
        </div>
      </main>
    </div>
  );
}
