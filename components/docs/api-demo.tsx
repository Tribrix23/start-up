import type { CSSProperties, ReactNode } from "react";
import { Playback } from "./framework-playback";
import s from "./framework-motion.module.css";

const violet = "#6256ed",
  mint = "#109775",
  border = "#dce2f2";
const delay = (seconds: number) => ({ animationDelay: seconds + "s" });
function move(x: number, y: number, start: number) {
  return { ...delay(start), "--dx": x + "px", "--dy": y + "px" } as CSSProperties;
}
function Line({ d, start = 0, color = violet }: { d: string; start?: number; color?: string }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      pathLength={1}
      className={s.trace}
      style={delay(start)}
    />
  );
}
function Tile({
  x,
  y,
  w,
  children,
  accent = false,
}: {
  x: number;
  y: number;
  w: number;
  children: ReactNode;
  accent?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {accent ? (
        <rect width={w} height="40" rx="10" fill={violet} />
      ) : (
        <rect className={s.sheet} width={w} height="40" rx="10" />
      )}
      <text x={w / 2} y="25" textAnchor="middle" fill={accent ? "white" : "#293953"}>
        {children}
      </text>
    </g>
  );
}
function Result({ x, y, ok = true, start = 0.9 }: { x: number; y: number; ok?: boolean; start?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={s.seal} style={delay(start)}>
        <circle r="11" fill={ok ? mint : "#c05632"} />
        <path
          d={ok ? "M-5 0l3 3 7-7" : "M-4-4l8 8m0-8-8 8"}
          fill="none"
          stroke="white"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}
function frame(label: string, caption: string, art: ReactNode) {
  return { label, caption, art };
}

function scope(write: boolean) {
  return frame(
    write ? "Insert" : "Select",
    write
      ? "A read-only key lacks gateway:write. This insert stops before reaching the table."
      : "A select request uses POST and needs gateway:read. The key grants it.",
    <>
      <Tile x={102} y={10} w={244}>
        Key grants gateway:read
      </Tile>
      <Line d="M224 50V112" start={0.15} />
      <Tile x={14} y={92} w={110}>
        POST
      </Tile>
      <Line d="M124 112H149" />
      <Tile x={149} y={92} w={150} accent>
        {write ? "gateway:write" : "gateway:read"}
      </Tile>
      <Line d="M299 112H336" start={0.65} color={write ? "#c05632" : mint} />
      <g className={s.enter} style={delay(0.86)}>
        <Tile x={336} y={92} w={98}>
          {write ? "403" : "Allowed"}
        </Tile>
      </g>
      <Result x={385} y={92} ok={!write} />
      <text x="69" y="156" textAnchor="middle" className={s.muted}>
        {write ? "Insert row" : "Read rows"}
      </text>
    </>,
  );
}

function url(tables: boolean) {
  const path = tables ? "/v1/tables" : "/v1/databases";
  return frame(
    tables ? "Tables" : "Databases",
    "Keep the endpoint from Connect. Append " +
      path +
      " once to list " +
      (tables ? "logical tables." : "database connections."),
    <>
      <g textAnchor="middle" className={s.muted}>
        <text x="129" y="28">
          Cluster URL
        </text>
        <text x="344" y="28">
          API path
        </text>
      </g>
      <Tile x={25} y={40} w={208}>
        $POLLYBASE_URL
      </Tile>
      <Tile x={269} y={40} w={150} accent>
        {path}
      </Tile>
      <Line d="M129 80v8q0 16 16 16h62q17 0 17 17M344 80v8q0 16-16 16h-87q-17 0-17 17" />
      <g className={s.enter} style={delay(0.74)}>
        <Tile x={36} y={121} w={376}>
          GET $POLLYBASE_URL{path}
        </Tile>
      </g>
    </>,
  );
}

function target(report: boolean) {
  const name = report ? "reports" : "notes-dev";
  return frame(
    report ? "Reports" : "Notes",
    "The databaseId selects " +
      name +
      ". Both connections expose demo_notes, so the name alone is ambiguous.",
    <>
      <Tile x={12} y={72} w={147}>
        demo_notes
      </Tile>
      {[false, true].map((b, i) => {
        const y = 42 + i * 100;
        const d = `M159 92H181C220 92 192 ${y} 237 ${y}H265`;
        return (
          <g key={i}>
            <path d={d} stroke={border} strokeWidth="3" fill="none" />
            {report === b && <Line d={d} />}
            <rect x="265" y={y - 33} width="166" height="66" rx="11" className={s.sheet} />
            <text x="282" y={y - 5} className={report === b ? s.ink : s.muted}>
              {b ? "reports" : "notes-dev"}
            </text>
            <text x="282" y={y + 17} className={s.muted}>
              demo_notes
            </text>
            {report === b && <Result x={407} y={y} />}
          </g>
        );
      })}
      <text x="85" y="59" textAnchor="middle" className={s.ink}>
        Table name
      </text>
    </>,
  );
}

function columns(id: boolean) {
  return frame(
    id ? "ID + title" : "Title only",
    id
      ? "Include the ID so an editor can target one row even when two notes have the same title."
      : "Only the requested title leaves the table. The ID stays in the database.",
    <>
      <rect x="20" y="18" width="408" height="63" rx="10" className={s.sheet} />
      <path d="M160 18V81M20 49H428" stroke={border} />
      <g textAnchor="middle">
        <text x="90" y="39" className={s.muted}>
          id
        </text>
        <text x="294" y="39" className={s.muted}>
          title
        </text>
        <text x="90" y="70">
          2222…
        </text>
        <text x="294" y="70">
          First draft
        </text>
      </g>
      {id && <Line d="M90 81v34m-5-5 5 5 5-5" />}
      <Line d={id ? "M294 81v34m-5-5 5 5 5-5" : "M294 81c0 25-70 9-70 34m-5-5 5 5 5-5"} />
      <g className={s.flight} style={move(0, -30, 0.55)}>
        <Tile x={id ? 20 : 120} y={122} w={208} accent>
          {id ? "2222…" : "First draft"}
        </Tile>
        {id && (
          <Tile x={232} y={122} w={196} accent>
            First draft
          </Tile>
        )}
      </g>
    </>,
  );
}

function filter(both: boolean) {
  return frame(
    both ? "Both filters" : "Pattern",
    both
      ? "Only First draft passes both tests. The second condition excludes Final draft."
      : "The pattern %draft% matches two titles. Ideas has no matching text.",
    <>
      <rect x="18" y="12" width="412" height="160" rx="12" className={s.sheet} />
      <g className={s.muted}>
        <text x="40" y="39">
          Title
        </text>
        <text x="202" y="39">
          %draft%
        </text>
        <text x="307" y="39">
          ≠ Final draft
        </text>
      </g>
      <path d="M18 50H430" stroke={border} />
      {["First draft", "Final draft", "Ideas"].map((name, i) => (
        <g key={name} transform={`translate(0 ${71 + 38 * i})`}>
          {i < (both ? 1 : 2) && (
            <rect
              x="27"
              y="-16"
              width="394"
              height="32"
              rx="7"
              className={s.expand}
              style={delay(0.65)}
              fill="#e8f8f3"
            />
          )}
          <text x="40" y="5">
            {name}
          </text>
          <Result x={232} y={0} ok={i !== 2} start={i * 0.14} />
          {both ? (
            <Result x={354} y={0} ok={i !== 1} start={0.45 + i * 0.14} />
          ) : (
            <path stroke="#aab4c7" d="M348 0h12" />
          )}
        </g>
      ))}
    </>,
  );
}

function scan() {
  return frame(
    "Scan",
    "The gateway compares rows from both shards before returning the first two titles in alphabetical order.",
    <>
      {["A", "B"].map((name, i) => (
        <g key={name}>
          <Tile x={16} y={23 + 94 * i} w={104}>
            Shard {name}
          </Tile>
          <Line d={i ? "M120 137H150Q180 137 180 90" : "M120 43H150Q180 43 180 90"} />
        </g>
      ))}
      <rect x="180" y="8" width="251" height="168" rx="12" className={s.sheet} />
      <rect
        x="191"
        y="18"
        width="229"
        height="73"
        rx="7"
        fill="#edebff"
        className={s.expand}
        style={delay(1.1)}
      />
      {["Agenda", "Brief", "Draft", "Ideas"].map((name, i) => (
        <g
          key={name}
          className={s.flight}
          style={move(-93, (i % 2 ? 137 : 43) - (39 + 36 * i), 0.28 + i * 0.13)}
        >
          <text x="211" y={42 + 36 * i}>
            {name}
          </text>
          <text x="383" y={42 + 36 * i} className={s.ink}>
            {i % 2 ? "B" : "A"}
          </text>
        </g>
      ))}
    </>,
  );
}

function change(index: number) {
  const title = index === 0 ? "First draft" : "Ready for review";
  return frame(
    ["Insert", "Update", "Delete"][index],
    [
      "A new note gets a unique ID. Keep that ID to verify the insert.",
      "The title changes while the ID stays the same. The old title was the write condition.",
      "Only the matching key and title are removed. The other note remains.",
    ][index],
    <>
      <rect x="26" y="16" width="396" height="152" rx="12" className={s.sheet} />
      <text x="47" y="44" className={s.muted}>
        ID
      </text>
      <text x="158" y="44" className={s.muted}>
        Title
      </text>
      <path d="M26 56H422M26 108H422" stroke={border} />
      <text x="47" y="87">
        1111…
      </text>
      <text x="158" y="87">
        Agenda
      </text>
      {index === 2 && (
        <text x="224" y="144" className={s.muted} textAnchor="middle">
          1 row remaining
        </text>
      )}
      <g className={[s.enter, s.pulse, s.vanish][index]} style={delay(0.38)}>
        <rect x="32" y="113" width="384" height="49" rx="7" fill={index === 2 ? "#ffebe5" : "#efedff"} />
        <text x="47" y="143">
          2222…
        </text>
        <text x="158" y="143" className={s.ink}>
          {title}
        </text>
        <Result x={390} y={137} ok={index !== 2} start={0.24} />
      </g>
    </>,
  );
}

function pages(i: number) {
  return frame(
    "Page " + (i + 1),
    [
      "The first two titles are returned. Keep the response cursor to continue.",
      "The next request uses the previous cursor and the same sort. Two more rows arrive.",
      "One title remains. The empty cursor ends the list.",
    ][i],
    <>
      <text x="21" y="32" className={s.muted}>
        title ↑
      </text>
      <text x="425" y="32" className={s.ink} textAnchor="end">
        limit = 2
      </text>
      <g className={s.flight} style={move(i ? -164 : 0, i ? 0 : -12, 0.08)}>
        <rect
          x={19 + i * 164}
          y="51"
          width={i === 2 ? 81 : 164}
          height="62"
          rx="12"
          stroke={violet}
          fill="#e9e6ff"
          strokeWidth="2"
        />
      </g>
      {["Agenda", "Brief", "Draft", "Ideas", "Plan"].map((t, j) => (
        <Tile key={t} x={24 + j * 82} y={62} w={72} accent={Math.floor(j / 2) === i}>
          {t}
        </Tile>
      ))}
      <g className={s.enter} style={delay(0.88)}>
        <text x="224" y="151" textAnchor="middle" className={s.green}>
          {i === 2 ? 'nextCursor = ""' : "nextCursor → Page " + (i + 2)}
        </text>
      </g>
    </>,
  );
}

function queue(busy: boolean) {
  return frame(
    busy ? "At capacity" : "Brief burst",
    busy
      ? "The last two slots stay busy through the queue deadline. C receives a 429 response."
      : "C waits while A and B occupy the last two slots. Once A finishes, C takes the free slot.",
    <>
      <rect x="13" y="10" width="422" height="164" rx="13" className={s.sheet} />
      {["A", "B", "C"].map((n, i) => (
        <g key={n} transform={`translate(0 ${29 + i * 46})`}>
          <text x="35" y="21">
            {n}
          </text>
          <rect x="62" width="350" height="30" rx="6" fill="#f0f2fa" />
          <rect
            x={i === 2 ? 106 : 62}
            width={i === 2 ? (busy ? 196 : 98) : i === 1 ? 333 : busy ? 300 : 142}
            height="30"
            rx="6"
            fill={i === 2 ? "#ffe6c9" : violet}
            className={s.expand}
            style={delay(i * 0.19)}
          />
          <text
            x={i === 2 ? 121 : 76}
            y="21"
            fill={i === 2 ? "#924015" : "white"}
            className={s.enter}
            style={delay(0.55)}
          >
            {i === 2 ? "Waiting" : "Running"}
          </text>
        </g>
      ))}
      <g className={s.enter} style={delay(1.32)}>
        <rect
          x={busy ? 304 : 206}
          y="121"
          width={busy ? 108 : 165}
          height="30"
          rx="6"
          fill={busy ? "#ac4b28" : mint}
        />
        <text x={busy ? 322 : 225} y="142" fill="white">
          {busy ? "429" : "Running"}
        </text>
      </g>
    </>,
  );
}

function waits() {
  return frame(
    "Backoff",
    "Example without a server hint. After two busy responses, the client waits longer before its final read.",
    <>
      <path d="M49 92H392" stroke={border} strokeWidth="3" />
      <Line d="M49 92H180" start={0.25} />
      <Line d="M180 92H392" start={1.24} color={mint} />
      {[49, 180, 392].map((x, i) => (
        <g key={x} transform={`translate(${x} 92)`}>
          <g className={s.zoom} style={delay(i * 1.02)}>
            <circle r="26" fill={i === 2 ? mint : "#fff1e7"} stroke={i === 2 ? mint : "#f6caa9"} />
            <text textAnchor="middle" y="5" fill={i === 2 ? "white" : "#924015"}>
              {i === 2 ? "200" : "429"}
            </text>
            <text y="55" textAnchor="middle">
              {i ? "Retry " + i : "Read"}
            </text>
          </g>
        </g>
      ))}
      <text x="114" y="48" textAnchor="middle" className={s.muted}>
        250 ms
      </text>
      <text x="286" y="48" textAnchor="middle" className={s.muted}>
        480 ms
      </text>
    </>,
  );
}

function errors(write: boolean) {
  return frame(
    write ? "Write" : "Read",
    write
      ? "The reply was lost. Read the row by its key to check whether the change took effect."
      : "A busy read can wait for capacity, then make a bounded retry.",
    <>
      <Tile x={127} y={10} w={194} accent>
        {write ? "No reply to update" : "429 on select"}
      </Tile>
      <Line d="M224 50v20m-4-4 4 4 4-4" />
      <g className={s.enter} style={delay(0.42)}>
        <Tile x={127} y={72} w={194}>
          {write ? "Look up the row" : "Check Retry-After"}
        </Tile>
      </g>
      <Line d="M224 112v11H112v10M224 123H336v10" start={0.8} />
      <g className={s.enter} style={delay(1.42)}>
        <Tile x={12} y={134} w={200}>
          {write ? "Match → confirm" : "Time left → retry"}
        </Tile>
        <Tile x={236} y={134} w={200}>
          {write ? "Mismatch → review" : "Deadline → stop"}
        </Tile>
      </g>
    </>,
  );
}

const demos = {
  scope: ["A read-only key", [scope(false), scope(true)]],
  url: ["Build the request URL", [url(true), url(false)]],
  targets: ["Select a database", [target(false), target(true)]],
  columns: ["Choose columns", [columns(false), columns(true)]],
  filter: ["Match a title", [filter(false), filter(true)]],
  scan: ["Sort across shards", [scan()]],
  write: ["One row through three changes", [change(0), change(1), change(2)]],
  pages: ["Follow a cursor", [pages(0), pages(1), pages(2)]],
  queue: ["Two compute slots", [queue(false), queue(true)]],
  delay: ["Space out retries", [waits()]],
  errors: ["Choose a recovery step", [errors(false), errors(true)]],
} satisfies Record<string, [string, ReturnType<typeof frame>[]]>;

export function Demo({ scene }: { scene: keyof typeof demos }) {
  const [title, frames] = demos[scene];
  return <Playback title={title} frames={frames} />;
}
