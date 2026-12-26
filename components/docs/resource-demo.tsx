import { Playback } from "./framework-playback";
import {
  Text,
  Card,
  Pulse,
  Wire,
  Status,
  Stack,
  Stripe,
  comparison,
  at,
  muted,
  line,
  violet,
  emerald,
  rust,
} from "./diagram-parts";
import s from "./signal-demo.module.css";

function trace(busy: boolean) {
  return (
    <>
      <Wire d="M153 86H205" />
      <Card x={9} y={31} width={145} height={118}>
        <Text x={16} y={26} align="start" bold>
          Gateway log
        </Text>
        <path d="M14 40H130" stroke={line} />
        <g className={s.scan} style={at(0.15)}>
          <rect x="10" y="50" width="125" height="30" rx="6" fill="#efefff" />
          <Pulse x={24} y={65} color={rust} />
          <Text x={39} y={70} align="start" bold>
            req_724
          </Text>
        </g>
        <Text x={15} y={102} align="start" fill={muted}>
          GET /v1/tables
        </Text>
      </Card>
      <Card x={201} y={13} width={237} height={158}>
        <g className={s.pop} style={at(0.45)}>
          <circle cx="39" cy="43" r="24" fill="#fff1e7" />
          <Text x={39} y={49} size={17} bold fill={rust}>
            {busy ? "429" : "403"}
          </Text>
        </g>
        <Text x={75} y={40} align="start" bold>
          {busy ? "Queue timeout" : "Scope missing"}
        </Text>
        <Text x={75} y={60} align="start" fill={muted} size={13}>
          req_724
        </Text>
        <path d="M17 84H220" stroke={line} />
        <g className={s.appear} style={at(0.8)}>
          <Text x={18} y={110} align="start" fill={muted}>
            Next check
          </Text>
          <Text x={18} y={136} align="start" bold fill={violet}>
            {busy ? "Overlapping reads" : "gateway:read"}
          </Text>
        </g>
      </Card>
    </>
  );
}

function version(conflict: boolean) {
  return (
    <>
      <Wire d="M123 84H185" />
      {conflict ? (
        <path d="M263 84H325" stroke="#b7bed9" strokeWidth="2" strokeDasharray="5 5" />
      ) : (
        <Wire d="M263 84H325" t={0.9} color={emerald} />
      )}
      <Card x={9} y={38} width={113} height={92}>
        <Text x={56} y={27} fill={muted}>
          Your edit
        </Text>
        <Text x={56} y={54} bold>
          Version 3
        </Text>
        <Stripe x={17} y={68} w={76} h={6} />
      </Card>
      <Stack x={224} y={77} small />
      <Status x={254} y={54} fail={conflict} />
      <Card x={326} y={38} width={113} height={92}>
        <Text x={56} y={27} fill={muted}>
          Current
        </Text>
        <Text x={56} y={54} bold>
          Version {conflict ? 4 : 3}
        </Text>
        <Stripe x={17} y={68} w={conflict ? 51 : 76} h={6} color={conflict ? rust : violet} delay={0.25} />
      </Card>
      <g className={s.appear} style={at(1)}>
        <Text x={224} y={155} bold fill={conflict ? rust : emerald}>
          {conflict ? "Conflict · keep the draft" : "Match · update can proceed"}
        </Text>
      </g>
    </>
  );
}

function pages(next: boolean) {
  return (
    <Card x={14} y={10} width={420} height={164}>
      <Text x={18} y={28} align="start" bold>
        demo_notes
      </Text>
      <Text x={402} y={28} align="end" fill={violet}>
        Page {next ? 2 : 1} of 2
      </Text>
      <path d="M17 41H403" stroke={line} />
      {["Agenda", "Budget", "Design", "Review"].map((name, i) => (
        <g key={name} transform={`translate(${20 + i * 99} 55)`}>
          <g className={s.lift} style={at(i * 0.09)} opacity={next === i >= 2 ? 1 : 0.55}>
            <rect
              width="83"
              height="58"
              rx="8"
              stroke={next === i >= 2 ? violet : line}
              fill={next === i >= 2 ? "#efefff" : "white"}
            />
            <Stripe
              x={12}
              y={11}
              h={5}
              w={i % 2 ? 28 : 44}
              color={next === i >= 2 ? violet : "#b2bed2"}
              delay={i * 0.12}
            />
            <Text x={41} y={41} size={13} bold>
              {name}
            </Text>
          </g>
        </g>
      ))}
      <g transform={`translate(${next ? 218 : 20} 123)`}>
        <path
          d="M0 0v6H182v-6"
          stroke={violet}
          fill="none"
          strokeWidth="2"
          pathLength="1"
          className={s.draw}
        />
        <Text x={91} y={27} fill={violet} bold>
          {next ? "End of results" : "Cursor returned"}
        </Text>
      </g>
    </Card>
  );
}

function placement(replica: boolean) {
  return (
    <>
      <Wire d="M135 91C190 91 165 44 222 44" />
      <Wire d="M135 91C190 91 165 138 222 138" t={0.55} color={replica ? violet : emerald} />
      <Stack x={80} y={77} small />
      <Text x={80} y={145} bold>
        4 notes
      </Text>
      {[0, 1].map((i) => (
        <Card key={i} x={221} y={10 + i * 93} width={219} height={68}>
          <Text x={14} y={27} align="start" bold>
            {replica ? (i ? "Replica" : "Source") : "Shard " + (i + 1)}
          </Text>
          <Text x={14} y={49} align="start" fill={muted}>
            {replica ? 4 : 2} rows
          </Text>
          {[1, 2, 3, 4].map((v, j) => {
            const visible = replica || i === Math.floor(j / 2);
            return (
              <g key={v} transform={`translate(${95 + 29 * j} 18)`}>
                <rect width="24" height="32" rx="6" fill="#f2f4fa" />
                {visible && (
                  <g className={s.pop} style={at(0.48 + j * 0.1 + i * 0.4)}>
                    <rect width="24" height="32" rx="6" fill={j < 2 ? violet : emerald} />
                    <Text x={12} y={21} bold fill="white">
                      {v}
                    </Text>
                  </g>
                )}
              </g>
            );
          })}
        </Card>
      ))}
    </>
  );
}

function budget(two: boolean) {
  return (
    <>
      <rect
        x="155"
        y="12"
        width="149"
        height="160"
        rx="16"
        fill="#efefff"
        stroke="#afabff"
        strokeDasharray="4 4"
      />
      <Text x={229} y={38} fill={violet} bold>
        Shared limit
      </Text>
      {[0, 1].map((i) => (
        <g key={i}>
          <Wire
            d={
              i
                ? two
                  ? "M119 134H191"
                  : "M119 92C161 92 145 134 191 134"
                : two
                  ? "M119 55C151 55 151 76 191 76"
                  : "M119 92C150 92 150 76 191 76"
            }
            t={i * 0.3}
          />
          <Wire
            d={i ? "M267 134C315 134 310 92 359 92" : "M267 76C316 76 315 92 359 92"}
            color={emerald}
            t={0.6 + i * 0.2}
          />
          <Card x={180} y={56 + 58 * i} width={99} height={40}>
            <Pulse x={18} y={20} color={emerald} t={0.4 + i * 0.2} />
            <Text x={59} y={25}>
              Slot {i + 1}
            </Text>
          </Card>
        </g>
      ))}
      {(two ? ["A", "B"] : ["A"]).map((name, i) => (
        <Card key={name} x={7} y={two ? 34 + i * 79 : 71} width={113} height={42}>
          <Text x={56} y={26} bold>
            Gateway {name}
          </Text>
        </Card>
      ))}
      <Card x={353} y={50} width={85} height={84}>
        <image href="/providers/postgresql.svg" x="25" y="10" width="35" height="35" />
        <Text x={42} y={67} bold>
          db1
        </Text>
      </Card>
    </>
  );
}

function keys(partition: boolean) {
  return (
    <Card x={15} y={10} width={418} height={164}>
      <Text x={20} y={30} align="start" bold>
        items
      </Text>
      <Text x={398} y={30} align="end" bold fill={violet}>
        {partition ? "Same category" : "Unique rows"}
      </Text>
      <path d="M15 44H403M15 82H403M15 118H403" stroke={line} />
      {["id", "category_id", "title"].map((name, i) => (
        <g key={name} transform={`translate(${[20, 121, 282][i]} 0)`}>
          {(partition ? 1 : 0) === i && (
            <rect x="-8" y="48" width={i ? 143 : 86} height="107" rx="9" fill="#eceaff" className={s.pop} />
          )}
          <Text x={0} y={70} align="start" bold fill={(partition ? 1 : 0) === i ? violet : muted}>
            {name}
          </Text>
          {[
            ["item-5", "design", "Icons"],
            ["item-8", "design", "Colors"],
          ].map((r, j) => (
            <g key={j} className={s.scan} style={at(0.25 + j * 0.28)}>
              <Text x={0} y={106 + j * 36} align="start">
                {r[i]}
              </Text>
            </g>
          ))}
        </g>
      ))}
      {partition && (
        <path
          d="M219 100h8v36h-8"
          fill="none"
          stroke={violet}
          strokeWidth="2"
          pathLength="1"
          className={s.draw}
          style={at(0.5)}
        />
      )}
    </Card>
  );
}
const scenes = {
  trace: comparison(
    "Investigate two responses",
    trace,
    ["403", "The server key lacks read access in this example. Check its scope before retrying."],
    ["429", "Here the request timed out in the queue. Look for reads running at the same time."],
  ),
  version: comparison(
    "Check the saved version",
    version,
    ["Match", "The draft and the sharded record both refer to version 3. The version check passes."],
    ["Conflict", "A second writer saved version 4. Reload it and compare the changes with your draft."],
  ),
  pages: comparison(
    "Read four example notes",
    pages,
    ["First page", "The first read returns Agenda and Budget, plus a cursor for the next request."],
    ["Next page", "The same query with the cursor returns Design and Review. This example ends here."],
  ),
  placement: comparison(
    "Distribute or copy rows",
    placement,
    ["Sharding", "With one copy per row, each shard holds two of the four notes in this example."],
    ["Replication", "After a successful sync, the source and its replica each hold all four notes."],
  ),
  budget: comparison(
    "Count shared connection slots",
    budget,
    ["One gateway", "One gateway reserves both connections to db1."],
    ["Two gateways", "Each gateway reserves one connection. The total budget for db1 stays at two."],
  ),
  keys: comparison(
    "Two keys, two jobs",
    keys,
    ["Primary key", "Each item has a distinct id, so you can update Icons without changing Colors."],
    ["Partition key", "Both items use design as their placement value, so they travel to the same shard."],
  ),
};
export function Demo({ scene }: { scene: keyof typeof scenes }) {
  return <Playback {...scenes[scene]()} />;
}
