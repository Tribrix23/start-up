import type { SVGProps } from "react";

interface IconProps extends Omit<SVGProps<SVGSVGElement>, "width" | "height"> {
  size?: number;
}

function Svg({ size = 16, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      stroke="currentColor"
      strokeWidth={18}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function ArrowRight(props: IconProps) {
  return <Svg {...props}><line x1="40" y1="128" x2="216" y2="128" /><polyline points="144 56 216 128 144 200" /></Svg>;
}

export function ArrowLeft(props: IconProps) {
  return <Svg {...props}><line x1="216" y1="128" x2="40" y2="128" /><polyline points="112 56 40 128 112 200" /></Svg>;
}

export function Check(props: IconProps) {
  return <Svg {...props}><polyline points="40 144 96 200 224 72" /></Svg>;
}

export function Key(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="160" cy="96" r="48" />
      <line x1="126" y1="130" x2="40" y2="216" />
      <line x1="72" y1="184" x2="96" y2="208" />
      <line x1="96" y1="160" x2="120" y2="184" />
    </Svg>
  );
}

export function BracketsCurly(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M80 40C40 40 64 128 24 128c40 0 16 88 56 88" />
      <path d="M176 40c40 0 16 88 56 88-40 0-16 88-56 88" />
    </Svg>
  );
}

export function GridFour(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="44" y="44" width="68" height="68" rx="10" />
      <rect x="144" y="44" width="68" height="68" rx="10" />
      <rect x="44" y="144" width="68" height="68" rx="10" />
      <rect x="144" y="144" width="68" height="68" rx="10" />
    </Svg>
  );
}

export function Database(props: IconProps) {
  return (
    <Svg {...props}>
      <ellipse cx="128" cy="72" rx="84" ry="36" />
      <path d="M44 72v56c0 20 37.6 36 84 36s84-16 84-36V72" />
      <path d="M44 128v56c0 20 37.6 36 84 36s84-16 84-36v-56" />
    </Svg>
  );
}

export function ArrowsClockwise(props: IconProps) {
  return (
    <Svg {...props}>
      <polyline points="176 100 216 100 216 60" />
      <path d="M204 100a80 80 0 0 0-140-24" />
      <polyline points="80 156 40 156 40 196" />
      <path d="M52 156a80 80 0 0 0 140 24" />
    </Svg>
  );
}

export function ArrowsLeftRight(props: IconProps) {
  return (
    <Svg {...props}>
      <polyline points="176 144 208 176 176 208" />
      <line x1="48" y1="176" x2="208" y2="176" />
      <polyline points="80 112 48 80 80 48" />
      <line x1="208" y1="80" x2="48" y2="80" />
    </Svg>
  );
}

export function LockKey(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="40" y="92" width="176" height="124" rx="14" />
      <path d="M88 92V64a40 40 0 0 1 80 0v28" />
      <circle cx="128" cy="144" r="14" />
      <line x1="128" y1="158" x2="128" y2="184" />
    </Svg>
  );
}

export function ShieldCheck(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M44 56h168v56c0 68-60 98-84 108-24-10-84-40-84-108V56z" />
      <polyline points="92 132 118 158 168 108" />
    </Svg>
  );
}

export function Code(props: IconProps) {
  return (
    <Svg {...props}>
      <polyline points="68 88 24 128 68 168" />
      <polyline points="188 88 232 128 188 168" />
      <line x1="152" y1="48" x2="104" y2="208" />
    </Svg>
  );
}

export function Table(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="32" y="56" width="192" height="144" rx="10" />
      <line x1="32" y1="104" x2="224" y2="104" />
      <line x1="32" y1="152" x2="224" y2="152" />
      <line x1="92" y1="104" x2="92" y2="200" />
    </Svg>
  );
}

export function Columns(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="36" y="48" width="76" height="160" rx="10" />
      <rect x="144" y="48" width="76" height="160" rx="10" />
    </Svg>
  );
}

export function TopologyIcon(props: IconProps) {
  return (
    <Svg strokeWidth={16} {...props}>
      <path d="m106 78 12 28m33 14 26-9m-67 33-36 32m73-33 34 26" />
      <circle cx="128" cy="128" r="24" />
      <circle cx="96" cy="56" r="24" />
      <circle cx="200" cy="104" r="24" />
      <circle cx="56" cy="192" r="24" />
      <circle cx="200" cy="184" r="24" />
    </Svg>
  );
}
