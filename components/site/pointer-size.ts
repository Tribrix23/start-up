import { useSyncExternalStore } from "react";

// This is a device preference. Different screens on the same account can
// need different sizes, and the web platform doesn't expose the OS size.
export const pointerSizes = {
  small: { label: "Small", pixels: 28 },
  standard: { label: "Medium", pixels: 32 },
  large: { label: "Large", pixels: 44 },
  extra: { label: "Extra large", pixels: 60 },
  system: { label: "System cursor", pixels: 0 },
} as const;
type PointerSize = keyof typeof pointerSizes;
const key = "pollybase-pointer-size";
const initial = (): PointerSize => "small";
let temporary: PointerSize | undefined;

function valid(value: string | null): value is PointerSize {
  return !!value && Object.hasOwn(pointerSizes, value);
}

function read() {
  if (temporary) return temporary;
  try {
    const saved = localStorage.getItem(key);
    if (valid(saved)) return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  return initial();
}

export function setPointerSize(value: string) {
  if (!valid(value)) return;
  try {
    localStorage.setItem(key, value);
    temporary = undefined;
  } catch {
    temporary = value;
  }
  window.dispatchEvent(new Event(key));
}

function subscribe(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === key || event.key === null) {
      temporary = undefined;
      notify();
    }
  }
  window.addEventListener(key, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(key, notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePointerSize() {
  return useSyncExternalStore(subscribe, read, initial);
}
