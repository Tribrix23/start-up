import { useMemo, type CSSProperties } from "react";
import styles from "./workspace-topology.module.css";
import { pointerFrame, shapes } from "../site/pointer-art";
import { pointerSizes, usePointerSize } from "../site/pointer-size";

// Keep the handles, pivot and hotspot stationary while the blades close around a link.
const handles = "M13.5 10.1A5.5 5.5 0 1 0 11.2 13.5L14.6 16 11.2 18.5A5.5 5.5 0 1 0 13.5 21.9L18 18.6";
const holes = "M5.6 9a2.45 2.45 0 1 0 4.9 0a2.45 2.45 0 1 0-4.9 0Z M5.6 23a2.45 2.45 0 1 0 4.9 0a2.45 2.45 0 1 0-4.9 0Z M16.7 16a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0Z";
const scissors = {
  x: 23, y: 16, fallback: "crosshair",
  path: handles + "L24.1 23Q26.2 24.6 28.6 23.6Q30 23 28.8 21.8L21.7 16 28.8 10.2Q30 9 28.6 8.4Q26.2 7.4 24.1 9L18 13.4Z" + holes,
};
const poised = {
  ...scissors,
  path: handles + "L25 21Q27.4 21.9 28.9 20.5Q29.8 19.6 28.6 19L22 16 28.6 13Q29.8 12.4 28.9 11.5Q27.4 10.1 25 11L18 13.4Z" + holes,
};
const snip = {
  ...scissors,
  path: handles + "L26 18.1Q28.2 18 29 16.6Q29.4 16 29 15.4Q28.2 14 26 13.9L18 13.4Z" + holes,
};
const trash = {
  x: 16, y: 16, fallback: "pointer",
  path: "M5.8 9.5A1.9 1.9 0 0 1 5.8 5.7H11L11.8 4Q12.3 3 13.6 3H18.4Q19.7 3 20.2 4L21 5.7H26.2A1.9 1.9 0 0 1 26.2 9.5Z M6.5 11.5H25.5L24.2 25.4Q23.9 28.6 20.6 28.6H11.4Q8.1 28.6 7.8 25.4Z M11.5 15.6a1.25 1.25 0 0 1 2.5 0l.4 8a1.25 1.25 0 0 1-2.5 0Z M18 15.6a1.25 1.25 0 0 1 2.5 0l-.4 8a1.25 1.25 0 0 1-2.5 0Z",
};

const toolShapes = { cursor: shapes.arrow, hand: shapes.grab, scissors, trash };

export function TopologyToolIcon({ tool }: { tool: keyof typeof toolShapes }) {
  return (
    <svg className={styles.toolIcon} aria-hidden="true" width="25" height="25" viewBox="0 0 32 32">
      <path d={toolShapes[tool].path} fill="black" fillRule="evenodd"
        stroke="white" strokeWidth="3.2" strokeLinejoin="round" paintOrder="stroke fill" />
    </svg>
  );
}

export function useTopologyCursors() {
  const size = pointerSizes[usePointerSize()].pixels;
  return useMemo(() => size ? {
    "--cut-cursor": pointerFrame(scissors, size).cursor,
    "--poised-cursor": pointerFrame(poised, size).cursor,
    "--snip-cursor": pointerFrame(snip, size).cursor,
    "--trash-cursor": pointerFrame(trash, size).cursor,
  } as CSSProperties : undefined, [size]);
}
