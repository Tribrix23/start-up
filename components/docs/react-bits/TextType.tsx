// Single-pass adaptation of React Bits TextType-TS-CSS (see LICENSE.md).
// Word spans keep the full text selectable and reserve the final line breaks.
// CSS schedules the fade and bar cursor together without a render per character.
import type { CSSProperties } from "react";
import "./TextType.css";

interface TextTypeProps {
  text: string;
  typingSpeed?: number;
  cursorColor?: string;
  initialDelay?: number;
  skip?: boolean;
}

export default function TextType({
  text,
  typingSpeed = 30,
  initialDelay = 0,
  cursorColor = "currentColor",
  skip = false,
}: TextTypeProps) {
  let delay = initialDelay;
  const words = [];
  for (const [index, word] of text.split(/(\s+)/).entries()) {
    if (!word.trim()) {
      words.push(word);
      continue;
    }
    const step = typingSpeed * Math.min(2, 0.65 + word.length / 15);
    const style = { "--delay": delay + "ms", "--step": step + "ms" } as CSSProperties;
    words.push(
      <span key={index} className="text-type__char" style={style}>
        {word}
      </span>,
    );
    delay += step;
  }

  return (
    <span
      className="text-type"
      data-skip={skip || undefined}
      style={{ "--cursor-color": cursorColor } as CSSProperties}
    >
      {words}
    </span>
  );
}
