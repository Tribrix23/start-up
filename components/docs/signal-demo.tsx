import { Playback } from "./framework-playback";
import s from "./signal-demo.module.css";
import {
  Text,
  Card,
  Pulse,
  Wire,
  Status,
  Stripe,
  Shield,
  Padlock,
  Stack,
  comparison,
  at,
  muted,
  line,
  violet,
  emerald,
  rust,
} from "./diagram-parts";
function metrics(gap: boolean) {
  const points = [119, 111, 121, 90, 99, 64, 83, 70, 93, 74];
  const series = points
    .map((y, i) => (!i || (gap && i === 6) ? "M" : "L") + (34 + i * 42) + " " + y)
    .filter((_, i) => !gap || i !== 5)
    .join(" ");
  return (
    <Card x={6} y={6} width={436} height={171}>
      <defs>
        <linearGradient id="metrics-area" x2="0" y2="1">
          <stop stopColor="#7061ff" stopOpacity=".28" />
          <stop offset="1" stopColor="#7061ff" stopOpacity=".02" />
        </linearGradient>
      </defs>
      <image href="/providers/postgresql.svg" x="18" y="13" width="20" height="20" />
      <Text x={46} y={29} align="start" bold>
        Probe latency
      </Text>
      <Pulse x={309} y={24} color={gap ? rust : emerald} />
      <Text x={416} y={29} align="end" fill={gap ? rust : emerald}>
        {gap ? "1 failed probe" : "10 samples"}
      </Text>
      {[51, 80, 109, 138].map((y) => (
        <path key={y} d={`M20 ${y}H416`} stroke={line} strokeDasharray="3 4" />
      ))}
      <path
        d={gap ? series.replace("M286", "V138H34Z M286") + " V138H286Z" : series + " V138H34Z"}
        className={s.appear}
        style={at(0.48)}
        fill="url(#metrics-area)"
      />
      <path
        d={series}
        fill="none"
        stroke={violet}
        strokeWidth="2.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        className={s.draw}
        pathLength={1}
      />
      {points.map((y, i) =>
        gap && i === 5 ? null : (
          <circle
            key={i}
            cx={34 + i * 42}
            cy={y}
            r="3.4"
            stroke={violet}
            fill="white"
            strokeWidth="2"
            className={s.pop}
            style={at(0.08 * i)}
          />
        ),
      )}
      <path
        d="M244 47V139"
        stroke={gap ? rust : violet}
        strokeDasharray="3 4"
        className={s.appear}
        style={at(0.7)}
      />
      {gap ? <Status x={244} y={99} fail /> : <Pulse x={244} y={64} t={0.75} />}
      <g className={s.pop} style={at(0.86)}>
        <rect x="202" y="28" width="84" height="26" rx="7" fill={gap ? rust : violet} />
        <Text x={244} y={46} fill="white">
          {gap ? "Gap" : "94 ms"}
        </Text>
      </g>
      {["05:00", "08:00", "10:00", "12:00", "14:00"].map((t, i) => (
        <Text key={t} x={[34, 160, 244, 328, 404][i]} y={159} fill={muted} size={13}>
          {t}
        </Text>
      ))}
    </Card>
  );
}
function logs(filtered: boolean) {
  return (
    <>
      <Card x={9} y={15} width={213} height={154}>
        <rect x="11" y="11" width="191" height="29" rx="7" fill="#f3f4fd" />
        <g fill="none" stroke={violet} strokeWidth="1.8">
          <circle cx="29" cy="24" r="6" />
          <path d="M33 29l5 5" />
        </g>
        <Text x={47} y={30} align="start" fill={filtered ? violet : muted}>
          {filtered ? "req_724" : "All requests"}
        </Text>
        {["GET", "POST", "GET"].map((m, i) => (
          <g key={i} opacity={filtered && i !== 1 ? 0.16 : 1}>
            <g className={s.scan} style={at(0.1 * i)}>
              {i === 1 && <rect x="9" y="81" width="195" height="32" rx="6" fill="#eeedff" />}
              <Text x={18} y={69 + 33 * i} align="start" fill={muted}>
                14:0{i + 1}
              </Text>
              <Text x={78} y={69 + 33 * i} align="start">
                {m}
              </Text>
              <Text x={193} y={69 + 33 * i} align="end" fill={i === 1 ? rust : emerald}>
                {i === 1 ? "429" : "200"}
              </Text>
            </g>
          </g>
        ))}
      </Card>
      <Wire d="M222 112H237Q247 112 247 102Q247 92 258 92H272" />
      <g className={s.appear} style={at(0.56)}>
        <Card x={272} y={28} width={168} height={128}>
          <Text x={16} y={28} bold align="start">
            API Gateway
          </Text>
          <Pulse x={148} y={23} color={rust} t={0.8} />
          <path d="M14 41h140" stroke={line} />
          <Text x={16} y={63} align="start" fill={violet}>
            req_724
          </Text>
          <Text x={16} y={87} align="start">
            POST · 429
          </Text>
          <Text x={16} y={110} align="start" fill={muted}>
            1,510 ms
          </Text>
        </Card>
      </g>
    </>
  );
}
function alert(clear: boolean) {
  const values = [42, 55, 67, 48, 85, 124, 136, 118, clear ? 78 : 130];
  return (
    <Card x={14} y={10} width={420} height={164}>
      <Text x={18} y={28} align="start" bold>
        Probe duration
      </Text>
      <g className={s.appear} style={at(1)}>
        <Pulse x={321} y={23} t={1} color={clear ? emerald : rust} />
        <Text x={400} y={28} align="end" fill={clear ? emerald : rust}>
          {clear ? "Resolved" : "Firing"}
        </Text>
      </g>
      <path d="M15 137H404" stroke={line} />
      {values.map((v, i) => (
        <g key={i} transform={`translate(${30 + i * 37} 137) rotate(-90)`}>
          <Stripe
            x={0}
            y={0}
            w={v * 0.64}
            delay={0.086 * i}
            h={19}
            color={v > 100 ? "#ed8960" : clear && i === 8 ? emerald : "#8174f6"}
          />
        </g>
      ))}
      <path d="M17 73H356" stroke={rust} strokeDasharray="4 3" />
      <Text x={403} y={77} align="end" fill={rust} size={13}>
        100 ms
      </Text>
      <Text x={30} y={155} align="start" size={13} fill={muted}>
        Earlier
      </Text>
      <Text x={335} y={155} align="end" size={13} fill={muted}>
        Latest
      </Text>
    </Card>
  );
}

function timing(quick: boolean) {
  const ms = quick ? 200 : 520,
    width = ms * 0.35;
  return (
    <Card x={9} y={10} width={430} height={164}>
      <Text x={17} y={28} align="start" bold>
        Opening notes
      </Text>
      <Text x={411} y={28} align="end" fill={violet} bold>
        {ms + 280} ms total
      </Text>
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${120 + i * 70} 42v88`} stroke={line} strokeDasharray="3 3" />
      ))}
      <Text x={17} y={68} align="start" fill={muted}>
        App
      </Text>
      <Stripe x={120} y={54} w={98 + width} h={17} color="#9185fa" />
      <Text x={17} y={112} align="start" fill={muted}>
        Gateway
      </Text>
      <path
        d={`M155 73v28m${width} 0V73`}
        stroke={emerald}
        strokeDasharray="3 3"
        className={s.appear}
        style={at(0.38)}
      />
      <Stripe x={155} y={94} w={width} h={22} delay={0.36} color={emerald} />
      <g className={s.appear} style={at(0.95)}>
        <Text x={155 + width / 2} y={110} fill="white" size={13}>
          {ms} ms
        </Text>
      </g>
      {[0, 200, 400, 600, 800].map((n, i) => (
        <Text key={n} x={120 + i * 70} y={147} fill={muted} size={13}>
          {n}
        </Text>
      ))}
    </Card>
  );
}
function allocation(more: boolean) {
  const allocated = more ? 800 : 600;
  return (
    <Card x={10} y={10} width={428} height={164}>
      <Text x={20} y={30} align="start" bold>
        Account storage
      </Text>
      <Text x={406} y={30} align="end" fill={muted}>
        1,500 MB
      </Text>
      <rect x="19" y="49" width="390" height="22" rx="6" fill="#edecfc" />
      <Stripe x={19} y={49} w={allocated * 0.26} h={22} />
      <Stripe x={21 + allocated * 0.26} y={49} w={24} h={22} color="#fb996e" delay={0.5} />
      {["Partition", "Backups", "Available"].map((label, i) => (
        <g key={label} className={s.appear} style={at(0.16 * i + 0.3)}>
          <circle cx={27 + i * 132} cy="103" r="5" fill={[violet, "#ef8352", "#c5c6ec"][i]} />
          <Text x={39 + i * 132} y={108} align="start" fill={muted}>
            {label}
          </Text>
          <Text x={21 + i * 132} y={140} align="start" size={19} bold>
            {[allocated, 100, 1400 - allocated][i]} MB
          </Text>
        </g>
      ))}
    </Card>
  );
}
function slots(busy: boolean) {
  return (
    <>
      <Card x={17} y={13} width={414} height={158}>
        <Text x={19} y={28} align="start" bold>
          Starter Edge
        </Text>
        <Text x={395} y={28} align="end" fill={muted}>
          Last 2 slots
        </Text>
        {[0, 1].map((i) => (
          <g key={i}>
            <Text x={20} y={63 + i * 36} align="start">
              Slot {i + 1}
            </Text>
            <rect x="88" y={46 + i * 36} width="304" height="24" rx="6" fill="#f2f3fc" />
            <Stripe x={88} y={46 + i * 36} w={i ? 282 : busy ? 295 : 127} h={24} delay={i * 0.1} />
            <Text x={115} y={63 + i * 36} fill="white">
              {i ? "B" : "A"}
            </Text>
          </g>
        ))}
        <Text x={20} y={138} align="start" fill={muted}>
          Queue
        </Text>
        <Stripe x={126} y={131} w={busy ? 165 : 89} h={4} delay={0.42} color="#e49444" />
        <Pulse x={126} y={133} color={rust} t={0.3} />
        {busy ? (
          <g className={s.stamp} style={at(1.22)}>
            <Text x={350} y={138} fill={rust}>
              C · 429
            </Text>
          </g>
        ) : (
          <>
            <Wire d="M215 133q17 0 17-18V75" color={emerald} t={0.81} />
            <Stripe x={220} y={46} w={133} h={24} delay={1} color={emerald} />
            <g className={s.appear} style={at(1.28)}>
              <Text x={285} y={63} fill="white">
                C starts
              </Text>
            </g>
          </>
        )}
      </Card>
    </>
  );
}
function keys(write: boolean) {
  return (
    <>
      <Wire d="M239 94H306" t={0.45} />
      <Card x={10} y={16} width={229} height={152}>
        <g stroke={violet} strokeWidth="2.2" fill="none" strokeLinecap="round">
          <circle cx="26" cy="24" r="6" />
          <path d="M32 24H46m-5 0v6m4-6v4" />
        </g>
        <Text x={58} y={29} align="start" bold>
          notes-reporter
        </Text>
        <path d="M16 43h197" stroke={line} />
        <Text x={16} y={68} align="start" fill={muted}>
          Key
        </Text>
        <Text x={210} y={68} align="end">
          pb_dev_••••
        </Text>
        <Text x={16} y={98} align="start" fill={muted}>
          Scope
        </Text>
        <Text x={210} y={98} align="end" fill={violet}>
          gateway:read
        </Text>
        <g className={s.appear} style={at(0.28)}>
          <rect x="13" y="112" width="203" height="29" rx="7" fill={write ? "#fff1e9" : "#eaf9f3"} />
          <Text x={114} y={132} fill={write ? rust : emerald}>
            {write ? "Insert a note" : "List notes"}
          </Text>
        </g>
      </Card>
      <Stack x={354} y={82} />
      <Status x={396} y={63} fail={write} t={1.35} />
      <g className={s.appear} style={at(1.24)}>
        <Text x={354} y={157} fill={write ? rust : emerald} bold>
          {write ? "403 · Denied" : "Read allowed"}
        </Text>
      </g>
    </>
  );
}
function permission(denied: boolean) {
  return (
    <>
      <Wire d="M86 78H194" />
      {!denied && <Wire d="M250 78H329" color={emerald} t={1.1} />}
      <g transform="translate(54 78)">
        <circle r="32" className={s.panel} />
        <circle r="10" cy="-8" fill={denied ? "#e89462" : "#8376ff"} />
        <path d="M-18 16q1-16 18-16t18 16q-18 13-36 0" fill={denied ? "#f5b289" : violet} />
      </g>
      <Text x={54} y={138}>
        {denied ? "Leo" : "Mina"}
      </Text>
      <Card x={191} y={45} width={66} height={66}>
        <g transform="translate(33 33)">
          <Shield ok={!denied} />
        </g>
      </Card>
      <Text x={224} y={138} bold>
        Owner check
      </Text>
      <g opacity={denied ? 0.45 : 1}>
        <Card x={329} y={33} width={104} height={90}>
          <Text x={52} y={25} bold>
            Note 42
          </Text>
          <Stripe x={15} y={40} w={74} h={5} color="#a69dff" delay={0.8} />
          <Stripe x={15} y={53} w={52} h={5} color="#d7d5ff" delay={0.9} />
          <Text x={52} y={78} size={13} fill={muted}>
            Mina
          </Text>
        </Card>
      </g>
      <g className={s.appear} style={at(1.05)}>
        <Text x={224} y={163} fill={denied ? rust : emerald}>
          {denied ? "Stop before the gateway" : "Send the scoped update"}
        </Text>
      </g>
    </>
  );
}
function network(blocked: boolean) {
  return (
    <>
      <rect
        x="177"
        y="17"
        width="93"
        height="151"
        rx="18"
        stroke="#c6c6ff"
        fill="#eeedff"
        strokeDasharray="4 4"
      />
      <Text x={224} y={41} size={13} fill={violet}>
        IP rule
      </Text>
      <Wire d="M129 89H201" />
      {!blocked && <Wire d="M245 89H328" color={emerald} t={0.93} />}
      <Card x={9} y={54} width={121} height={70}>
        <Text x={60} y={26} fill={muted}>
          App server
        </Text>
        <Text x={60} y={51} bold>
          {blocked ? "192.0.2.31" : "192.0.2.18"}
        </Text>
      </Card>
      <g transform="translate(224 88)">
        <Shield ok={!blocked} />
      </g>
      <Text x={224} y={146} fill={blocked ? rust : emerald} bold>
        {blocked ? "Denied" : "Allowed"}
      </Text>
      <g opacity={blocked ? 0.41 : 1}>
        <Stack x={370} y={81} small />
        <Text x={370} y={145}>
          Gateway
        </Text>
      </g>
    </>
  );
}

function bridge(path: boolean) {
  return (
    <>
      <rect
        x="154"
        y="12"
        width="284"
        height="160"
        rx="17"
        stroke="#9995ec"
        strokeDasharray="5 4"
        fill="#eaeaff"
        fillOpacity=".5"
      />
      <Text x={170} y={37} fill={violet} align="start" bold>
        Private network
      </Text>
      <Stack x={67} y={83} small />
      <Text x={67} y={149}>
        Control plane
      </Text>
      <path
        d="M105 88H204M266 88H344"
        fill="none"
        stroke="#b8b9da"
        strokeWidth="1.8"
        strokeDasharray="4 4"
      />
      {path && (
        <>
          <Wire d="M105 88H204" />
          <Wire d="M266 88H344" color={emerald} t={1} />
          <Text x={134} y={72} fill={violet} size={13}>
            mTLS
          </Text>
        </>
      )}
      <Card x={205} y={57} width={62} height={62}>
        <g stroke={violet} strokeWidth="2" fill="none" strokeLinecap="round">
          <circle cx="31" cy="31" r="5" fill={violet} />
          {[9, 17].map((r) => (
            <path
              key={r}
              d={`M${31 - r * 0.71} ${31 - r * 0.71}a${r} ${r} 0 0 0 0 ${1.42 * r} M${31 + r * 0.71} ${31 - r * 0.71}a${r} ${r} 0 0 1 0 ${1.42 * r}`}
              className={s.stroke}
              pathLength={1}
            />
          ))}
        </g>
      </Card>
      <Text x={236} y={149}>
        Agent
      </Text>
      <Card x={344} y={57} width={62} height={62}>
        <image href="/providers/postgresql.svg" x="13" y="13" width="36" height="36" />
      </Card>
      <Text x={375} y={149}>
        Database
      </Text>
    </>
  );
}
function tls(mismatch: boolean) {
  return (
    <>
      <Wire d="M101 88H218" t={0.12} />
      <Stack x={61} y={81} small />
      <Text x={61} y={150}>
        Connector
      </Text>
      <Card x={218} y={14} width={218} height={156}>
        <image href="/providers/postgresql.svg" x="16" y="13" width="24" height="24" />
        <Text x={52} y={31} align="start" bold>
          PostgreSQL
        </Text>
        <path d="M15 48H203" stroke={line} />
        <Text x={17} y={75} align="start">
          Certificate chain
        </Text>
        <Status x={187} y={70} t={0.58} />
        <Text x={17} y={106} align="start">
          Hostname
        </Text>
        <Status x={187} y={101} fail={mismatch} t={1.03} />
        <g className={s.appear} style={at(1.38)}>
          <Text x={109} y={139} fill={mismatch ? rust : emerald} bold>
            {mismatch ? "Connection stopped" : "Identity verified"}
          </Text>
        </g>
      </Card>
      <g transform="translate(158 85)">
        <circle r="32" className={s.panel} />
        {mismatch ? <Shield ok={false} /> : <Padlock />}
      </g>
    </>
  );
}
function vault(save: boolean) {
  return (
    <>
      <Card x={10} y={35} width={185} height={116}>
        <Text x={17} y={28} align="start" bold>
          Connection URI
        </Text>
        <rect x="14" y="42" width="157" height="31" rx="6" fill="#f1f3fc" />
        <Text x={92} y={63} fill={muted}>
          postgres://••••••
        </Text>
        <Text x={92} y={99} fill={emerald}>
          {save ? "Verified" : "Verifying…"}
        </Text>
      </Card>
      {save ? (
        <Wire d="M195 92H302" t={0.38} />
      ) : (
        <path d="M195 92H302" stroke={line} strokeWidth="2" strokeDasharray="4 5" />
      )}
      <g transform="translate(356 83)" opacity={save ? 1 : 0.55}>
        <Stack x={0} y={0}>
          <g transform="translate(0 -8) scale(.72)">
            <Padlock />
          </g>
        </Stack>
      </g>
      {save && <Status x={397} y={58} t={1.6} />}
      <g className={s.appear} style={at(save ? 1.1 : 0.45)}>
        <Text x={356} y={155} bold fill={save ? emerald : muted}>
          {save ? "Encrypted URI" : "No saved URI"}
        </Text>
      </g>
    </>
  );
}

const scenes = {
  metrics: comparison(
    "Hourly probe examples",
    metrics,
    ["All samples", "At 10:00 the monitoring query took 94 ms. Each dot represents one measurement."],
    ["Failed probe", "The 10:00 probe failed. The gap leaves its duration unknown."],
  ),
  logs: comparison(
    "Find a gateway event",
    logs,
    ["All events", "Three requests arrived. The middle request received a 429 response."],
    ["Request ID", "Searching for req_724 isolates the failed request and its gateway duration."],
  ),
  alert: comparison(
    "Example threshold of 100 ms",
    alert,
    ["Firing", "The first reading above 100 ms opens the alert. The next three keep it open."],
    [
      "Resolved",
      "The latest reading is 78 ms. A successful reading below the threshold resolves the alert.",
    ],
  ),
  timing: comparison(
    "Compare request timings",
    timing,
    [
      "First run",
      "The gateway used 520 ms of the 800 ms the app measured. The remaining 280 ms occurred outside it.",
    ],
    [
      "Second run",
      "Gateway time fell to 200 ms. The other 280 ms stayed the same, bringing the total to 480 ms.",
    ],
  ),
  allocation: comparison(
    "Example storage allocation",
    allocation,
    ["Original", "The partition reserves 600 MB. After backups, 800 MB remains available."],
    [
      "Expand by 200 MB",
      "The larger partition leaves 600 MB available even before you add more documents.",
    ],
  ),
  slots: comparison(
    "Last two available slots",
    slots,
    ["Slot opens", "Request A finishes in time. C takes its place while B is still running."],
    ["Wait expires", "Both slots stay busy until C’s wait expires. C receives HTTP 429."],
  ),
  keys: comparison(
    "One read-only key",
    keys,
    ["Read", "The reporting key has gateway:read, so it can list notes."],
    ["Write", "An insert requires gateway:write. The reporting key cannot create a note."],
  ),
  permission: comparison(
    "A private note",
    permission,
    ["Owner", "The server verifies that Mina owns note 42 before submitting her edit."],
    ["Other user", "Leo signed in, but he does not own this note. The application stops the edit."],
  ),
  network: comparison(
    "Allowlist with one IPv4 rule",
    network,
    ["Listed IP", "The rule 192.0.2.18/32 admits this source address. A valid key is still required."],
    ["Other IP", "The same key from 192.0.2.31 fails the network check."],
  ),
  bridge: comparison(
    "VPC Agent Bridge design",
    bridge,
    ["Blueprint", "The saved blueprint describes three roles. These links are planned connections."],
    [
      "Proposed path",
      "Concept only. A customer-hosted agent would connect the control plane to a database inside the private network.",
    ],
  ),
  tls: comparison(
    "Verify the provider",
    tls,
    [
      "Verified",
      "The certificate chain is trusted and the hostname matches. The connector can proceed to authentication.",
    ],
    [
      "Mismatch",
      "The chain is trusted, but the name differs. The connector stops before database authentication.",
    ],
  ),
  vault: comparison(
    "How Pollybase saves a database connection",
    vault,
    ["Verification", "Save database first checks authentication and reachability."],
    ["Storage", "Once verification succeeds, Pollybase encrypts and stores the connection URI."],
  ),
};
export function Demo({ scene }: { scene: keyof typeof scenes }) {
  return <Playback {...scenes[scene]()} />;
}
