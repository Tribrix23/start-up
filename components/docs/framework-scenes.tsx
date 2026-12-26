import type { CSSProperties, ReactNode } from "react";
import { Playback } from "./framework-playback";
import s from "./framework-motion.module.css";

const wait = (seconds: number) => ({ animationDelay: seconds + "s" });
const move = (dx: number, dy: number, seconds: number) =>
  ({ "--dx": dx + "px", "--dy": dy + "px", ...wait(seconds) }) as CSSProperties;
const notes = ["Buy tea", "Book train", "Team notes"];
function Line({
  d,
  delay = 0,
  color = "#6659ed",
  duration = 1,
}: {
  d: string;
  delay?: number;
  color?: string;
  duration?: number;
}) {
  return (
    <path
      d={d}
      stroke={color}
      fill="none"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={s.trace}
      style={{ ...wait(delay), animationDuration: duration + "s" }}
      pathLength={1}
    />
  );
}
function Sheet({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return <rect className={s.sheet} x={x} y={y} width={w} height={h} rx="11" />;
}
function Badge({
  x,
  y,
  children,
  delay = 0,
  warn = false,
}: {
  x: number;
  y: number;
  children: ReactNode;
  delay?: number;
  warn?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={s.zoom} style={wait(delay)}>
        <rect
          x="-58"
          y="-15"
          width="116"
          height="30"
          rx="8"
          fill={warn ? "#fff1e5" : "#e1f8ef"}
          stroke={warn ? "#f6d5bc" : "#bcebdc"}
        />
        <text y="5" textAnchor="middle" className={warn ? s.orange : s.green}>
          {children}
        </text>
      </g>
    </g>
  );
}

function ListLoad({ failed }: { failed: boolean }) {
  return (
    <>
      <Sheet x={62} y={12} w={324} h={160} />
      <text x="82" y="40">
        My notes
      </text>
      <g transform="translate(352 35)">
        <path
          className={s.spin}
          d="M8 0a8 8 0 1 1-3-6l2 2m0-5v5h-5"
          strokeWidth="2"
          stroke="#574edb"
          fill="none"
        />
      </g>
      <path d="M62 53H386" stroke="#e2e7f5" />
      <g className={s.vanish} style={wait(1.04)}>
        {notes.map((name, i) => (
          <rect
            key={name}
            x="83"
            y={70 + 34 * i}
            width={190 - i * 28}
            height="13"
            rx="5"
            fill="#dfe4f4"
            className={s.pulse}
          />
        ))}
      </g>
      {failed ? (
        <>
          <text x="224" y="94" textAnchor="middle" className={s.enter} style={wait(1.25)}>
            Couldn’t load notes
          </text>
          <Badge x={224} y={129} delay={1.45} warn>
            Retry
          </Badge>
        </>
      ) : (
        notes.map((note, i) => (
          <g className={s.enter} style={wait(1.24 + i * 0.16)} key={note}>
            <rect x="82" y={68 + i * 34} width="16" height="16" rx="4" fill="#f0efff" stroke="#ada8f8" />
            <text x="111" y={81 + i * 34}>
              {note}
            </text>
            <path d={`M349 ${71 + i * 34}l5 5-5 5`} fill="none" stroke="#7986ac" />
          </g>
        ))
      )}
    </>
  );
}

function Timeline({ android = false }: { android?: boolean }) {
  return (
    <>
      <Sheet x={12} y={12} w={424} h={160} />
      <text x="33" y="42" className={s.muted}>
        {android ? "Work on two threads" : "Two requests, one view"}
      </text>
      <path d="M26 55H422" stroke="#e0e6f4" />
      {[0, 1].map((i) => (
        <g key={i}>
          <text x="33" y={90 + i * 48}>
            {android ? ["Main", "IO"][i] : ["First", "Retry"][i]}
          </text>
          <path stroke="#edf0fa" d={`M104 ${85 + i * 48}H405`} strokeWidth={16} strokeLinecap="round" />
        </g>
      ))}
      {android ? (
        <>
          {Array.from({ length: 12 }, (_, i) => (
            <rect
              key={i}
              className={s.enter}
              x={98 + i * 26}
              y="77"
              width="17"
              height="16"
              rx="4"
              fill={i >= 10 ? "#119e81" : "#9e97fa"}
              style={wait(i * 0.2)}
            />
          ))}
          <Line d="M123 95V119l-5-5m5 5 5-5" duration={0.3} delay={0.18} />
          <rect
            x="123"
            y="124"
            width="224"
            height="18"
            rx="6"
            fill="#7668eb"
            className={s.expand}
            style={{ animationDuration: "1.45s", ...wait(0.4) }}
          />
          <Line d="M347 120V95l-5 5m5-5 5 5" duration={0.34} delay={1.83} color="#138569" />
        </>
      ) : (
        <>
          <rect className={s.expand} x="98" y="77" width="119" height="16" rx="6" fill="#ada9f9" />
          <Line d="M224 78l14 14m0-14-14 14" duration={0.35} delay={0.9} color="#bb602b" />
          <text x="259" y="90" className={s.enter} style={wait(1.15)}>
            Cancelled
          </text>
          <rect
            className={s.expand}
            x="228"
            y="125"
            width="147"
            height="16"
            rx="6"
            fill="#36b498"
            style={wait(0.95)}
          />
          <Line d="M386 132l6 6 11-12" color="#008266" delay={1.81} duration={0.35} />
        </>
      )}
    </>
  );
}

function Boundary({ denied }: { denied: boolean }) {
  return (
    <>
      <Sheet x={16} y={23} w={155} h={138} />
      <rect
        x="222"
        y="9"
        width="210"
        height="166"
        rx="14"
        fill="#eeedff"
        stroke="#a6a3f6"
        strokeDasharray="4 4"
      />
      <text x="32" y="49">
        Browser
      </text>
      <text x="240" y="35" className={s.ink}>
        Server only
      </text>
      <rect x="239" y="49" rx="8" width="176" height="45" fill="white" />
      <text x="252" y="76">
        GET /api/notes
      </text>
      <Line d="M42 72H234l-7-6m7 6-7 6" />
      <g className={s.enter} style={wait(0.8)}>
        <circle cx="258" cy="126" r="6" stroke="#574edb" strokeWidth="2" fill="none" />
        <path d="M264 126h17m-5 0v5m4-5v3" strokeWidth="2" stroke="#574edb" />
        <text x="289" y="131">
          Cluster key
        </text>
      </g>
      <Line d="M239 91C207 91 208 121 170 121" delay={1.2} color={denied ? "#d67930" : "#0c9976"} />
      <Badge x={94} y={121} warn={denied} delay={2}>
        {denied ? "403" : "200 · JSON"}
      </Badge>
    </>
  );
}

function Fields() {
  return (
    <>
      {["Database row", "JSON response"].map((v, i) => (
        <text key={v} x={42 + i * 224} y="30">
          {v}
        </text>
      ))}
      {["id", "title", "internal"].map((name, i) => (
        <g key={name}>
          <rect x="40" y={42 + 45 * i} width="137" height="34" rx="7" fill="white" stroke="#d6ddf2" />
          <text x="54" y={64 + 45 * i}>
            {name}
          </text>
          {i < 2 ? (
            <g className={s.flight} style={move(-224, 0, 0.2 + i * 0.35)}>
              <rect
                x="264"
                y={42 + 45 * i}
                width="137"
                height="34"
                rx="7"
                fill="#e1f8ef"
                stroke="#bcebdc"
              />
              <text className={s.green} x="278" y={64 + 45 * i}>
                {name}
              </text>
            </g>
          ) : (
            <g className={s.enter} style={wait(1.25)}>
              <text x="264" y="153" className={s.muted}>
                Omitted
              </text>
            </g>
          )}
        </g>
      ))}
      <path d="M220 40v132" stroke="#a99df5" strokeDasharray="4 5" />
      <Line d="M211 141l18 18m0-18-18 18" color="#d57832" delay={1} duration={0.35} />
    </>
  );
}

function Filter({ query }: { query: string }) {
  const hits = notes.filter((n) => n.toLowerCase().includes(query));
  return (
    <>
      <Sheet x={52} y={11} w={344} h={160} />
      <rect x="68" y="24" width="312" height="37" rx="8" fill="#f6f7ff" stroke="#b4b2f8" />
      <circle cx="88" cy="40" r="7" fill="none" stroke="#6866a5" strokeWidth="1.7" />
      <path d="M93 45l6 6" stroke="#6866a5" strokeWidth="2" />
      <text x="110" y="47" className={s.type}>
        {query}
      </text>
      <text x="365" y="47" textAnchor="end" className={s.ink}>
        {hits.length} of 3
      </text>
      {notes.map((n, i) => {
        const pos = hits.indexOf(n);
        return (
          <g
            key={n}
            className={pos === -1 ? s.vanish : s.flight}
            style={pos === -1 ? wait(0.82) : move(0, (i - pos) * 30, 0.95)}
          >
            <circle cx="86" cy={86 + 30 * (pos < 0 ? i : pos)} r="4" fill="#32b590" />
            <text x="103" y={91 + 30 * (pos < 0 ? i : pos)}>
              {n}
            </text>
          </g>
        );
      })}
    </>
  );
}

function Proxy({ dev }: { dev: boolean }) {
  return (
    <>
      <Sheet x={29} y={18} w={390} h={51} />
      <circle cx="49" cy="43" r="4" fill="#a6a8c7" />
      <circle cx="63" cy="43" r="4" fill="#c3c5db" />
      <text x="86" y="49" className={s.ink}>
        {dev ? "localhost:5173" : "app.example.com"}
      </text>
      <text x="390" y="49" textAnchor="end">
        /api/notes
      </text>
      <path d="M224 69v28H117v32M224 97H331v32" fill="none" stroke="#c8cced" strokeWidth="2" />
      <Line d="M224 69v28H117v32" duration={0.68} />
      <Line d="M224 69v28H331v32" delay={0.56} color="#099576" />
      <Sheet x={28} y={125} w={178} h={42} />
      <Sheet x={242} y={125} w={178} h={42} />
      <text x="117" y="151" textAnchor="middle" className={s.ink}>
        {dev ? "Vite · UI" : "Static files"}
      </text>
      <text x="331" y="151" textAnchor="middle" className={s.green}>
        {dev ? "API · port 8000" : "App server"}
      </text>
    </>
  );
}

function Load() {
  return (
    <>
      <Sheet x={18} y={22} w={172} h={139} />
      <text x="34" y="48">
        +server.js
      </text>
      <rect x="32" y="61" width="142" height="83" rx="9" fill="#f2f2ff" />
      <text x="46" y="86" className={s.ink}>
        [
      </text>
      <text x="63" y="107" className={s.ink}>
        {"{ id, title }"}
      </text>
      <text x="46" y="131" className={s.ink}>
        ]
      </text>
      <Sheet x={256} y={12} w={174} h={160} />
      <text x="270" y="40">
        +page.svelte
      </text>
      <Line d="M190 101H248l-7-6m7 6-7 6" />
      <g className={s.flight} style={move(-226, 0, 0.58)}>
        <rect x="269" y="56" width="147" height="101" rx="8" fill="#efeeff" />
        <text x="281" y="82">
          data
        </text>
        <rect x="281" y="94" width="123" height="51" rx="7" fill="white" />
        <text x="291" y="124" className={s.ink}>
          data · [note]
        </text>
      </g>
    </>
  );
}

function Session({ expired }: { expired: boolean }) {
  return (
    <>
      <g transform="translate(114 90)">
        <circle r="58" fill="white" stroke="#e2e5fa" strokeWidth="8" />
        <circle
          r="58"
          fill="none"
          transform="rotate(-90)"
          pathLength={1}
          className={expired ? s.clock : s.trace}
          stroke={expired ? "#d88039" : "#6256e7"}
          strokeWidth="8"
          strokeLinecap="round"
          style={expired ? { strokeDasharray: 1, strokeDashoffset: 0.92 } : undefined}
        />
        <text textAnchor="middle" y="-4">
          Session
        </text>
        <text textAnchor="middle" y="18" className={expired ? s.orange : s.green}>
          {expired ? "Expired" : "Active"}
        </text>
      </g>
      <Line d="M181 90H243l-6-6m6 6-6 6" delay={expired ? 1.6 : 0.85} duration={0.45} />
      <Sheet x={249} y={37} w={169} h={106} />
      <text x="333" y="68" textAnchor="middle">
        GET /api/notes
      </text>
      <Badge x={333} y={104} warn={expired} delay={expired ? 2.04 : 1.31}>
        {expired ? "401 · Sign in" : "200 · Notes"}
      </Badge>
    </>
  );
}

function Rebuild() {
  return (
    <>
      <text x="32" y="31">
        Widget builds
      </text>
      {[0, 1, 2].map((i) => (
        <g key={i} className={s.enter} style={wait(i * 0.6)}>
          <rect x={32 + i * 137} y="45" width="110" height="38" rx="8" fill="white" stroke="#c8cff3" />
          <text x={87 + i * 137} y="69" textAnchor="middle">
            build #{i + 1}
          </text>
          <Line
            d={`M${87 + i * 137} 83 Q${87 + i * 137} 103 224 111 V127`}
            duration={0.5}
            delay={i * 0.6 + 0.2}
          />
        </g>
      ))}
      <rect x="108" y="126" width="232" height="40" rx="10" fill="#e0f7f2" stroke="#98d8c9" />
      <text x="224" y="151" textAnchor="middle" className={s.green}>
        1 Future · 1 request
      </text>
    </>
  );
}

function Phone({ refresh, empty }: { refresh: boolean; empty: boolean }) {
  return (
    <>
      <Sheet x={106} y={6} w={236} h={172} />
      <rect x="196" y="13" width="56" height="5" rx="3" fill="#d5daea" />
      <text x="125" y="46" fontSize="18">
        Notes
      </text>
      {refresh && (
        <g transform="translate(222 64)">
          <g className={s.vanish} style={wait(1.41)}>
            <circle
              r="8"
              fill="none"
              stroke="#6256e7"
              strokeWidth="2.5"
              strokeDasharray="36 26"
              className={s.spin}
            />
          </g>
        </g>
      )}
      {empty ? (
        <g className={s.zoom}>
          <text x="224" y="98" textAnchor="middle">
            No notes yet
          </text>
          <text x="224" y="122" className={s.muted} textAnchor="middle">
            Start a new list
          </text>
        </g>
      ) : (
        <g className={refresh ? s.swipe : undefined}>
          {notes.slice(0, refresh ? 2 : 3).map((n, i) => (
            <g key={n} className={refresh ? undefined : s.enter} style={wait(0.35 + i * 0.23)}>
              <path d={`M125 ${57 + 35 * i}h198`} stroke="#e2e6f2" />
              <text x="127" y={81 + 35 * i}>
                {n}
              </text>
            </g>
          ))}
        </g>
      )}
      {refresh && (
        <g className={s.enter} style={wait(1.67)}>
          <path d="M125 127h198" stroke="#e2e6f2" />
          <text x="127" y="151" className={s.green}>
            Team notes
          </text>
        </g>
      )}
      <rect x="196" y="166" width="56" height="4" rx="2" fill="#b6bdd3" />
    </>
  );
}

function Staff({ guest }: { guest: boolean }) {
  return (
    <>
      <Sheet x={40} y={12} w={368} h={159} />
      <text x="60" y="41">
        GET /api/notes
      </text>
      <path d="M40 55H408" stroke="#dce0f5" />
      {["Authenticated", "Active staff", "Read database"].map((label, i) => (
        <g key={label}>
          <text x="89" y={84 + i * 32} className={guest && i === 2 ? s.muted : undefined}>
            {label}
          </text>
          <rect x="61" y={70 + i * 32} width="16" height="16" rx="4" stroke="#b9c1e8" fill="#f7f8ff" />
          {guest && i === 1 ? (
            <Line d="M65 106l8 8m0-8-8 8" color="#c65f28" delay={0.8} duration={0.35} />
          ) : (
            (!guest || !i) && (
              <Line
                d={`M64 ${78 + i * 32}l4 4 8-10`}
                color="#0c8d70"
                delay={i * 0.5 + 0.2}
                duration={0.38}
              />
            )
          )}
        </g>
      ))}
      <g transform="translate(326 107) rotate(-9)">
        <g className={s.seal} style={wait(guest ? 1.25 : 1.7)}>
          <rect
            x="-57"
            y="-22"
            width="114"
            height="44"
            rx="6"
            stroke={guest ? "#d47036" : "#119675"}
            fill={guest ? "#fff3ed" : "#e6fcf2"}
            strokeWidth="2"
          />
          <text textAnchor="middle" className={guest ? s.orange : s.green} y="5">
            {guest ? "403 Denied" : "200 OK"}
          </text>
        </g>
      </g>
    </>
  );
}

const scenes = {
  react: {
    title: "Render a list",
    frames: [
      {
        label: "Success",
        caption:
          "The hook starts with loading enabled. The response replaces the placeholders with three notes.",
        art: <ListLoad failed={false} />,
      },
      {
        label: "Failure",
        caption:
          "A failed request switches to a retry action. The user can load the list again without leaving the page.",
        art: <ListLoad failed />,
      },
    ],
  },
  cancel: {
    title: "Reload before a request finishes",
    frames: [
      {
        label: "",
        caption:
          "Changing the resource or reloading cancels the previous request. Only the current result updates the list.",
        art: <Timeline />,
      },
    ],
  },
  boundary: {
    title: "Route permissions",
    frames: [
      {
        label: "Admin",
        caption:
          "The server checks the session, reads the notes and returns JSON. The cluster key stays on the server.",
        art: <Boundary denied={false} />,
      },
      {
        label: "Guest",
        caption:
          "The handler rejects the request before reading the table. The browser receives a 403 response.",
        art: <Boundary denied />,
      },
    ],
  },
  fields: {
    title: "Choose the response fields",
    frames: [
      {
        label: "",
        caption:
          "The handler copies id and title into the response. An extra column such as internal stays on the server.",
        art: <Fields />,
      },
    ],
  },
  filter: {
    title: "Filter the loaded notes",
    frames: [
      {
        label: "tea",
        caption:
          "Two titles contain “tea” after lowercasing. Filtering happens on the device without fetching another list.",
        art: <Filter query="tea" />,
      },
      {
        label: "boo",
        caption:
          "Only “Book train” contains “boo”. The computed list changes while the original three notes remain available.",
        art: <Filter query="boo" />,
      },
    ],
  },
  proxy: {
    title: "Request paths",
    frames: [
      {
        label: "Development",
        caption: "Vite serves the page and proxies /api/notes to the local backend on port 8000.",
        art: <Proxy dev />,
      },
      {
        label: "Production",
        caption:
          "The deployment serves the app and forwards /api to your server. The development proxy is no longer running.",
        art: <Proxy dev={false} />,
      },
    ],
  },
  load: {
    title: "From endpoint to page data",
    frames: [
      {
        label: "",
        caption:
          "The endpoint returns an array. The load helper wraps it in a data property, so the page reads data.data.",
        art: <Load />,
      },
    ],
  },
  session: {
    title: "Application session",
    frames: [
      {
        label: "Active",
        caption:
          "The callback supplies a valid session for this request. Your application verifies the token before reading notes.",
        art: <Session expired={false} />,
      },
      {
        label: "Expired",
        caption:
          "An expired session can lead to a 401. Refresh the application session before loading the list again.",
        art: <Session expired />,
      },
    ],
  },
  future: {
    title: "Rebuilds and requests",
    frames: [
      {
        label: "",
        caption:
          "A rebuild can reuse the same Future. Save it in state and replace it only when a new request is needed.",
        art: <Rebuild />,
      },
    ],
  },
  flutter: {
    title: "Render a completed Future",
    frames: [
      {
        label: "With data",
        caption: "Once the Future completes, the list builds one row per note.",
        art: <Phone refresh={false} empty={false} />,
      },
      {
        label: "Empty",
        caption: "An empty result is still a successful request. Show a useful empty state.",
        art: <Phone refresh={false} empty />,
      },
    ],
  },
  threads: {
    title: "Main and IO dispatchers",
    frames: [
      {
        label: "",
        caption:
          "The purple ticks show UI work while the network request runs on IO. The green ticks show the screen drawing the result.",
        art: <Timeline android />,
      },
    ],
  },
  ios: {
    title: "Pull to refresh",
    frames: [
      {
        label: "",
        caption:
          "The two existing notes stay visible while the refresh runs. A successful response adds the third note.",
        art: <Phone refresh empty={false} />,
      },
    ],
  },
  staff: {
    title: "Check a Django request",
    frames: [
      {
        label: "Staff",
        caption:
          "The active staff user passes both checks. Django loads the list and returns the allowed fields.",
        art: <Staff guest={false} />,
      },
      {
        label: "Member",
        caption: "A signed-in user without staff status receives 403. The view skips the database call.",
        art: <Staff guest />,
      },
    ],
  },
};
export function Demo({ scene }: { scene: keyof typeof scenes }) {
  return <Playback {...scenes[scene]} />;
}
