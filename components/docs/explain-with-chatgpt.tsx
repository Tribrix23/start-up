"use client";

import { useState } from "react";
import { ArrowUpRight, ChatCircleText, Copy } from "@phosphor-icons/react";
import s from "./explain-with-chatgpt.module.css";
import { chatgptHandoff } from "@/lib/docs/chatgpt";

export function ExplainWithChatGPT({ current, getText }: { current: string; getText: () => string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const [prompt, setPrompt] = useState("");
  function prepare() {
    const { prompt: text, url } = chatgptHandoff(current, window.location.origin, getText());
    setPrompt(text);
    window.open(url, "_blank", "noopener,noreferrer");
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => setState("copied"),
        () => setState("manual"),
      );
    } else {
      setState("manual");
    }
  }
  return (
    <div className={s.explain} key={current}>
      <button type="button" onClick={prepare} className={s.primary}>
        <ChatCircleText size={18} aria-hidden />
        Explain with ChatGPT
        <ArrowUpRight size={14} aria-hidden />
      </button>
      <p>Opens ChatGPT with this page’s URL and full guide, including code examples.</p>
      <div role="status">
        {state === "copied" && (
          <p>Full guide copied. If it isn’t already in ChatGPT, paste it into the chat.</p>
        )}
        {state === "manual" && <p>Copy the text below and paste it into ChatGPT.</p>}
      </div>
      {state !== "idle" && (
        <>
          <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">
            Open ChatGPT and paste <ArrowUpRight size={13} />
          </a>
          <details>
            <summary>
              <Copy size={13} /> View full prompt
            </summary>
            <textarea
              aria-label="Full guide prompt"
              readOnly
              value={prompt}
              onFocus={(e) => e.currentTarget.select()}
              rows={7}
            />
          </details>
        </>
      )}
    </div>
  );
}
