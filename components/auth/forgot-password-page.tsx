"use client";

import { useEffect, useRef, useState, type FormEvent, type ClipboardEvent } from "react";
import Link from "next/link";
import { CheckCircle, Eye, EyeSlash } from "@phosphor-icons/react";
import Brand from "@/components/brand/polybase-brand";
import styles from "./forgot-password-page.module.css";

export default function ForgotPasswordPage() {
  const [stage, setStage] = useState<"email" | "reset" | "complete">("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [visible, setVisible] = useState([false, false]);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [resent, setResent] = useState(false);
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

  function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmail(emailInput.current!.value.trim());
    setStage("reset");
    setCooldown(30);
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

  function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = (form.elements.namedItem("new-password") as HTMLInputElement).value;
    const confirmation = confirmInput.current!.value;
    if (password !== confirmation) {
      setError("Passwords do not match.");
      confirmInput.current?.focus();
      return;
    }
    // Design preview only: no reset request, credentials, or code are sent or persisted.
    form.reset();
    setDigits(Array(6).fill(""));
    setVisible([false, false]);
    setError("");
    setStage("complete");
  }

  function changeEmail() {
    setStage("email");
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
        <div className={styles.content}>
          <div className={styles.heading}>
            <h1 tabIndex={-1} ref={heading}>{stage === "email" ? "Forgot your password?" : stage === "reset" ? "Check your email" : "Password updated"}</h1>
            <p>{stage === "email" ? "Enter your email and we’ll send you a code to reset the password." : stage === "reset" ? <>We sent a 6-digit reset code to <strong>{email}</strong>. Enter the code and set a new password.</> : "You can now return to sign in with your new credentials."}</p>
          </div>

          {stage === "email" && <>
            <form className={styles.emailForm} onSubmit={submitEmail}>
              <div className={styles.field}>
                <label htmlFor="reset-email">Email</label>
                <input id="reset-email" ref={emailInput} type="email" inputMode="email" autoComplete="email" placeholder="alex@acme-infra.io" defaultValue={email} maxLength={254} required />
              </div>
              <hr />
              <button className={styles.primary} type="submit">Send reset code</button>
            </form>
            <p className={styles.links}>Already have an account? <Link href="/authenticate/login">Sign in</Link></p>
          </>}

          {stage === "reset" && <>
            <form className={styles.resetForm} onSubmit={submitReset}>
              <div className={styles.field}>
                <div className={styles.codeLabel}>
                  <label htmlFor="reset-code-1">Reset code</label>
                  <button type="button" disabled={cooldown > 0} onClick={() => { setResent(true); setCooldown(30); }}>{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}</button>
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
                  <input id={index === 0 ? "new-password" : "confirm-password"} name={index === 0 ? "new-password" : undefined} ref={index === 1 ? confirmInput : undefined} type={visible[index] ? "text" : "password"} autoComplete="new-password" placeholder="••••••••••••" minLength={12} maxLength={128} required aria-describedby={index === 0 ? "password-help" : error ? "password-error" : undefined} aria-invalid={index === 1 && !!error} onChange={() => { if (error) setError(""); }} />
                  <button type="button" aria-label={`${visible[index] ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible[index]} onClick={() => setVisible(current => current.map((value, position) => position === index ? !value : value))}>{visible[index] ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
                </div>
                {index === 0 && <span id="password-help" className={styles.help}>Minimum 12 characters.</span>}
                {index === 1 && error && <span id="password-error" className={styles.error} role="alert">{error}</span>}
              </div>)}
              <hr />
              <button className={styles.primary} type="submit">Reset password</button>
            </form>
            <div className={styles.links}><button type="button" onClick={changeEmail}>Change email</button><span aria-hidden="true">·</span><Link href="/authenticate/login">Back to sign in</Link></div>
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
