// React Bits ScrollReveal (David Haz, see LICENSE.md). The word rise is
// driven by the heading's CSS view timeline so the text works without JS.
import type { CSSProperties } from "react";
import s from "./ScrollReveal.module.css";

export default function ScrollReveal({ children }: { children: string }) {
  return (
    <span className={s.reveal}>
      {children.split(/(\s+)/).map((piece, index) =>
        index % 2 ? (
          piece
        ) : (
          <span key={index} style={{ "--start": index * 0.8 + "vh" } as CSSProperties}>
            {piece}
          </span>
        ),
      )}
    </span>
  );
}
