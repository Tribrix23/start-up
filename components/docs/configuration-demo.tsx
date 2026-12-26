import { Playback } from "./framework-playback";
import {
  Text,
  Card,
  Pulse,
  Wire,
  Status,
  Stripe,
  Stack,
  comparison,
  at,
  muted,
  line,
  violet,
  emerald,
  rust,
} from "./diagram-parts";
import s from "./signal-demo.module.css";
import motion from "./configuration-demo.module.css";

function badge(
  x: number,
  y: number,
  label: string,
  tone: "good" | "pending" | "neutral" = "good",
  delay = 0.65,
) {
  const w = label.length * 7.7 + 26;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={s.pop} style={at(delay)}>
        <rect
          x={-w / 2}
          y="-13"
          width={w}
          height="26"
          rx="8"
          fill={tone === "good" ? "#e5f8f1" : tone === "pending" ? "#fff1e7" : "#eeedff"}
        />
        <Text
          x={0}
          y={5}
          fill={tone === "good" ? emerald : tone === "pending" ? rust : violet}
          size={13}
          bold
        >
          {label}
        </Text>
      </g>
    </g>
  );
}

function identity(saved: boolean) {
  return (
    <>
      <Wire d="M154 88H227" color={saved ? emerald : violet} />
      <Stack x={91} y={74} />
      <Text x={91} y={154} bold>
        Same cluster
      </Text>
      <Card x={217} y={15} width={215} height={154}>
        <Text x={18} y={27} align="start" fill={muted}>
          Cluster name
        </Text>
        <g className={s.scan} style={at(0.35)}>
          <rect x="14" y="38" width="187" height="34" rx="7" fill={saved ? "#e7f8f1" : "#f0efff"} />
          <Text x={25} y={60} align="start" bold fill={saved ? emerald : violet}>
            {saved ? "notes-staging" : "notes-demo"}
          </Text>
        </g>
        {saved && <Status x={183} y={55} />}
        <path d="M17 88H198" stroke={line} />
        <Text x={18} y={111} align="start" fill={muted}>
          Cluster ID
        </Text>
        <Text x={18} y={136} align="start" bold>
          8b32e9…4ac1
        </Text>
      </Card>
    </>
  );
}

function gate(paused: boolean) {
  return (
    <>
      <Wire d="M95 79H182" />
      {paused ? (
        <path d="M258 79H355" stroke="#bfc7de" strokeWidth="2" strokeDasharray="4 4" />
      ) : (
        <Wire d="M258 79H355" color={emerald} t={1} />
      )}
      <Card x={26} y={46} width={70} height={66}>
        <path
          d="M28 23l-10 10 10 10m14-20 10 10-10 10M39 16l-8 34"
          stroke={violet}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Card>
      <Stack x={220} y={72} small />
      <Status x={253} y={49} fail={paused} />
      <Card x={352} y={46} width={70} height={66}>
        <image href="/providers/postgresql.svg" x="17" y="15" width="36" height="36" />
        <Pulse x={63} y={6} color={emerald} />
      </Card>
      <Text x={61} y={143}>
        New request
      </Text>
      {badge(220, 138, paused ? "Paused" : "Active", paused ? "pending" : "good")}
      <Text x={387} y={143}>
        Database
      </Text>
    </>
  );
}

function compute(requested: boolean) {
  return (
    <>
      <Card x={12} y={17} width={194} height={150}>
        <Stack x={97} y={39} small />
        <Text x={97} y={96} bold>
          Starter Edge
        </Text>
        {badge(97, 123, "Current")}
      </Card>
      <Card x={242} y={17} width={194} height={150}>
        <g className={s.lift} style={at(0.32)}>
          <rect x="72" y="19" width="50" height="50" rx="10" fill="#eceaff" stroke="#978cff" />
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M${82 + i * 10} 14v6m0 48v6M67 ${29 + i * 10}h6m48 0h6`}
              stroke={violet}
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
          <rect x="83" y="30" width="28" height="28" rx="5" fill={violet} />
        </g>
        <Text x={97} y={96} bold>
          Shared Micro
        </Text>
        {badge(97, 123, requested ? "Requested" : "Eligible", requested ? "pending" : "neutral", 1)}
      </Card>
      <g className={s.pop} style={at(0.55)}>
        <circle cx="224" cy="92" r="22" fill={requested ? violet : "white"} stroke="#cdcbff" />
        <path
          d="M215 92h18m-7-7 7 7-7 7"
          stroke={requested ? "white" : violet}
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </>
  );
}

function pool(reuse: boolean) {
  return (
    <>
      <rect
        x="157"
        y="7"
        width="160"
        height="170"
        rx="16"
        fill="#eeedff"
        stroke="#aaa4f8"
        strokeDasharray="4 4"
      />
      <Text x={237} y={30} bold fill={violet}>
        Shared limit · 2
      </Text>
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(0 ${i * 65})`}>
          {i === 0 && !reuse ? (
            <path
              d="M111 65H182 M290 65C330 65 316 92 357 92"
              stroke="#b9c2d9"
              strokeWidth="1.5"
              fill="none"
            />
          ) : (
            <>
              <Wire d="M111 65H182" t={0.15 + i * 0.22} />
              <Wire
                d={i ? "M290 65C330 65 316 27 357 27" : "M290 65C330 65 316 92 357 92"}
                t={0.8 + i * 0.22}
                color={emerald}
              />
            </>
          )}
          <Card x={6} y={45} width={111} height={40}>
            <Text x={55} y={25} bold>
              Gateway {i ? "B" : "A"}
            </Text>
          </Card>
          <Card x={175} y={43} width={124} height={44}>
            <Pulse x={18} y={22} color={i || reuse ? emerald : muted} t={0.45} />
            <Text x={34} y={27} align="start">
              {i ? "In use" : reuse ? "Reused" : "Idle"}
            </Text>
          </Card>
        </g>
      ))}
      <Card x={352} y={54} width={88} height={84}>
        <image href="/providers/postgresql.svg" x="27" y="11" width="34" height="34" />
        <Text x={44} y={68} bold>
          db1
        </Text>
      </Card>
    </>
  );
}

function allocation(after: boolean) {
  const rows = [
    ["Notes", after ? 500 : 700, 300],
    ["Orders", after ? 700 : 500, 420],
  ] as const;
  return (
    <Card x={9} y={7} width={430} height={170}>
      <Text x={19} y={26} align="start" bold>
        Partition size
      </Text>
      <Text x={410} y={26} align="end" fill={muted}>
        1,200 MB total
      </Text>
      {rows.map(([label, capacity, used], i) => (
        <g key={label} transform={`translate(19 ${43 + i * 48})`}>
          <Text x={0} y={15} align="start">
            {label}
          </Text>
          <rect x="75" width="226" height="20" rx="6" fill="#f1f3fb" />
          <Stripe x={75} y={0} h={20} w={capacity * 0.32} color="#c3bffc" delay={i * 0.35} />
          <Stripe x={75} y={0} h={20} w={used * 0.32} delay={0.2} />
          <Text x={391} y={15} fill={violet} align="end" bold>
            {capacity} MB
          </Text>
        </g>
      ))}
      <path d="M18 129H412" stroke={line} />
      <circle cx="101" cy="150" r="5" fill={violet} />
      <Text x={114} y={155} align="start">
        Stored
      </Text>
      <circle cx="206" cy="150" r="5" fill="#b6b0ff" />
      <Text x={219} y={155} align="start">
        Free in partition
      </Text>
    </Card>
  );
}
function integration(external: boolean) {
  return (
    <>
      <Card x={13} y={25} width={174} height={134}>
        <g transform="translate(41 42)">
          <g className={s.swing} style={at(0.26)}>
            <path
              d="M-16 10q4-5 4-13a12 12 0 0 1 24 0q0 8 4 13ZM-4 16q4 6 8 0M0-15v-4"
              stroke={rust}
              strokeWidth="2.5"
              fill="#ffeddf"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
        </g>
        <Text x={112} y={46} bold>
          Latency
        </Text>
        <path d="M17 96h140" stroke="#edab8b" strokeDasharray="4 4" />
        <path
          d="M17 111h28l12-9 16 8 16-27 12 4 17-16 11 9 26-10"
          pathLength="1"
          fill="none"
          stroke={violet}
          className={s.draw}
          strokeWidth="2.6"
        />
        <Pulse x={155} y={70} color={rust} t={0.9} />
      </Card>
      {external ? (
        <>
          <path d="M187 92H262" stroke="#b5bcd1" strokeWidth="2" strokeDasharray="4 4" />
          <Status x={224} y={92} fail />
        </>
      ) : (
        <Wire d="M187 92H262" t={0.8} />
      )}
      <Card x={261} y={32} width={174} height={120}>
        <Text x={87} y={34} bold>
          {external ? "Slack Alerts" : "Logs & alerts"}
        </Text>
        <Text x={87} y={59} fill={muted}>
          {external ? "Adapter preview" : "In Pollybase"}
        </Text>
        {badge(87, 89, external ? "Not configured" : "Firing", external ? "neutral" : "pending", 1)}
      </Card>
    </>
  );
}

function plans(pro: boolean) {
  const cap = pro ? 4 : 2;
  return (
    <Card x={10} y={10} width={428} height={164}>
      <g transform="translate(88 81)">
        <circle r="56" stroke="#eeedff" strokeWidth="11" fill="none" />
        <g transform="rotate(-90)">
          <circle
            r="56"
            stroke={violet}
            strokeWidth="11"
            strokeLinecap="round"
            fill="none"
            pathLength="100"
            strokeDasharray={`${(2 / cap) * 100} 100`}
            className={motion.ring}
          />
        </g>
        <Text x={0} y={2} bold size={24}>
          2 / {cap}
        </Text>
        <Text x={0} y={24} fill={muted} size={13}>
          Reserved
        </Text>
      </g>
      <path d="M171 20V144" stroke={line} />
      <Text x={194} y={40} bold size={18} align="start">
        {pro ? "Pro" : "Developer"}
      </Text>
      <Text x={194} y={66} align="start" fill={muted}>
        Pool ceiling per database
      </Text>
      {Array.from({ length: cap }, (_, i) => (
        <g key={i} className={s.pop} style={at(0.1 + i * 0.13)}>
          <rect
            x={195 + 52 * i}
            y="83"
            width="44"
            height="23"
            rx="6"
            fill={i < 2 ? violet : "#eceaff"}
            stroke={i < 2 ? violet : "#bcb4ff"}
          />
        </g>
      ))}
      <Text x={194} y={135} align="start" fill={pro ? emerald : muted}>
        {pro ? "Room to raise the limit" : "At the plan limit"}
      </Text>
    </Card>
  );
}

function terminal(create: boolean) {
  return (
    <>
      <rect x="9" y="26" width="221" height="132" rx="13" fill="#202745" />
      {[0, 1, 2].map((i) => (
        <circle cx={27 + i * 13} cy={44} r="3.5" key={i} fill={["#afabff", "#9aa5d3", "#7de6cb"][i]} />
      ))}
      <path d="M10 59H229" stroke="#3a4566" />
      <Text x={26} y={84} align="start" fill="#b9b5ff" bold>
        $ pollybase connect …
      </Text>
      <g className={s.scan} style={at(0.3)}>
        <Text x={26} y={111} align="start" fill="white">
          --workspace {create ? "notes-lab" : "notes-demo"}
        </Text>
        <rect x="26" y="126" width="8" height="15" fill="#8fe6ca" className={motion.cursor} />
      </g>
      <Wire d="M230 92H268" t={0.6} />
      <Card x={269} y={13} width={170} height={158}>
        <Text x={85} y={28} bold>
          Cluster list
        </Text>
        <path d="M14 41H156" stroke={line} />
        <Text x={85} y={65} fill={create ? muted : violet}>
          notes-demo
        </Text>
        {create ? (
          <g className={s.appear} style={at(0.85)}>
            <Text x={85} y={94} fill={rust}>
              + notes-lab
            </Text>
          </g>
        ) : (
          <Status x={85} y={92} />
        )}
        {badge(85, 130, create ? "Confirm new" : "Existing", create ? "pending" : "good", 1.15)}
      </Card>
    </>
  );
}

function prompt(approved: boolean) {
  return (
    <>
      <Card x={14} y={18} width={242} height={148}>
        <path d="M37 14Q35 29 22 30Q35 31 37 45Q39 31 52 30Q39 29 37 14" fill={violet} className={s.pop} />
        <Text x={64} y={35} align="start" bold>
          Assistant
        </Text>
        {["Discover tables", "Confirm selection", "Draft a read route"].map((label, i) => {
          const done = approved || i === 0;
          return (
            <g key={label} transform={`translate(30 ${66 + 31 * i})`}>
              <circle r="9" fill="#f4f5fe" stroke="#c9d1ef" />
              {done && <Status x={0} y={0} t={0.3 + i * 0.36} />}
              <Text x={23} y={5} align="start" fill={done ? emerald : muted}>
                {label}
              </Text>
            </g>
          );
        })}
      </Card>
      <Wire d="M256 92H297" color={approved ? emerald : violet} />
      <Card x={297} y={31} width={138} height={122}>
        <Text x={69} y={29} bold>
          demo_notes
        </Text>
        <path d="M18 46H120M18 65H120M18 84H120M18 46V84M120 46V84M55 46V84" stroke="#bcb7ff" fill="none" />
        <Stripe x={26} y={52} w={20} h={6} delay={0.2} />
        <Stripe x={64} y={52} w={45} h={6} delay={0.4} />
        <Text x={69} y={107} fill={approved ? emerald : muted}>
          {approved ? "Approved" : "Candidate"}
        </Text>
      </Card>
    </>
  );
}

function mcp(rejected: boolean) {
  return (
    <>
      <Wire d="M88 83H159" />
      {rejected ? (
        <path d="M289 83H344" stroke="#a6afca" strokeDasharray="5 4" strokeWidth="2" />
      ) : (
        <Wire d="M289 83H344" t={1} color={emerald} />
      )}
      <Card x={18} y={48} width={70} height={70}>
        <path
          d="M15 18h40v29H35l-10 9v-9H15Z"
          stroke={violet}
          strokeWidth="2"
          fill="#f3f2ff"
          strokeLinejoin="round"
        />
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            cx={26 + i * 9}
            cy="33"
            r="2.6"
            fill={violet}
            className={s.pop}
            style={at(i * 0.15)}
          />
        ))}
      </Card>
      <Text x={53} y={145}>
        Assistant
      </Text>
      <Card x={151} y={17} width={146} height={150}>
        <Text x={73} y={28} bold>
          MCP server
        </Text>
        <rect x="14" y="43" width="118" height="42" fill="#f2f3fc" rx="7" />
        <Text x={73} y={69} fill={rejected ? rust : violet}>
          {rejected ? "delete_note" : "list_tables"}
        </Text>
        {badge(73, 116, rejected ? "Rejected" : "Allowed", rejected ? "pending" : "good")}
      </Card>
      <g opacity={rejected ? 0.4 : 1}>
        <Stack x={388} y={78} small />
      </g>
      <Text x={388} y={145}>
        Gateway
      </Text>
    </>
  );
}
const scenes = {
  identity: comparison(
    "Rename a cluster",
    identity,
    ["Before", "The dashboard shows notes-demo. The ID identifies the cluster."],
    ["After saving", "The name changes to notes-staging. The cluster ID stays the same."],
  ),
  gate: comparison(
    "Gateway access",
    gate,
    ["Active", "An authorized request can reach the database through Pollybase."],
    ["Paused", "The gateway blocks new requests. The provider database keeps running."],
  ),
  compute: comparison(
    "Request an eligible tier",
    compute,
    ["Eligible", "This Pro account can request Shared Micro. Starter Edge is running."],
    ["Request saved", "Shared Micro is pending confirmation. Starter Edge still handles requests."],
  ),
  pool: comparison(
    "Two gateways, one database",
    pool,
    ["Idle", "Gateway A keeps its connection open. Both slots for db1 are reserved."],
    ["Reuse", "Gateway A borrows its idle connection for another query. The pool still uses two slots."],
  ),
  allocation: comparison(
    "Move 200 MB",
    allocation,
    ["Before", "Notes has 400 MB free inside its 700 MB partition. Orders has 80 MB free."],
    ["After resize", "Notes keeps 200 MB free. Orders now has 280 MB free. Stored data stays in place."],
  ),
  integration: comparison(
    "Where the alert appears",
    integration,
    ["In app", "The latency rule is firing in Logs & Alerts."],
    ["Slack preview", "The Slack adapter has no delivery connection. Check the incident in Pollybase."],
  ),
  plans: comparison(
    "Compare pool limits",
    plans,
    ["Developer", "Two open connections use the full Developer allowance for this database."],
    ["Pro", "With two connections open, Pro allows up to two more if you raise the pool setting."],
  ),
  terminal: comparison(
    "Match a workspace",
    terminal,
    ["Match", "The CLI finds notes-demo and prompts for its existing cluster password."],
    ["New name", "The CLI cannot find notes-lab. Confirming a new password requests a new cluster."],
  ),
  prompt: comparison(
    "Choose the assistant’s next step",
    prompt,
    ["Discovery", "The assistant finds demo_notes and waits for you to choose a table."],
    ["Approval", "You approve demo_notes. The assistant can now draft a read route for review."],
  ),
  mcp: comparison(
    "Example custom MCP server",
    mcp,
    ["List tables", "The server validates the caller and requests allowed table names through Pollybase."],
    ["Delete note", "This server only exposes a listing tool. A delete request stops before the gateway."],
  ),
};
export function Demo({ scene }: { scene: keyof typeof scenes }) {
  return <Playback {...scenes[scene]()} />;
}
