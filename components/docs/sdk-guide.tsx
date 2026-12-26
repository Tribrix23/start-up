import type { ReactNode } from "react";
import { Code } from "@phosphor-icons/react/ssr";
import { sdkGuides, type SdkTopic } from "@/lib/docs/sdks";
import { GuidePage } from "./getting-started";
import { CopyButton } from "./reader-controls";
import SdkFlow, { type Example } from "./sdk-flow";
import s from "./sdk-guide.module.css";

export function SdkGuide({
  topic,
  examples,
  sections,
}: {
  topic: SdkTopic;
  examples: Example[];
  sections: { id: string; title: string; body: ReactNode }[];
}) {
  return (
    <GuidePage page={sdkGuides[topic]} sections={sections} illustration={<SdkFlow examples={examples} />} />
  );
}

const tokens =
  /("[^"\n]*"|'[^'\n]*'|\b(?:import|from|class|const|let|await|async|return|new|try|except|catch|throw|throws|func|fun|val|var|def|if|else|as|is|in|type|export|final|static|struct|true|false|null|None|lambda|and|guard|void|on|suspend)\b|\b\d+\b|\b\w+(?=\())/g;

export function CodeSample({
  label,
  language,
  children,
}: {
  label: string;
  language: string;
  children: string;
}) {
  const snippet = children.trim();
  return (
    <div className={s.example}>
      <div>
        <Code size={16} aria-hidden />
        {label}
        <CopyButton snippet={snippet} />
      </div>
      <pre data-language={language} tabIndex={0} aria-label={label}>
        <code>
          {snippet.split(tokens).map((part, i, all) => {
            if (i % 2 === 0) return part;
            const color = /^["']/.test(part)
              ? s.string
              : /^\d/.test(part)
                ? s.number
                : all[i + 1]?.startsWith("(")
                  ? s.call
                  : s.keyword;
            return (
              <span className={color} key={i}>
                {part}
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}
