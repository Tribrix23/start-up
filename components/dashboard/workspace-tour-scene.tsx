import type { TourChapter } from "./workspace-tour-steps";
import s from "./workspace-tour.module.css";

function Stack({ x, y, color = "#6357fa" }: { x: number; y: number; color?: string }) {
  return <g transform={"translate(" + x + " " + y + ")"} color={color}>
    <ellipse cy="30" rx="52" ry="13" fill="currentColor" opacity=".1" />
    {[18, 4, -10].map(i => <g transform={"translate(0 " + i + ")"} key={i} className={s.layer}>
      <path d="M-42 0V10Q-42 13 -38 15L-5 31Q0 33 5 31L38 15Q42 13 42 10V0Z" fill="currentColor" />
      <path d="M-42 0V10Q-42 13 -38 15L-5 31Q0 33 5 31L38 15Q42 13 42 10V0Z" fill="url(#tour-side)" />
      <path d="M-39 -3L-5 -20Q0 -22 5 -20L39 -3Q45 0 39 3L5 20Q0 22 -5 20L-39 3Q-45 0 -39 -3Z" fill="url(#tour-glass)" stroke="currentColor" strokeWidth="1.2" />
      <path d="M-17 0L0 -8L17 0L0 8Z" fill="currentColor" opacity=".8" />
      <path d="M20 17L33 10.5" stroke="white" strokeDasharray="1 5" strokeWidth="2.4" strokeLinecap="round" />
    </g>)}
  </g>;
}

function Wire({ d }: { d: string }) {
  return <>
    <path d={d} fill="none" stroke="#b7b5ff" strokeWidth="2" />
    <path d={d} fill="none" stroke="#5146fc" strokeWidth="3" strokeLinecap="round" pathLength={100} className={s.packet} />
  </>;
}

function Records({ events }: { events: boolean }) {
  return <g transform="translate(76 13)">
    <rect width="268" height="130" rx="12" fill="white" stroke="#c6c7f4" />
    <text x="16" y="23" fill="#525792">{events ? "EVENT LOG" : "public.orders"}</text>
    <path d="M0 34H268" stroke="#e3e4fa" />
    {[0, 1, 2].map(i => <g key={i} transform={"translate(0 " + (34 + i * 31) + ")"}>
      {i === 1 && <rect className={s.highlight} x="-8" y="0" width="284" height="31" rx="6" fill={events ? "#fff2df" : "#eeecff"} stroke={events ? "#eeaa56" : "#8378ff"} />}
      <circle cx="20" cy="16" r="4" fill={i === 1 ? events ? "#ee9411" : "#6357fa" : "#b8bbda"} />
      <text x="34" y="20" fill="#33385a">{events ? ["Info", "Warning", "Info"][i] : "#" + (2047 + i)}</text>
      <text x="132" y="20" fill="#686d91">{events ? ["Connected", "Slow probe", "Backup saved"][i] : ["Pending", "Shipped", "Delivered"][i]}</text>
    </g>)}
    <path d="M214 80L215 107L223 100L234 99Z" stroke="white" strokeWidth="2" fill="#101222" className={s.select} />
  </g>;
}

function Illustration({ chapter }: { chapter: TourChapter }) {
  switch (chapter) {
    case "databases":
      return <>
        <rect x="70" y="8" width="280" height="140" rx="12" fill="white" stroke="#d4d2fc" />
        <text x="89" y="33" fill="#323657" fontWeight="bold">Connect database</text>
        <rect x="88" y="45" width="244" height="24" rx="5" fill="#f6f6ff" stroke="#b7b6ff" />
        <text x="99" y="61" fill="#5445d9">PostgreSQL</text>
        <path d="M313 55l4 4 4-4" fill="none" stroke="#5445d9" strokeWidth="2" />
        <text x="99" y="90" fill="#545f80">postgresql://••••••••</text>
        <rect x="208" y="101" width="124" height="33" rx="7" fill="#5545e8" />
        <text x="223" y="122" fill="white">Save database</text>
        <g className={s.verified}>
          <circle cx="97" cy="117" r="9" fill="#009886" />
          <path d="M93 117l3 3 5-6" fill="none" stroke="white" strokeWidth="2" />
          <text x="114" y="121" fill="#008377">Verified</text>
        </g>
        <path d="M312 122L313 149L321 142L332 141Z" stroke="white" strokeWidth="2" fill="#101222" className={s.save} />
      </>;
    case "policies":
      return <>
        <Wire d="M118 77C175 77 195 29 251 29" />
        <Wire d="M118 77H251" />
        <Wire d="M118 77C175 77 195 125 251 125" />
        <Stack x={88} y={71} />
        {["1 – 1000", "1001 – 2000", "2001 – 3000"].map((range, i) =>
          <g key={range} transform={"translate(240 " + (12 + 48 * i) + ")"}>
            <rect width="135" height="34" rx="7" fill="white" stroke="#c0c2f8" />
            <circle cx="16" cy="17" r="4" fill={["#6357fa","#4885ee","#009c9d"][i]} />
            <text x="30" y="21" fill="#394167">{range}</text>
          </g>)}
      </>;
    case "data":
    case "events":
      return <Records events={chapter === "events"} />;
    case "home":
    case "monitoring":
      return <>
        <rect x="70" y="18" width="280" height="120" rx="12" fill="white" stroke="#d4d2fc" />
        <text x="90" y="44" fill="#595684">{chapter === "home" ? "QUERY HISTORY" : "PROBE LATENCY"}</text>
        {[64, 88, 112].map(y => <path key={y} d={"M90 " + y + "h240"} stroke="#e4e4f8" strokeDasharray="3 4" />)}
        <path d="M90 112L126 103 158 104 190 74 220 90 250 83 278 93 330 53V122H90Z" fill="url(#tour-fade)" className={s.highlight} />
        <path d="M90 112L126 103 158 104 190 74 220 90 250 83 278 93 330 53" stroke="#6050fc" strokeWidth="3" strokeLinejoin="round" fill="none" pathLength="1" className={s.draw} />
        <circle cx="330" cy="53" r="6" fill="#6357fa" stroke="white" strokeWidth="2" className={s.highlight} />
      </>;
    case "settings":
      return <>
        <rect x="84" y="52" width="252" height="52" rx="12" fill="white" stroke="#b5b0fa" />
        <text x="109" y="83" fontSize="16" fill="#484395">pb_••••••••••</text>
        <g className={s.highlight}>
          <path d="M275 62L300 52L325 62V83Q325 104 300 117Q275 104 275 83Z" fill="#5b4aec" stroke="white" strokeWidth="3" />
          <path d="M290 83L298 91 312 75" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" pathLength="1" className={s.draw} />
        </g>
      </>;
    case "cron":
    case "automation":
    case "operations":
      return <>
        <Wire d="M130 78H292" />
        {chapter === "operations" ? <Stack x={102} y={72} /> : <g>
          <circle cx="105" cy="78" r="38" fill="white" stroke="#b9b4ff" />
          {chapter === "cron" ? <>
            <circle cx="105" cy="78" r="26" fill="#f4f3ff" stroke="#675bf9" strokeWidth="2" />
            <path d="M105 57V78L118 84" stroke="#5344eb" strokeWidth="3" strokeLinecap="round" fill="none" className={s.hand} />
          </> : <path d="M111 51L85 83H103L99 105L126 72H108Z" fill="#6151f6" className={s.highlight} />}
        </g>}
        <Stack x={312} y={72} color="#009c9d" />
        <text textAnchor="middle" x="210" y="62" fill="#58569a">
          {{ automation: "Run", cron: "09:00", operations: "Backup" }[chapter]}
        </text>
      </>;
    default:
      return <>
        <Wire d="M210 45C210 89 78 52 78 95" />
        <Wire d="M210 45V106" />
        <Wire d="M210 45C210 89 342 52 342 95" />
        <Stack x={78} y={89} />
        <Stack x={210} y={103} color="#4885ee" />
        <Stack x={342} y={89} color="#019997" />
        <rect x="185" y="7" width="50" height="50" rx="13" fill="white" stroke="#c8c3ff" />
        <image href="/pollybase-symbol-transparent.png" x="190" y="12" width="40" height="40" />
      </>;
  }
}

export default function TourScene({ chapter }: { chapter: TourChapter }) {
  return <svg viewBox="0 0 420 156" fontSize="12" fontFamily="ui-monospace, monospace" focusable="false">
    <defs>
      <linearGradient id="tour-glass" x2=".4" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#dedffc" /></linearGradient>
      <linearGradient id="tour-side"><stop stopColor="#fff" stopOpacity=".5" /><stop offset=".48" stopColor="white" stopOpacity="0" /><stop offset=".55" stopColor="#121456" stopOpacity=".28" /><stop offset="1" stopColor="#121456" stopOpacity="0" /></linearGradient>
      <linearGradient id="tour-fade" x2="0" y2="1"><stop stopColor="#9185ff" stopOpacity=".6" /><stop offset="1" stopColor="#9185ff" stopOpacity="0" /></linearGradient>
    </defs>
    <Illustration chapter={chapter} />
  </svg>;
}
