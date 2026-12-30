"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import s from "./feature-film.module.css";

const films = {
  shards: {
    src: "/films/sharding-v1.mp4",
    description: "Orders are split by ID across three shards. Order 2048 goes to shard C.",
  },
  replication: {
    src: "/films/replication-v1.mp4",
    description: "The primary commits order 2048. Two replicas apply the change at different times.",
  },
  query: {
    src: "/films/explorer-v1.mp4",
    description: "Table Explorer filters the orders table by ID and shows the details of order 2048.",
  },
  backups: {
    src: "/films/backups-v1.mp4",
    description: "A snapshot of public.orders is restored and verified in a separate recovery schema. The original table stays unchanged.",
  },
};

type Props = {
  kind: keyof typeof films;
  activeRef: RefObject<AbortController | null>;
  children: ReactNode;
};

const reducedMotion = "(prefers-reduced-motion: reduce)";

export default function FeatureFilm({ kind, activeRef, children }: Props) {
  const slot = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const hover = useRef<number | undefined>(undefined);
  const armed = useRef(true);
  const film = films[kind];

  function cancelHover() {
    window.clearTimeout(hover.current);
    hover.current = undefined;
  }

  useEffect(() => () => {
    cancelHover();
    activeRef.current?.abort();
  }, [activeRef]);

  function play() {
    cancelHover();
    const card = slot.current;
    const video = player.current;
    if (!card || !video || activeRef.current) return;
    armed.current = false;
    const session = new AbortController();
    activeRef.current = session;
    const { signal } = session;
    const finish = () => session.abort();
    const behavior = window.matchMedia(reducedMotion).matches ? "instant" : "smooth";
    let previousScroll: number | undefined;
    let targetScroll: number | undefined;

    video.addEventListener("playing", () => {
      const bounds = card.getBoundingClientRect();
      const width = card.closest<HTMLElement>(`.${s.deck}`)?.clientWidth ?? bounds.width;
      const height = Math.max(bounds.height, Math.min(window.innerHeight - 100, width * 9 / 16));
      card.dataset.expanded = "true";
      if (bounds.top < 76 || bounds.top + height > window.innerHeight - 12) {
        previousScroll = window.scrollY;
        targetScroll = previousScroll + bounds.top - Math.max(84, (window.innerHeight - height) / 2);
        window.scrollTo({ top: targetScroll, behavior });
      }
    }, { signal, once: true });

    // Allow slow downloads and buffering while playback is still advancing.
    let timeout: number;
    const resetTimeout = () => {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(finish, 18000);
    };
    resetTimeout();
    video.addEventListener("playing", resetTimeout, { signal });
    video.addEventListener("timeupdate", resetTimeout, { signal });
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) finish();
    });
    observer.observe(card);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timeout);
      observer.disconnect();
      video.pause();
      delete card.dataset.expanded;
      if (previousScroll !== undefined && targetScroll !== undefined && Math.abs(window.scrollY - targetScroll) < 3) {
        window.scrollTo({ top: previousScroll, behavior });
      }
      activeRef.current = null;
    }, { once: true });

    video.addEventListener("ended", finish, { signal });
    video.addEventListener("error", finish, { signal });
    window.addEventListener("keydown", event => {
      if (event.key === "Escape" || event.key === "Tab") finish();
    }, { signal });
    document.addEventListener("visibilitychange", () => { if (document.hidden) finish(); }, { signal });

    if (!video.hasAttribute("src")) video.src = film.src;
    else if (video.error) video.load();
    else video.currentTime = 0;
    video.muted = false;
    void video.play().catch(error => {
      if (signal.aborted) return;
      if (error.name !== "NotAllowedError") return finish();
      video.muted = true;
      void video.play().catch(finish);
    });
  }

  return (
    <div
      ref={slot}
      className={s.cell}
      onPointerMove={event => {
        // Moving the layout under a stationary pointer must not trigger another demo.
        if (event.pointerType !== "mouse" || !armed.current || activeRef.current || hover.current !== undefined) return;
        if (!window.matchMedia(reducedMotion).matches) hover.current = window.setTimeout(play, 150);
      }}
      onPointerLeave={() => {
        cancelHover();
        armed.current = true;
      }}
      onClick={event => {
        if (event.detail === 0 || !window.matchMedia("(hover: hover)").matches ||
            window.matchMedia(reducedMotion).matches || ("pointerType" in event.nativeEvent && event.nativeEvent.pointerType === "touch")) {
          play();
        }
      }}
    >
      {children}
      <video ref={player} playsInline preload="none" disablePictureInPicture disableRemotePlayback
        aria-label={film.description} />
    </div>
  );
}
