"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, EnvelopeSimple, PaperPlaneTilt } from "@phosphor-icons/react";
import styles from "./email-verification.module.css";

export default function EmailVerification({ email, firstName, onBack }: { email: string; firstName: string; onBack: () => void }) {
  const router = useRouter();
  const [destination, setDestination] = useState("/onboarding");
  const [stage, setStage] = useState<"sent" | "code" | "confirming" | "verified">("sent");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(60);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const inFlight = useRef(false);

  useEffect(() => {
    if (stage !== "sent") return;
    const timer = window.setTimeout(() => setStage("code"), window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 1400);
    return () => window.clearTimeout(timer);
  }, [stage]);

  useEffect(() => {
    if (stage === "code") inputs.current[0]?.focus({ preventScroll: true });
  }, [stage]);

  useEffect(() => {
    if (cooldown <= 0 || stage === "verified") return;
    const timer = window.setTimeout(() => setCooldown(current => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown, stage]);

  useEffect(() => {
    if (stage !== "verified") return;
    const timer = window.setTimeout(() => { router.replace(destination); router.refresh(); }, 2000);
    return () => window.clearTimeout(timer);
  }, [stage, destination, router]);

  async function request(path: "send" | "verify", enteredCode = digits.join("")) {
    if (inFlight.current || (path === "verify" && (stage !== "code" || !/^\d{6}$/.test(enteredCode)))) return;
    inFlight.current = true;
    setBusy(true); setMessage("");
    try {
      const [response] = await Promise.all([
        fetch(`/api/auth/email/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(path === "verify" ? { code: enteredCode } : { email, firstName }) }),
        path === "verify" ? new Promise<void>(resolve => window.setTimeout(resolve, 2000)) : Promise.resolve(),
      ]);
      const result = await response.json();
      if (!response.ok && typeof result.retryAfter === "number" && path === "send") setCooldown(result.retryAfter);
      if (!response.ok) throw new Error(result.error || "Unable to complete email verification.");
      if (path === "verify") { setDestination(result.redirect); setStage("confirming"); }
      else { setDigits(Array(6).fill("")); setCooldown(60); setStage("sent"); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to complete email verification. Please try again."); }
    finally { inFlight.current = false; setBusy(false); }
  }

  function fill(value: string, index: number) {
    if (inFlight.current) return;
    const numbers = value.replace(/\D/g, "").slice(0, 6);
    const start = numbers.length === 6 ? 0 : index;
    const next = [...digits];
    if (!numbers) next[start] = "";
    else [...numbers].slice(0, 6 - start).forEach((digit, offset) => { next[start + offset] = digit; });
    setDigits(next);
    setMessage("");
    if (numbers) inputs.current[Math.min(5, start + numbers.length)]?.focus();
    if (next.every(digit => /^\d$/.test(digit))) void request("verify", next.join(""));
  }

  return <section className={`${styles.verification} ${stage === "confirming" ? styles.confirming : stage === "verified" ? styles.confirmed : ""}`} data-stage={stage} aria-labelledby="verification-heading" onAnimationEnd={event => { if (event.target === event.currentTarget && stage === "confirming") { setDigits(Array(6).fill("")); setStage("verified"); } }}>
    <div className={styles.visual} aria-hidden="true">
      {stage === "verified" ? <div className={styles.successMark}><svg viewBox="0 0 64 64" width="80" height="80"><circle className={styles.successRing} cx="32" cy="32" r="27" /><path className={styles.successTick} d="m20 32 8 8 16-17" /></svg></div> : <div className={styles.envelope}><EnvelopeSimple size={48} weight="duotone" /><PaperPlaneTilt className={styles.plane} size={25} weight="fill" /><span className={styles.check}><Check size={14} weight="bold" /></span></div>}
    </div>
    <div className={styles.heading}>
      <span className={styles.eyebrow}>EMAIL VERIFICATION</span>
      <h1 id="verification-heading" aria-live="polite">{stage === "sent" ? "Email sent" : stage === "verified" ? "Email confirmed" : busy && stage === "code" ? "Verifying…" : "Check your inbox"}</h1>
      <p>{stage === "sent" ? "Your verification code is on its way." : stage === "verified" ? <>You’re signed in as <strong>{email}</strong>.<br />Let’s make Pollybase yours.</> : <>Enter the six-digit code sent to<br /><strong>{email}</strong></>}</p>
    </div>
    <div className={styles.codeContent} inert={stage !== "code"} aria-hidden={stage !== "code"}>
      <form aria-busy={busy} onSubmit={event => { event.preventDefault(); void request("verify"); }}>
        <fieldset className={styles.codeFields} disabled={busy}>
          <legend>Verification code</legend>
          <div className={styles.digits}>{digits.map((digit, index) => <input
            key={index} ref={node => { inputs.current[index] = node; }} value={digit}
            aria-label={`Digit ${index + 1} of 6`} type="text" inputMode="numeric" pattern="[0-9]" required
            autoComplete={index === 0 ? "one-time-code" : "off"} name={`digit-${index + 1}`}
            onFocus={event => event.currentTarget.select()}
            onChange={event => fill(event.target.value, index)}
            onPaste={event => { event.preventDefault(); fill(event.clipboardData.getData("text"), index); }}
            onKeyDown={event => {
              if (event.key === "Backspace" && !digits[index] && index > 0) { event.preventDefault(); fill("", index - 1); inputs.current[index - 1]?.focus(); }
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); inputs.current[Math.max(0, Math.min(5, index + (event.key === "ArrowLeft" ? -1 : 1)))]?.focus(); }
            }}
          />)}</div>
        </fieldset>
      </form>
      <p className={styles.message} role="status">{busy ? "Verifying your code…" : message || "Your code is checked automatically when all six digits are entered."}</p>
      <button type="button" className={styles.back} disabled={busy || cooldown > 0} onClick={() => void request("send")}>{cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}</button>
      <button type="button" className={styles.back} disabled={busy} onClick={onBack}><ArrowLeft size={14} /> Change email</button>
    </div>
    {stage === "verified" ? <button className="button button-primary" onClick={() => { router.replace(destination); router.refresh(); }}>Continue</button> : <p className={styles.preview}>The code expires in 10 minutes. Never share it with anyone.</p>}
  </section>;
}
