const topologyNodes = [
  [105, 40], [161.3, 72.5], [161.3, 137.5],
  [105, 170], [48.7, 137.5], [48.7, 72.5],
];
export default function Topology() {
  return (
    <div
      className="topology-visual"
      aria-label="A connected, distributed database topology"
    >
      <svg viewBox="0 0 210 210" fill="none" aria-hidden="true">
        <rect x="22" y="22" width="166" height="166" rx="19" stroke="#E2E8F0" />
        <circle cx="105" cy="105" r="65" stroke="#E2E8F0" />
        <circle
          cx="105"
          cy="105"
          r="83"
          stroke="#EEF0F5"
          strokeDasharray="3 5"
        />
        <g className="topology-spin">
          <path
            d="M105 40L161.3 72.5V137.5L105 170L48.7 137.5V72.5L105 40Z"
            stroke="#A3AEC0"
            strokeWidth="1.3"
          />
          <path
            d="M105 40V105M105 105L161.3 72.5M105 105L48.7 72.5M105 105V170M48.7 137.5L105 105L161.3 137.5"
            stroke="#CBD5E1"
            strokeWidth="1.2"
          />
          {topologyNodes.map(([cx, cy], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r="4"
              fill="white"
              stroke="#94A3B8"
              strokeWidth="1.5"
            />
          ))}
        </g>
        <circle cx="105" cy="105" r="13" fill="#EEF2FF" />
        <circle
          cx="105"
          cy="105"
          r="6"
          fill="white"
          stroke="#4F46E5"
          strokeWidth="2"
        />
      </svg>
      <span className="diagram-label">ONE LOGICAL CLUSTER</span>
    </div>
  );
}

