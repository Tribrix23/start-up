"use client";

import { useEffect } from "react";
import { pointerFrame, shapes } from "./pointer-art";
import { pointerSizes, usePointerSize } from "./pointer-size";

const aliases: Record<string, string> = {
  auto: "arrow", default: "arrow", pointer: "hand", text: "text", "vertical-text": "text",
  grab: "grab", grabbing: "grabbing", move: "grabbing", crosshair: "crosshair",
  "not-allowed": "blocked", "no-drop": "blocked", wait: "busy", progress: "busy",
  "ew-resize": "horizontal", "col-resize": "horizontal", "e-resize": "horizontal", "w-resize": "horizontal",
  "ns-resize": "vertical", "row-resize": "vertical", "n-resize": "vertical", "s-resize": "vertical",
  "nwse-resize": "diagonal", "nesw-resize": "reverse",
};

// Use the browser's cursor plane for tracking, including during text selection,
// pointer capture and modal dialogs. JS only changes the artwork, never the position.
function installPointer(size: number) {
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const style = document.createElement("style");
  const frames: HTMLImageElement[] = [];
  const rules: string[] = [];

  function register(key: string, name: string, angle = 0, scale = 1) {
    const { url, cursor } = pointerFrame(name, size, angle, scale);
    const image = new Image();
    image.src = url;
    frames.push(image);
    rules.push(`html:root body [data-pb-pointer="${key}"] { cursor: ${cursor} !important; }`);
    return cursor;
  }
  const base = Object.fromEntries(Object.keys(shapes).map(key => [key, register(key, key)]));
  for (const name of ["arrow", "hand"]) {
    register(name + "-down", name, 0, .91);
    for (let angle = -8; angle <= 8; angle += 2) {
      if (angle) register(name + angle, name, angle);
    }
  }
  style.textContent = `
    html, dialog::backdrop { cursor: ${base.arrow}; }
    :where(a[href], button, summary, select, [role=button], [role=link]) { cursor: ${base.hand}; }
    :where(textarea, input, [contenteditable=true]) { cursor: ${base.text}; }
    :where(input:is([type=button],[type=submit],[type=reset],[type=checkbox],[type=radio],[type=range],[type=file],[type=color])) { cursor: ${base.hand}; }
    ${rules.join("\n")}
    html:root[data-pb-selecting] body, html:root[data-pb-selecting] body * { cursor: ${base.text} !important; }
  `;
  document.head.appendChild(style);

  let target: Element | null = null;
  let shape = "";
  let pressed = false;
  let selecting = false;
  let frame = 0;
  let lastX = 0;
  let lastTime = 0;
  let lean = 0;
  let impulse = 0;
  let lastFrame = 0;

  function show(key: string) {
    if (target && target.getAttribute("data-pb-pointer") !== key) {
      if (key) target.setAttribute("data-pb-pointer", key);
      else target.removeAttribute("data-pb-pointer");
    }
  }

  function paint() {
    if (selecting) return;
    if (shape === "grab" && pressed) return show("grabbing");
    if ((shape !== "arrow" && shape !== "hand") || reduced.matches) return show(shape);
    if (pressed) return show(shape + "-down");
    const angle = Math.round(lean / 2) * 2;
    show(angle ? shape + angle : shape);
  }

  function glide(now: number) {
    frame = 0;
    // Use elapsed time so the settling motion feels the same at 60 or 120 Hz.
    const elapsed = lastFrame ? Math.min(100, now - lastFrame) : 16;
    lastFrame = now;
    lean += (impulse - lean) * (1 - Math.exp(-elapsed / 26));
    impulse *= Math.exp(-elapsed / 46);
    if (Math.abs(lean) < .5 && Math.abs(impulse) < .5) lean = impulse = 0;
    paint();
    if (lean) frame = requestAnimationFrame(glide);
    else lastFrame = 0;
  }

  function selectable(element: Element) {
    if (getComputedStyle(element).userSelect === "none") return false;
    // Dashboard facts and table cells often split a selection across
    // different elements. Keep both ends on the I-beam after mouse-up.
    const selection = document.getSelection();
    if (selection && !selection.isCollapsed &&
      (element === selection.anchorNode?.parentElement || element === selection.focusNode?.parentElement)) return true;
    if (element.matches("p, pre, code, blockquote, article :is(li, h1, h2, h3)")) return true;
    for (let node = element.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return true;
    }
    return false;
  }

  function identify(element: Element) {
    // Respect explicit tool cursors (for example scissors) and hidden cursors.
    const cursor = getComputedStyle(element).cursor;
    if (cursor.startsWith("url(") && !cursor.includes("pb-pointer")) return "";
    const keyword = cursor.slice(cursor.lastIndexOf(",") + 1).trim();
    if (keyword === "none") return "";
    if (keyword === "progress" || keyword === "wait") return "busy";
    if (element.closest(":disabled, [aria-disabled=true]")) return "blocked";
    if (element.closest("input:is([type=checkbox],[type=radio],[type=range],[type=submit],[type=button],[type=file],[type=color],[type=reset]), select")) return "hand";
    if ((keyword === "auto" || keyword === "default") && selectable(element)) return "text";
    return aliases[keyword] ?? "";
  }

  function refresh() {
    if (!target || selecting) return;
    target.removeAttribute("data-pb-pointer");
    shape = identify(target);
    paint();
  }
  // A button can start or finish a request without the mouse moving.
  const controlState = new MutationObserver(refresh);

  function point(event: PointerEvent) {
    if (event.pointerType !== "mouse" || !event.isPrimary) return;
    if (event.type === "pointerup" || !(event.buttons & 1)) release();
    const element = event.target;
    if (!(element instanceof Element)) return;
    if (target !== element) {
      controlState.disconnect();
      target?.removeAttribute("data-pb-pointer");
      target = element;
      const control = element.closest("button, input, select, textarea, [role=button]");
      if (control) controlState.observe(control, { attributes: true, attributeFilter: ["disabled", "aria-disabled", "aria-busy"] });
      if (!selecting) shape = identify(element);
    }
    pressed = !!(event.buttons & 1);
    if (event.type === "pointerup" || event.type === "pointerdown") {
      requestAnimationFrame(refresh);
    }
    if (event.type === "pointermove" && !pressed && !reduced.matches && (shape === "arrow" || shape === "hand")) {
      const dt = event.timeStamp - lastTime;
      if (dt > 0 && dt < 100) {
        impulse = Math.max(-8, Math.min(8, (event.clientX - lastX) * 6 / dt));
        if (!frame && Math.abs(impulse) > .5) frame = requestAnimationFrame(glide);
      }
      lastX = event.clientX;
      lastTime = event.timeStamp;
    }
    paint();
  }

  function select() {
    if (!pressed || !target || selecting || (shape !== "arrow" && shape !== "text")) return;
    selecting = true;
    root.setAttribute("data-pb-selecting", "");
  }
  function selectionChanged() {
    if (pressed && !document.getSelection()?.isCollapsed) select();
    else if (!pressed && target && (shape === "arrow" || shape === "text")) refresh();
  }
  function release() {
    pressed = false;
    if (selecting) {
      selecting = false;
      root.removeAttribute("data-pb-selecting");
      target?.removeAttribute("data-pb-pointer");
      target = null;
    }
  }
  function clear() {
    release();
    controlState.disconnect();
    cancelAnimationFrame(frame);
    lean = impulse = frame = lastTime = lastFrame = 0;
    target?.removeAttribute("data-pb-pointer");
    target = null;
  }

  const controller = new AbortController();
  const options = { passive: true, capture: true, signal: controller.signal };
  document.addEventListener("pointerover", point, options);
  document.addEventListener("pointermove", point, options);
  document.addEventListener("pointerdown", point, options);
  document.addEventListener("pointerup", point, options);
  document.addEventListener("selectstart", select, options);
  document.addEventListener("selectionchange", selectionChanged, options);
  document.addEventListener("pointercancel", clear, options);
  document.addEventListener("dragstart", clear, options);
  document.addEventListener("pointerout", event => {
    if (!event.relatedTarget) clear();
  }, options);
  window.addEventListener("blur", clear, { signal: controller.signal });
  return () => {
    controller.abort();
    clear();
    style.remove();
    frames.length = 0;
  };
}

export default function SitePointer() {
  const size = pointerSizes[usePointerSize()].pixels;
  useEffect(() => {
    if (!size) return;
    const fine = matchMedia("(any-hover: hover) and (any-pointer: fine) and (forced-colors: none)");
    let dispose: (() => void) | undefined;
    function update() {
      dispose?.();
      dispose = fine.matches ? installPointer(size) : undefined;
    }
    update();
    fine.addEventListener("change", update);
    return () => {
      fine.removeEventListener("change", update);
      dispose?.();
    };
  }, [size]);
  return null;
}
