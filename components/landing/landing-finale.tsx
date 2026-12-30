import Image from "next/image";
import symbol from "@/public/pollybase-symbol-transparent.png";
import { useState } from "react";
import { ArrowUpRight, Pause, Play } from "@phosphor-icons/react";
import { providerMarks } from "@/lib/landing/content";
import { useSiteActions } from "@/components/site/site-shell";
import LogoLoop from "./react-bits/LogoLoop";
import ClusterButton from "./cluster-button";
import s from "./landing-finale.module.css";

const logos = [...providerMarks, { slug: "aws", name: "AWS" }].map(({ slug, name }) => ({
  node: (
    <span className={s.logo}>
      <Image
        unoptimized
        src={`/providers/${slug}.svg`}
        alt={slug === "aws" ? name : ""}
        width={slug === "aws" ? 48 : 25}
        height={26}
      />
      {slug !== "aws" && name}
    </span>
  ),
}));

// A family of contour lines shares endpoints across each layer.
function Ridge({ front = false }: { front?: boolean }) {
  const crest = front
    ? "M-20 89C165 87 200 231 440 217S785 85 914 121S1070 151 1140 124"
    : "M-20 34C168 19 196 170 406 168S658 223 855 127S1048 7 1140 26";
  return (
    <svg viewBox="0 0 1120 270" preserveAspectRatio="none" className={front ? s.front : s.back}>
      <defs>
        <linearGradient id={front ? "near" : "far"} x2="0" y2="1">
          <stop stopColor={front ? "#c7c2ff" : "#eeebff"} />
          <stop offset="1" stopColor={front ? "#7f78ef" : "#c9c5ff"} />
        </linearGradient>
      </defs>
      <path d={crest + "V300H-20Z"} fill={front ? "url(#near)" : "url(#far)"} />
      <g stroke={front ? "#fafaff" : "#9690ed"} strokeWidth=".8" opacity={front ? 0.65 : 0.52} fill="none">
        {Array.from({ length: 36 }, (_, i) => (
          <path key={i} d={crest} transform={`translate(0 ${i * 7}) scale(1 ${1 - i * 0.019})`} />
        ))}
      </g>
      <path d={crest} stroke="#847af9" strokeWidth="1.2" fill="none" />
      <path
        className={s.spark}
        d={crest}
        pathLength="100"
        stroke="#fff"
        strokeWidth="3"
        strokeDasharray="7 93"
        fill="none"
      />
    </svg>
  );
}

export default function LandingFinale() {
  const { open, user } = useSiteActions();
  const [paused, setPaused] = useState(false);
  return (
    <>
      <section className={s.providers} aria-label="Compatible infrastructure">
        <div>
          Works with the stack you already trust
          <button
            aria-label={paused ? "Play provider animation" : "Pause provider animation"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        </div>
        <LogoLoop
          logos={logos}
          ariaLabel="Providers"
          speed={paused ? 0 : 28}
          gap={62}
          logoHeight={26}
          fadeOut
          fadeOutColor="#fff"
          pauseOnHover
          intro={false}
          draggable
        />
        <div className={s.static}>
          {logos.map(({ node }, i) => (
            <span key={i}>{node}</span>
          ))}
        </div>
      </section>
      <section className={s.finish} aria-labelledby="launch-title">
        <div className={s.sky} aria-hidden="true">
          <Ridge />
          <Ridge front />
        </div>
        <div className={s.content}>
          <Image src={symbol} alt="" width={45} height={45} />
          <h2 id="launch-title">Bring your databases together.</h2>
          <p>Connect an existing database or start fresh with PollyDB.</p>
          <div className={s.actions}>
            <ClusterButton onClick={() => open("start")} label={user ? "Create a cluster" : undefined} />
            <button className="button" onClick={() => open("docs")}>
              Read the docs <ArrowUpRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
