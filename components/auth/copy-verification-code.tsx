"use client";

import { useEffect, useRef, useState } from "react";
import Brand from "@/components/brand/polybase-brand";
import { Check, Copy } from "@phosphor-icons/react";
import styles from "./copy-verification-code.module.css";

export default function CopyVerificationCode() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("Opening your verification code…");
  const [copied, setCopied] = useState(false);
  const codeFromLink = useRef<string | null>(null);

  useEffect(() => {
    const value = codeFromLink.current ?? window.location.hash.slice(1);
    codeFromLink.current = value;
    // Remove the code from the current history entry; it never reaches the server.
    window.history.replaceState(null, "", window.location.pathname);
    if (!/^\d{6}$/.test(value)) {
      setStatus("This link has no valid verification code. Open the link from your email again.");
      return;
    }
    setCode(value);
    setStatus("Click Copy code below, then return to your signup tab.");
    let active = true;
    async function copyOnArrival() {
      try {
        await navigator.clipboard.writeText(value);
        if (active) { setCopied(true); setStatus("Code copied. Return to the signup tab and paste it there."); }
      } catch {
        if (active) setStatus("Click Copy code below, then return to your signup tab.");
      }
    }
    void copyOnArrival();
    return () => { active = false; };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setStatus("Code copied. Return to the signup tab and paste it there.");
    } catch { setStatus("Your browser blocked copying. Select the code and copy it manually."); }
  }

  return <main className={styles.page}>
    <header><Brand /></header>
    <section className={styles.card}>
      <div className={styles.icon}>{copied ? <Check size={28} /> : <Copy size={28} />}</div>
      <h1>{copied ? "Code copied" : "Your verification code"}</h1>
      {code && <><p className={styles.code} aria-label={`Verification code ${code}`}>{code.slice(0, 3)} {code.slice(3)}</p><button className="button button-primary" onClick={copy}>{copied ? "Copy again" : "Copy code"}</button></>}
      <p className={styles.status} role="status">{status}</p>
      <p className={styles.note}>Copying a code does not verify your email. Enter it in the original signup tab to continue.</p>
    </section>
  </main>;
}
