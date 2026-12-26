"use client";

import { useState } from "react";
import {
  ArrowClockwise,
  Database,
  Desktop,
  ArrowsLeftRight,
  Table,
  BracketsCurly,
} from "@phosphor-icons/react";
import { concepts, type Concept } from "@/lib/docs/concepts";
import s from "./concept-preview.module.css";

const examples = {
  clusters: [
    [
      "Notes",
      "The app requests a note. The cluster gateway sends the read to notes and returns the result to the app.",
    ],
    [
      "Tasks",
      "The app uses the same cluster endpoint and asks for tasks instead. Only the tasks database receives this read.",
    ],
  ],
  pollydb: [
    [
      "JSON record",
      "The record key identifies one document. The title and color live together inside its JSON value.",
    ],
    [
      "Table row",
      "A row has a generated ID and named columns. Every row follows the same table definition.",
    ],
  ],
  databases: [
    [
      "Both databases",
      "Both connections contain public.notes. Explorer can show both sets of rows together, with a database label on each row.",
    ],
    [
      "Main",
      "Selecting main narrows the result to its rows. The archive still holds its own copy of the table structure.",
    ],
    [
      "Archive",
      "The same table name now resolves to archive. The database ID tells the gateway which notes to read.",
    ],
  ],
  topology: [
    ["Draft", "Choose main as the source and report as the target. The draft only describes a direction."],
    ["Saved", "The cluster remembers the connections. The policy still has no table to copy."],
    [
      "Deployed",
      "After you deploy notes and the first refresh succeeds, report has a read-only snapshot. Other tables stay on main.",
    ],
  ],
  policies: [
    [
      "Sharding",
      "Four notes, four stored rows. Each note has one owner in this example. A real split can be uneven.",
    ],
    [
      "Replication",
      "Four notes, eight stored rows after the refresh. The source keeps all four and the target has a read-only copy.",
    ],
  ],
};

function Wire({
  d,
  active = true,
  delay = 0,
  back = false,
}: {
  d: string;
  active?: boolean;
  delay?: number;
  back?: boolean;
}) {
  return (
    <g fill="none" strokeLinecap="round">
      <path
        d={d}
        stroke={active ? "#abaaff" : "#ccd4e7"}
        strokeWidth="1.5"
        strokeDasharray={active ? undefined : "4 5"}
      />
      {active && (
        <path
          d={d}
          className={s.packet}
          pathLength="100"
          stroke={back ? "#05987b" : "#5448ff"}
          strokeWidth="3"
          style={{ animationDelay: delay + "s", animationDirection: back ? "reverse" : "normal" }}
        />
      )}
    </g>
  );
}

function Tile({
  x,
  y,
  label,
  icon: Icon,
  active = false,
  delay = 0,
}: {
  x: number;
  y: number;
  label: string;
  icon?: typeof Database;
  active?: boolean;
  delay?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-25" y="-19" width="50" height="50" rx="13" fill={active ? "#7870ef" : "#e2e6f4"} />
      <g className={active ? s.lift : undefined} style={{ animationDelay: delay + "s" }}>
        <rect
          className={s.card}
          x="-25"
          y="-24"
          width="50"
          height="50"
          rx="13"
          stroke={active ? "#8c83ff" : "#cbd5e1"}
        />
        {Icon ? (
          <g transform="translate(-13 -12)">
            <Icon size={26} color={active ? "#5146dc" : "#445574"} />
          </g>
        ) : (
          <image href="/pollybase-symbol-transparent.png" x="-21" y="-20" width="42" height="42" />
        )}
      </g>
      <text y="50" textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

function Cluster({ step }: { step: number }) {
  const branch = "M204 77 C285 77 272 " + (step ? 124 : 38) + " 348 " + (step ? 124 : 38);
  return (
    <>
      <rect
        x="132"
        y="6"
        width="303"
        height="174"
        rx="16"
        fill="#eeedff"
        fillOpacity=".53"
        stroke="#c1c1f7"
        strokeDasharray="4 4"
      />
      <text x="148" y="29" className={s.accent}>
        notes-demo
      </text>
      <Wire d="M55 77H204" />
      <Wire d="M55 77H204" back delay={2.7} />
      <Wire d={branch} delay={0.9} />
      <Wire d={branch} back delay={1.8} />
      <Wire d={step ? "M204 77 C285 77 272 38 348 38" : "M204 77 C285 77 272 124 348 124"} active={false} />
      <Tile x={55} y={77} icon={Desktop} label="Your app" />
      <Tile x={204} y={77} label="Gateway" active delay={0.7} />
      <Tile x={348} y={38} label="notes" icon={Database} active={!step} delay={1.6} />
      <Tile x={348} y={124} label="tasks" icon={Database} active={!!step} delay={1.6} />
    </>
  );
}

function RecordShape({ step }: { step: number }) {
  return (
    <>
      <Wire d="M67 84 H210" />
      <Tile
        x={67}
        y={84}
        icon={step ? Table : BracketsCurly}
        label={step ? "New row" : "New note"}
        active
      />
      <rect className={s.card} x="160" y="22" width="265" height="141" rx="12" />
      <text x="178" y="49">
        {step ? "public.notes" : "public.records"}
      </text>
      <path d="M160 62H425" stroke="#dee2f3" />
      {(step
        ? [
            ["id", "8ab2…"],
            ["title", "Buy tea"],
            ["color", "green"],
          ]
        : [
            ["key", "note-1"],
            ['{ "title":', '"Buy tea",'],
            ['"color":', '"green" }'],
          ]
      ).map(([label, value], i) => (
        <g key={i} className={s.arrive} style={{ animationDelay: 0.7 + 0.21 * i + "s" }}>
          <text x="180" y={87 + i * 29} className={s.mono}>
            {label}
          </text>
          <text x="290" y={87 + i * 29} className={s.accent}>
            {value}
          </text>
        </g>
      ))}
    </>
  );
}

function Databases({ step }: { step: number }) {
  return (
    <>
      {["main", "archive"].map((name, i) => (
        <g key={name}>
          <Wire
            active={!step || step === i + 1}
            d={`M66 ${36 + i * 87} C142 ${36 + i * 87} 125 91 200 91`}
          />
          <Tile x={66} y={36 + i * 87} icon={Database} label={name} active={!step || step === i + 1} />
        </g>
      ))}
      <rect x="174" y="24" width="254" height="136" className={s.card} rx="12" />
      <text x="194" y="52">
        public.notes
      </text>
      <path d="M174 65H428" stroke="#e2e5f4" />
      {[
        ["main", "Buy tea"],
        ["archive", "Trip ideas"],
      ]
        .filter((_, i) => !step || step === i + 1)
        .map(([db, title], i) => (
          <g key={db} className={s.arrive} style={{ animationDelay: 0.72 + i * 0.18 + "s" }}>
            <rect
              x="184"
              y={74 + i * 40}
              rx="6"
              width="234"
              height="34"
              fill={db === "main" ? "#edecff" : "#e3f8f3"}
            />
            <text x="195" y={96 + i * 40} fill={db === "main" ? "#4945c6" : "#05725f"}>
              {db}
            </text>
            <text x="290" y={96 + i * 40}>
              {title}
            </text>
          </g>
        ))}
    </>
  );
}

function Topology({ step }: { step: number }) {
  return (
    <>
      <g className={step < 2 ? s.connect : undefined}>
        {step === 2 ? (
          <>
            <Wire d="M56 70H224" />
            <Wire d="M224 70H392" delay={0.9} />
          </>
        ) : (
          <path
            d="M56 70H392"
            stroke={step ? "#abaaff" : "#a1adce"}
            strokeWidth="1.5"
            strokeDasharray={step ? undefined : "4 5"}
          />
        )}
        {[153, 321].map((x) => (
          <path
            key={x}
            d={`M${x} 65l6 5-6 5`}
            fill="none"
            stroke="#625ad9"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ))}
      </g>
      <Tile x={56} y={70} icon={Database} label="main" />
      <Tile x={224} y={70} icon={ArrowsLeftRight} label="Replication" active={!!step} delay={0.7} />
      <Tile x={392} y={70} icon={Database} label="report" active={step === 2} delay={1.6} />
      {[56, 392].map((x, i) => (
        <g key={x} className={i && step === 2 ? s.arrive : undefined} style={{ animationDelay: "1.65s" }}>
          <rect
            x={x - 42}
            y="134"
            width="84"
            height="28"
            rx="7"
            fill={!i || step === 2 ? "#e6e5ff" : "white"}
            stroke="#c6c8ed"
          />
          <text textAnchor="middle" x={x} y="153" className={s.accent}>
            {!i || step === 2 ? "notes" : "—"}
          </text>
        </g>
      ))}
    </>
  );
}

function Policies({ step }: { step: number }) {
  const rows = ["A", "B", "C", "D"];
  return (
    <>
      <Wire d={step ? "M120 41V109" : "M224 41 C224 94 120 55 120 109"} />
      {step ? (
        <Wire d="M180 105 V86 Q180 68 198 68 H310 Q328 68 328 86 V105" delay={1.5} />
      ) : (
        <Wire d="M224 41 C224 94 328 55 328 109" />
      )}
      <rect className={s.card} x={step ? 44 : 148} y="12" width="152" height="40" rx="10" />
      <text textAnchor="middle" x={step ? 120 : 224} y="37">
        4 notes
      </text>
      {(step ? ["Source", "Replica"] : ["Shard 1", "Shard 2"]).map((name, i) => (
        <g key={name} transform={`translate(${35 + i * 208} 92)`}>
          <rect width="170" height="81" rx="12" className={s.card} />
          <text x="85" y="26" textAnchor="middle">
            {name}
          </text>
          {rows.map((row, j) =>
            step || j % 2 === i ? (
              <g
                key={row}
                className={s.arrive}
                style={{ animationDelay: 0.83 + j * 0.13 + (step && i ? 1.5 : 0) + "s" }}
              >
                <rect
                  x={18 + 35 * j}
                  y="39"
                  width="29"
                  height="29"
                  rx="6"
                  fill={j % 2 ? "#cff5ed" : "#e6e5ff"}
                />
                <text x={32.5 + 35 * j} y="59" textAnchor="middle" fill={j % 2 ? "#076859" : "#4841bf"}>
                  {row}
                </text>
              </g>
            ) : null,
          )}
        </g>
      ))}
    </>
  );
}

function Storage() {
  const [size, setSize] = useState(300);
  const free = 700 - size;
  return (
    <figure className={s.figure}>
      <label className={s.slider}>
        Notes partition <b>{size} MB</b>
        <input
          type="range"
          min="100"
          max="700"
          step="25"
          value={size}
          aria-valuetext={size + " megabytes"}
          onChange={(e) => setSize(Number(e.target.value))}
        />
      </label>
      <div className={s.capacity}>
        <div className={s.total}>
          1,000 MB account <b>{free} MB available</b>
        </div>
        <svg viewBox="0 0 1000 76" preserveAspectRatio="none" aria-hidden="true">
          <rect width="1000" height="76" fill="#e4e8f2" />
          <rect width="100" height="76" fill="#ed9961" />
          <rect x="100" width="200" height="76" fill="#198c87" />
          <rect className={s.reserved} x="300" width={size} height="76" fill="#aba5fa" />
          <rect x="300" width="80" height="76" fill="#5046db" />
        </svg>
        <div className={s.legend}>
          {[
            "Backups · 100 MB",
            "Other · 200 MB",
            "Notes used · 80 MB",
            "Notes unused · " + (size - 80) + " MB",
          ].map((label, i) => (
            <span key={i}>{label}</span>
          ))}
        </div>
      </div>
      <figcaption>
        Move the slider to resize this example. The notes still use 80 MB. The unused {size - 80} MB stays
        reserved for notes.
      </figcaption>
    </figure>
  );
}

const scenes = {
  clusters: Cluster,
  pollydb: RecordShape,
  databases: Databases,
  topology: Topology,
  policies: Policies,
};
export default function ConceptPreview({ topic }: { topic: Concept }) {
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);
  if (topic === "storage") return <Storage />;
  const Scene = scenes[topic];
  const choices = examples[topic];
  return (
    <figure className={s.figure} aria-label={concepts[topic].title + " example"}>
      <div role="group" aria-label="Choose an example" className={s.controls}>
        {choices.map(([label], i) => (
          <button
            type="button"
            key={label}
            aria-pressed={step === i}
            onClick={() => {
              setStep(i);
              setRun((r) => r + 1);
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className={s.replay}
          aria-label="Replay animation"
          title="Replay animation"
          onClick={() => setRun((r) => r + 1)}
        >
          <ArrowClockwise size={17} />
        </button>
      </div>
      <div className={s.canvas}>
        <svg viewBox="0 0 448 186" aria-hidden="true" fill="currentColor">
          <Scene key={run} step={step} />
        </svg>
      </div>
      <figcaption aria-live="polite">{choices[step][1]}</figcaption>
    </figure>
  );
}
