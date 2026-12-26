import type { CSSProperties, ReactNode } from "react";
import { Playback } from "./framework-playback";
import s from "./framework-motion.module.css";

const purple = "#554ae4",
  green = "#0d8167",
  light = "#eef0ff",
  grey = "#596982",
  ink = "#253551",
  amber = "#ad4b16";
const at = (start: number) => ({ animationDelay: start + "s" });
function travel(dx: number, dy: number, start = 0) {
  return { ...at(start), "--dx": dx + "px", "--dy": dy + "px" } as CSSProperties;
}
function Panel({
  x,
  y,
  w,
  h,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  children?: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={h} rx="11" className={s.sheet} />
      {children}
    </g>
  );
}
function Label({
  x,
  y,
  children,
  color = ink,
  small = false,
}: {
  x: number;
  y: number;
  children: ReactNode;
  color?: string;
  small?: boolean;
}) {
  return (
    <text x={x} y={y + 5} fontSize={small ? 13 : 15} fill={color} textAnchor="middle">
      {children}
    </text>
  );
}
function Tag({
  x,
  y,
  w,
  children,
  color = purple,
}: {
  x: number;
  y: number;
  w: number;
  children: ReactNode;
  color?: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height="32" rx="8" fill={color} fillOpacity=".10" />
      <Label x={w / 2} y={16} color={color}>
        {children}
      </Label>
    </g>
  );
}
function Trace({ d, start = 0, color = purple }: { d: string; start?: number; color?: string }) {
  return (
    <path
      d={d}
      stroke={color}
      fill="none"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={s.trace}
      pathLength={1}
      style={at(start)}
    />
  );
}
function Check({ x, y, start = 0.75 }: { x: number; y: number; start?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={s.seal} style={at(start)}>
        <circle r="10" fill={green} />
        <path
          d="M-4 0l3 3 6-6"
          fill="none"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

function workspace(both: boolean) {
  return (
    <>
      <Panel x={14} y={15} w={420} h={154}>
        <Label x={75} y={23} color={grey}>
          Database
        </Label>
        <Label x={200} y={23} color={grey}>
          ID
        </Label>
        <Label x={326} y={23} color={grey}>
          Title
        </Label>
        <path d="M0 43H420M145 43V154" stroke="#dce3f2" />
        {["Launch plan", "Outline", "Launch plan"].slice(0, both ? 3 : 2).map((t, i) => (
          <g key={i} className={s.enter} style={at(0.24 * i)}>
            <Tag x={20} y={46 + 35 * i} w={106} color={i === 2 ? green : purple}>
              {i === 2 ? "reports" : "notes-dev"}
            </Tag>
            <Label x={200} y={62 + 35 * i}>
              {["a7…", "b2…", "e9…"][i]}
            </Label>
            <Label x={326} y={62 + 35 * i}>
              {t}
            </Label>
          </g>
        ))}
      </Panel>
    </>
  );
}
function identity(changed: boolean) {
  return (
    <>
      <Label x={224} y={22} color={grey}>
        public.demo_notes
      </Label>
      <Panel x={25} y={43} w={398} h={92}>
        <Label x={81} y={22} color={grey}>
          Primary key
        </Label>
        <Label x={273} y={22} color={grey}>
          Title
        </Label>
        <Tag x={18} y={43} w={126}>
          a71c…
        </Tag>
        <g className={s.enter} style={at(0.25)}>
          <Tag x={164} y={43} w={220} color={changed ? green : grey}>
            {changed ? "Launch plan reviewed" : "Review the launch plan"}
          </Tag>
        </g>
      </Panel>
      <Trace d="M106 120v23h45" start={0.3} />
      <Label x={239} y={151} color={purple}>
        Same note ID
      </Label>
    </>
  );
}
function script(fixed: boolean) {
  return (
    <>
      {["Create table", "Insert notes", "Create index"].map((t, i) => {
        const ok = fixed || i < 2;
        return (
          <g key={t} transform={`translate(0 ${13 + 55 * i})`}>
            <Panel x={31} y={0} w={386} h={46}>
              <Label x={26} y={23} color={grey}>
                {i + 1}
              </Label>
              <Label x={114} y={23}>
                {t}
              </Label>
              <g className={s.expand} style={at(i * 0.52)}>
                <rect x="200" y="20" width="42" height="5" rx="2" fill={ok ? green : amber} />
              </g>
              <g className={s.zoom} style={at(0.55 + i * 0.52)}>
                <Tag x={254} y={7} w={122} color={ok ? green : amber}>
                  {ok ? "Committed" : "Failed"}
                </Tag>
              </g>
            </Panel>
          </g>
        );
      })}
    </>
  );
}
function relations(id: boolean) {
  return (
    <>
      <Panel x={12} y={43} w={151} h={98}>
        <Label x={75} y={20}>
          categories
        </Label>
        <Tag x={10} y={39} w={131}>
          id = {id ? 8 : 7}
        </Tag>
        <Label x={75} y={84} color={grey} small>
          {id ? "Engineering" : "Design"}
        </Label>
      </Panel>
      <Panel x={271} y={15} w={164} h={154}>
        <Label x={82} y={20}>
          items
        </Label>
        {[7, 7, 8].map((n, i) => (
          <Tag key={i} x={8} y={37 + i * 37} w={148} color={(id ? 8 : 7) === n ? purple : grey}>
            category_id = {n}
          </Tag>
        ))}
      </Panel>
      {(id ? [142] : [68, 105]).map((y) => (
        <Trace key={y} d={`M153 98H190C225 98 224 ${y} 258 ${y}H279`} />
      ))}
    </>
  );
}
function nullable(filled: boolean) {
  return (
    <Panel x={21} y={17} w={406} h={150}>
      <Label x={90} y={25}>
        title
      </Label>
      <Label x={288} y={25} color={purple}>
        summary
      </Label>
      <path d="M0 48H406M175 0V150" stroke="#dce3f2" />
      {["Plan", "Outline"].map((title, i) => (
        <g key={title}>
          <Label x={90} y={76 + i * 46}>
            {title}
          </Label>
          <g className={s.flight} style={travel(44, 0, 0.24 * i)}>
            <Tag x={191} y={60 + i * 46} w={197} color={filled ? green : grey}>
              {filled ? ["Pick a date", "Draft chapters"][i] : "NULL"}
            </Tag>
          </g>
        </g>
      ))}
    </Panel>
  );
}
function csv(valid: boolean) {
  return (
    <>
      <Panel x={24} y={15} w={400} h={61}>
        <Label x={200} y={30}>
          {valid ? '"Review copy, then publish"' : "Review copy, then publish"}
        </Label>
      </Panel>
      <Trace
        d={valid ? "M224 76V110m-5-6 5 6 5-6" : "M224 76V90H117V110M224 90H331V110"}
        color={valid ? green : amber}
      />
      <g className={s.enter} style={at(0.6)}>
        {valid ? (
          <Tag x={86} y={116} w={276} color={green}>
            Review copy, then publish
          </Tag>
        ) : (
          <>
            <Tag x={20} y={116} w={194} color={amber}>
              Review copy
            </Tag>
            <Tag x={234} y={116} w={194} color={amber}>
              then publish
            </Tag>
          </>
        )}
        <Label x={224} y={165} color={valid ? green : amber} small>
          {valid ? "1 field • matches title" : "2 fields • 1 header"}
        </Label>
      </g>
    </>
  );
}
function migration(verified: boolean) {
  return (
    <>
      <Panel x={12} y={33} w={142} h={118}>
        <Label x={71} y={21}>
          Source
        </Label>
        <Tag x={11} y={39} w={120}>
          Note A
        </Tag>
        <Tag x={11} y={77} w={120}>
          Note B
        </Tag>
      </Panel>
      <Trace d="M154 92H288m-7-6 7 6-7 6" />
      <Label x={224} y={66} color={purple}>
        {verified ? "Compare" : "Copy"}
      </Label>
      <Panel x={294} y={33} w={142} h={118}>
        <Label x={71} y={21}>
          Destination
        </Label>
        {["Note A", "Note B"].map((t, i) => (
          <g
            key={t}
            className={verified ? s.enter : s.flight}
            style={verified ? at(0) : travel(-282, 0, 0.34 * i)}
          >
            <Tag x={11} y={39 + i * 38} w={120} color={verified ? green : purple}>
              {t}
            </Tag>
          </g>
        ))}
      </Panel>
      {verified && (
        <>
          <Check x={224} y={119} />
          <Label x={224} y={159} color={green}>
            Content verified
          </Label>
        </>
      )}
    </>
  );
}

function placement(mirror: boolean) {
  return (
    <>
      <Label x={224} y={21} color={grey}>
        4 logical records
      </Label>
      {[0, 1].map((i) => (
        <Panel key={i} x={14 + i * 218} y={42} w={202} h={123}>
          <Label x={101} y={22}>
            Database {i ? "B" : "A"}
          </Label>
          {[1, 2, 3, 4].map((n, j) => {
            const active = mirror || i === j % 2;
            return (
              <g key={n} className={s.flight} style={travel(109 - i * 218, -45, 0.15 * j)}>
                {active ? (
                  <Tag
                    x={15 + (j % 2) * 89}
                    y={41 + Math.floor(j / 2) * 38}
                    w={82}
                    color={j % 2 ? green : purple}
                  >
                    Row {n}
                  </Tag>
                ) : (
                  <rect
                    x={15 + (j % 2) * 89}
                    y={41 + Math.floor(j / 2) * 38}
                    width="82"
                    height="32"
                    rx="7"
                    fill="none"
                    stroke="#cfd5ee"
                    strokeDasharray="4 3"
                  />
                )}
              </g>
            );
          })}
        </Panel>
      ))}
    </>
  );
}
function family(moved: boolean) {
  return (
    <>
      {["Design", "Engineering"].map((t, i) => (
        <Panel key={t} x={15 + 216 * i} y={8} w={201} h={168}>
          <Label x={100} y={21} color={grey}>
            Owner {i ? "B" : "A"}
          </Label>
          <Tag x={14} y={40} w={173} color={i ? green : purple}>
            {t}
          </Tag>
          <Trace
            d={i === Number(moved) ? "M29 72V147H53M29 101H53" : "M29 72V101H53"}
            color={i ? green : purple}
          />
          <Label x={111} y={100}>
            {i ? "Build API" : "Draw icons"}
          </Label>
        </Panel>
      ))}
      <g className={s.flight} style={travel(moved ? -216 : 0, moved ? 0 : -20, 0.25)}>
        <Tag x={64 + (moved ? 216 : 0)} y={139} w={139} color={moved ? green : purple}>
          Review form
        </Tag>
      </g>
    </>
  );
}
function replication(snapshot: boolean) {
  return (
    <>
      <Label x={224} y={19} color={grey}>
        {snapshot ? "Periodic refresh" : "Continuous changes"}
      </Label>
      <Panel x={14} y={40} w={420} h={125}>
        <Label x={63} y={34}>
          Source
        </Label>
        <Label x={63} y={91}>
          Replica
        </Label>
        <path d="M125 34H395M125 91H395" stroke="#dbe2ef" strokeWidth="3" />
        {[144, 219, 294].map((x, i) => (
          <g key={x}>
            <circle cx={x} cy="34" r="8" fill={purple} className={s.zoom} style={at(0.38 * i)} />
            {!snapshot && (
              <>
                <Trace d={`M${x} 42l30 41`} start={i * 0.38} />
                <circle
                  cx={x + 30}
                  cy="91"
                  r="8"
                  className={s.zoom}
                  style={at(0.78 + i * 0.38)}
                  fill={green}
                />
              </>
            )}
          </g>
        ))}
        {snapshot && (
          <>
            <Trace d="M330 34H361V81m-5-5 5 5 5-5" start={0.8} />
            <g className={s.zoom} style={at(1.5)}>
              <Tag x={303} y={79} w={104} color={green}>
                New copy
              </Tag>
            </g>
          </>
        )}
      </Panel>
    </>
  );
}
function read(mode: "auto" | "strong" | "offline") {
  const replica = mode === "auto";
  return (
    <>
      <Panel x={15} y={64} w={122} h={56}>
        <Label x={61} y={28}>
          SELECT
        </Label>
      </Panel>
      <path
        d="M137 92H190Q228 92 228 45H280M190 92Q228 92 228 139H280"
        stroke="#d4dbf0"
        strokeWidth="2.5"
        fill="none"
      />
      <Trace
        d={replica ? "M137 92H190Q228 92 228 139H280" : "M137 92H190Q228 92 228 45H280"}
        color={replica ? green : purple}
        start={mode === "offline" ? 0.56 : 0}
      />
      {mode === "offline" && (
        <g className={s.vanish} style={at(0.85)}>
          <Trace d="M137 92H190Q228 92 228 139H280" color={amber} />
        </g>
      )}
      <Panel x={280} y={17} w={151} h={56}>
        <Label x={75} y={28}>
          Source
        </Label>
      </Panel>
      <Panel x={280} y={111} w={151} h={56}>
        <Label x={75} y={28} color={mode === "offline" ? amber : ink}>
          {mode === "offline" ? "Replica offline" : "Replica"}
        </Label>
      </Panel>
      <Check x={410} y={replica ? 111 : 17} start={mode === "offline" ? 1.45 : 0.9} />
      <Label x={76} y={141} color={grey}>
        {mode === "strong" ? "strong" : "auto"}
      </Label>
    </>
  );
}
function handoff(done: boolean) {
  return (
    <>
      <Label x={224} y={29} color={grey}>
        {done ? "Promotion verified" : "Writers paused"}
      </Label>
      {["Old source", "Destination"].map((t, i) => (
        <Panel key={t} x={15 + 238 * i} y={57} w={180} h={104}>
          <Label x={90} y={26}>
            {t}
          </Label>
          <g className={s.enter} style={at(i * 0.6)}>
            <Tag x={12} y={51} w={156} color={done && i ? green : grey}>
              {i ? (done ? "New writer" : "Read only") : done ? "Writes blocked" : "Check rows"}
            </Tag>
          </g>
        </Panel>
      ))}
      <Trace d="M195 110H253m-8-7 8 7-8 7" />
    </>
  );
}
function move(done: boolean) {
  return (
    <>
      {["Current member", "New member"].map((t, i) => (
        <Panel key={t} x={17 + 224 * i} y={17} w={190} h={149}>
          <Label x={95} y={24}>
            {t}
          </Label>
          <rect x="13" y="45" width="164" height="44" rx="7" fill={light} />
          {((!i && !done) || !!i) && (
            <g
              className={i && !done ? s.flight : s.zoom}
              style={i && !done ? travel(-224, 0, 0.36) : at(0)}
            >
              {[0, 1, 2, 3].map((n) => (
                <rect
                  key={n}
                  x={24 + 37 * n}
                  y="54"
                  width="31"
                  height="26"
                  rx="5"
                  fill={i && !done ? "#aca5f5" : purple}
                />
              ))}
            </g>
          )}
          <Label x={95} y={119} color={i === Number(done) ? green : grey}>
            {i ? (done ? "Serving reads" : "Verifying") : done ? "Cleaned up" : "Serving reads"}
          </Label>
        </Panel>
      ))}
      <Check x={112 + (done ? 224 : 0)} y={111} />
    </>
  );
}
function restore(ready: boolean) {
  return (
    <>
      <Panel x={15} y={13} w={418} h={57}>
        <Label x={75} y={28}>
          public
        </Label>
        <Tag x={146} y={12} w={257} color={grey}>
          Live table unchanged
        </Tag>
      </Panel>
      <Panel x={15} y={103} w={130} h={63}>
        <Label x={65} y={32}>
          Snapshot
        </Label>
      </Panel>
      <Trace d="M145 135H199m-7-6 7 6-7 6" />
      <g className={s.enter} style={at(0.55)}>
        <Panel x={200} y={91} w={233} h={86}>
          <Label x={116} y={23}>
            notes_recovery_01
          </Label>
          <Tag x={15} y={42} w={203} color={ready ? green : purple}>
            {ready ? "Verified copy" : "Checking rows"}
          </Tag>
        </Panel>
      </g>
      {ready && <Check x={415} y={95} start={1} />}
    </>
  );
}

function comparison(
  title: string,
  draw: (alternate: boolean) => ReactNode,
  first: [string, string],
  second: [string, string],
) {
  return () => ({
    title,
    frames: [first, second].map(([label, caption], i) => ({ label, caption, art: draw(i === 1) })),
  });
}

const scenes = {
  workspace: comparison(
    "Compare data sources",
    workspace,
    ["One database", "The two notes shown here both come from notes-dev."],
    [
      "Both databases",
      "Reports has a different note with the same title. Check the database and ID together.",
    ],
  ),
  identity: comparison(
    "Follow a note by ID",
    identity,
    ["Before edit", "The ID identifies this note even when its title changes."],
    ["After edit", "The new title belongs to the same note. Compare the ID with the original."],
  ),
  script: comparison(
    "Three separate transactions",
    script,
    ["Script stops", "The first two statements committed. The failed index leaves the notes in place."],
    ["Retry index", "Only the corrected index statement needs to run again."],
  ),
  relations: comparison(
    "Trace a category reference",
    relations,
    ["Design", "Two items point to the same category through ID 7."],
    ["Engineering", "Following category 8 highlights a different item."],
  ),
  nullable: comparison(
    "Add a nullable column",
    nullable,
    ["New field", "The existing notes keep their titles. Neither has a summary yet."],
    ["After edits", "After you add summaries, both rows have values for the new field."],
  ),
  csv: comparison(
    "Commas inside values",
    (unquoted) => csv(!unquoted),
    ["Quoted", "The parser keeps the comma inside a single title."],
    ["Unquoted", "The comma creates an extra field. The row no longer matches the single header."],
  ),
  migration: comparison(
    "Verify a copy",
    migration,
    ["Copy rows", "Both notes remain on the source as the destination receives a copy."],
    ["Verify", "Check the copied content before changing the application’s connection."],
  ),
  placement: comparison(
    "Two shard owners",
    placement,
    ["One copy", "Each row lives on one member. This example happens to split evenly."],
    [
      "Two copies",
      "Both databases hold every row. There are four logical records and eight physical copies.",
    ],
  ),
  family: comparison(
    "Keep items with their parent",
    family,
    ["Original", "Review form belongs to Design and shares its owner."],
    ["Reassign", "Changing the parent to Engineering moves Review form to its new parent’s owner."],
  ),
  replication: comparison(
    "How changes reach a replica",
    replication,
    [
      "Native",
      "After initial synchronization, changes arrive continuously. Each green dot represents a change applied on the replica.",
    ],
    [
      "PollyDB",
      "A successful refresh publishes a new read-only snapshot containing the source changes captured for that refresh.",
    ],
  ),
  routing: comparison(
    "Choose a SQL read path",
    (strong) => read(strong ? "strong" : "auto"),
    [
      "Auto",
      "For this query the gateway selected an eligible replica. The source can also serve automatic reads.",
    ],
    ["Strong", "After a write, ask the source directly for the current title."],
  ),
  fallback: comparison(
    "Fallback for a read",
    (offline) => read(offline ? "offline" : "auto"),
    ["Healthy", "An eligible replica answers this read. The source remains the writer."],
    ["Replica offline", "The source answers this automatic read when no healthy replica remains."],
  ),
  handoff: comparison(
    "Change the writer",
    handoff,
    ["Verify", "Pause application writes and verify both tables while the original source is online."],
    ["Promoted", "The old source blocks ordinary writes. Your app must now address the new writer."],
  ),
  move: comparison(
    "Move an ordinary shard bucket",
    move,
    ["Copy", "The old owner serves reads while the worker checks the new copies."],
    [
      "After cleanup",
      "Verified rows now belong to the new owner. The old public copies have been removed.",
    ],
  ),
  restore: comparison(
    "Recover to a new schema",
    restore,
    ["Restore", "The snapshot goes into a separate schema. Your original table stays in place."],
    ["Verify", "The worker verified the copy. Inspect it before changing application access."],
  ),
};

export function Demo({ scene }: { scene: keyof typeof scenes }) {
  return <Playback {...scenes[scene]()} />;
}
