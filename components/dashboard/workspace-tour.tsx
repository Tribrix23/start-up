"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDashboard } from "./dashboard-shell";
import { workspaceNavigation } from "./workspace-navigation";
import { tourSteps, type TourChapter } from "./workspace-tour-steps";
import TourScene from "./workspace-tour-scene";
import s from "./workspace-tour.module.css";

async function claimOffer(userId: string) {
  try {
    const response = await fetch("/api/account/workspace-tour", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }),
    });
    return response.ok && (await response.json()).show === true;
  } catch {
    // A failed check must never interrupt the workspace. Replay still works.
    return false;
  }
}

export default function WorkspaceTour({ autoOffer }: { autoOffer: boolean }) {
  const { userId } = useDashboard();
  const [open, setOpen] = useState(false);
  const checked = useRef(false);
  const replayed = useRef(false);

  useEffect(() => {
    let active = true;
    let timer: number;
    const nav = document.querySelector("#cluster-navigation + main");
    if (!nav) return;
    const ready = () => !document.hidden && nav.getClientRects().length &&
      !nav.closest("[inert]") && !document.querySelector("dialog[open], #dashboard-account-dropdown");

    function replay() {
      replayed.current = true;
      if (!checked.current) {
        checked.current = true;
        void claimOffer(userId);
      }
      setOpen(true);
    }

    async function check() {
      if (!active || !autoOffer || checked.current || document.hidden) return;
      if (!ready()) {
        timer = window.setTimeout(check, 500);
        return;
      }
      checked.current = true;
      const show = await claimOffer(userId);
      if (!active || replayed.current || !show) return;
      function present() {
        if (!active || replayed.current) return;
        if (ready()) setOpen(true);
        else timer = window.setTimeout(present, 500);
      }
      present();
    }
    function schedule() {
      if (checked.current || !autoOffer) return;
      clearTimeout(timer);
      timer = window.setTimeout(check, 450);
    }
    schedule();
    window.addEventListener("pollybase:workspace-tour", replay);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("pollybase:workspace-tour", replay);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [userId, autoOffer]);

  return open ? <TourDialog close={setOpen} /> : null;
}


// Measure real navigation links, including when sidebar preferences or screen size change.
function GuidePointer({ chapter }: { chapter: TourChapter }) {
  const focus = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const sidebar = document.getElementById("cluster-navigation");
    const nav = sidebar?.querySelector("nav");
    if (!sidebar || !nav) return;
    const previous = nav.scrollTop;
    sidebar.setAttribute("data-tour-open", "");
    function fitSidebar() {
      nav!.style.maxHeight = Math.max(56, window.innerHeight - nav!.getBoundingClientRect().top - 12) + "px";
    }
    fitSidebar();
    window.addEventListener("resize", fitSidebar);
    return () => {
      window.removeEventListener("resize", fitSidebar);
      nav.style.removeProperty("max-height");
      sidebar.removeAttribute("data-tour-open");
      nav.scrollTop = previous;
    };
  }, []);

  useLayoutEffect(() => {
    const nav = document.querySelector<HTMLElement>("#cluster-navigation nav");
    const link = nav?.querySelector<HTMLElement>('[data-icon-motion="' + chapter + '"]');
    const frame = focus.current!;
    if (!link || !nav) return;
    function align() {
      const bounds = nav!.getBoundingClientRect();
      const rect = link!.getBoundingClientRect();
      if (rect.bottom > bounds.bottom - 6 || rect.top < bounds.top + 6) {
        nav!.scrollTop += rect.top - bounds.top - (bounds.height - rect.height) / 2;
      }
      const { top, left, width, height } = link!.getBoundingClientRect();
      Object.assign(frame.style, {
        transform: "translate3d(" + left + "px," + top + "px,0)",
        width: width + "px", height: height + "px",
      });
    }
    align();
    const observer = new ResizeObserver(align);
    observer.observe(nav);
    observer.observe(link);
    window.addEventListener("resize", align);
    nav.addEventListener("transitionend", align);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", align);
      nav.removeEventListener("transitionend", align);
    };
  }, [chapter]);

  return <div className={s.spot} ref={focus} aria-hidden="true">
    <div key={chapter} className={s.pointer}>
      <svg viewBox="0 0 32 40" width="18" height="23">
        <path d="M4 6Q4 1 8 4L28 22Q32 26 26 27L17 28 9 35Q4 39 4 33Z" fill="#07080c" stroke="white" strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
    </div>
  </div>;
}

// The MP3 is the master clock. If autoplay is blocked, advance the same
// captions on a local clock until the user enables sound or the tour ends.
function TourDialog({ close }: { close: (value: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [needsGesture, setNeedsGesture] = useState(false);
  const step = tourSteps[index];
  const label = workspaceNavigation.find(item => item.id === step.id)?.label;

  useLayoutEffect(() => {
    const modal = dialog.current!;
    const audio = player.current!;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    modal.showModal();

    let disposed = false;
    let elapsed = 0;
    let lastTick = performance.now();
    let lastProgress = lastTick;
    let fallback = false;
    let blocked = false;
    function captionsOnly(gesture: boolean) {
      if (disposed) return;
      fallback = true;
      blocked = gesture;
      audio.pause();
      setNeedsGesture(gesture);
    }
    function play() {
      lastProgress = performance.now();
      void audio.play().catch(error => {
        if (error.name !== "AbortError") captionsOnly(error.name === "NotAllowedError");
      });
    }
    function enableSound(event: Event) {
      if (!blocked) return;
      if (event instanceof KeyboardEvent) {
        if (event.key.toLowerCase() !== "m") return;
      } else if (event.target instanceof Element && event.target.closest("button")) return;
      event.preventDefault();
      blocked = fallback = false;
      setNeedsGesture(false);
      audio.currentTime = elapsed;
      play();
    }
    function visibility() {
      lastTick = performance.now();
      if (document.hidden) audio.pause();
      else if (!fallback) play();
    }
    function tick() {
      if (document.hidden) return;
      const now = performance.now();
      if (fallback) elapsed += (now - lastTick) / 1000;
      else if (audio.currentTime > elapsed) {
        elapsed = audio.currentTime;
        lastProgress = now;
      } else if (now - lastProgress > 4000) captionsOnly(false);
      lastTick = now;
      if (audio.ended || elapsed >= (audio.duration || 95.76)) {
        close(false);
        return;
      }
      const next = tourSteps.findIndex(item => item.start > elapsed);
      setIndex((next === -1 ? tourSteps.length : next) - 1);
    }
    const timer = window.setInterval(tick, 100);
    modal.addEventListener("click", enableSound);
    modal.addEventListener("keydown", enableSound);
    document.addEventListener("visibilitychange", visibility);
    play();
    return () => {
      disposed = true;
      clearInterval(timer);
      modal.removeEventListener("click", enableSound);
      modal.removeEventListener("keydown", enableSound);
      document.removeEventListener("visibilitychange", visibility);
      audio.pause();
      modal.close();
      document.documentElement.style.overflow = previous;
    };
  }, [close]);

  return <dialog ref={dialog} className={s.dialog} aria-labelledby="tour-title"
    onCancel={event => { event.preventDefault(); close(false); }}>
    <audio ref={player} src="/audio/workspace-tour-v1.mp3" preload="auto" />
    <GuidePointer chapter={step.id} />
    <section className={s.panel}>
      <header>
        <span>{label}</span>
        <small>{index + 1} / {tourSteps.length}</small>
        <button type="button" onClick={() => close(false)}>Skip</button>
      </header>
      <div className={s.progress} aria-hidden="true">
        {tourSteps.map((item, i) => <i key={item.id} data-lit={i <= index} />)}
      </div>
      <div className={s.art} aria-hidden="true">
        <TourScene key={index} chapter={step.id} />
      </div>
      <div aria-live="polite" aria-atomic="true" className={s.copy}>
        <h2 id="tour-title">{step.title}</h2>
        <p>{step.text}</p>
      </div>
      {needsGesture && <small className={s.note}>Tap the illustration or press M for sound.</small>}
    </section>
  </dialog>;
}
