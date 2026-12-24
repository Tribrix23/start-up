import { GearSix } from "@phosphor-icons/react";
import TopologyIcon from "./topology-icon";

export default function NavigationIcon({ name, size = 18 }: { name: string; size?: number }) {
  if (name === "topology") return <TopologyIcon size={size} />;
  if (name === "settings") return <GearSix size={size} aria-hidden="true" />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-navigation-icon={name}>
    {name === "infrastructure" && <><rect x="5" y="5" width="14" height="14" rx="2"/><path data-part="compute-core" d="M9 9h6v6H9z"/><path data-part="compute-pins" d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/></>}
    {name === "insert-row" && <><rect x="3" y="3" width="18" height="5" rx="1"/><g data-part="insert-row"><rect x="3" y="12" width="18" height="5" rx="1"/><path d="M12 19v4m-2-2h4"/></g></>}
    {name === "insert-column" && <><rect x="3" y="3" width="5" height="18" rx="1"/><g data-part="insert-column"><rect x="12" y="3" width="5" height="18" rx="1"/><path d="M21 10v4m-2-2h4"/></g></>}
    {name === "import-csv" && <><path d="M4 15v5h16v-5"/><g data-part="import-arrow"><path d="M12 3v12m-4-4 4 4 4-4"/></g></>}
    {name === "home" && <>{[[3,3],[13,3],[3,13],[13,13]].map(([x,y],index) => <g data-part="tile" key={index}><rect x={x} y={y} width="8" height="8" rx="1" /></g>)}</>}
    {name === "databases" && <><path d="M3 6v12c0 2.2 4 4 9 4s9-1.8 9-4V6" /><ellipse cx="12" cy="6" rx="9" ry="4" /><path data-part="database-layer" d="M3 10c0 2.2 4 4 9 4s9-1.8 9-4" /><path data-part="database-layer" d="M3 14c0 2.2 4 4 9 4s9-1.8 9-4" /></>}
    {name === "policies" && <><path d="M8 12h5M13 5v14h3M13 5h3" /><path data-part="policy-flow" d="M8 12h5V5h3M8 12h5v7h3" /><rect x="2" y="9" width="6" height="6" rx="1" /><rect x="16" y="2" width="6" height="6" rx="1" /><rect x="16" y="16" width="6" height="6" rx="1" /></>}
    {name === "automation" && <><path d="m14 2-11 12h8l-1 8 11-12h-8z" /><path data-part="energy-flow" d="m14 2-11 12h8l-1 8 11-12h-8z" /></>}
    {name === "cron" && <><circle cx="12" cy="12" r="9"/><path data-part="clock-hand" d="M12 6v6l4 2"/></>}
    {name === "data" && <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 9h18M3 14h18M8 9v11" /><path data-part="table-scan" d="M4 10h16" /></>}
    {name === "operations" && <><g data-part="arrow-out"><path d="M3 7h17m-4-4 4 4-4 4" /></g><g data-part="arrow-in"><path d="M21 17H4m4-4-4 4 4 4" /></g></>}
    {name === "monitoring" && <><path d="M3 3v18h18" /><path data-part="chart-line" d="m6 15 4-5 4 3 6-7" /></>}
    {name === "events" && <><path d="M4 3h16v19l-3-2-2 2-3-2-3 2-2-2-3 2z" /><path data-part="log-line" d="M8 7h8" /><path data-part="log-line" d="M8 11h8" /><path data-part="log-line" d="M8 15h5" /></>}
    {name === "general" && <><path d="M3 6h18M3 12h18M3 18h18" /><g data-part="slider"><circle cx="8" cy="6" r="2" fill="var(--dashboard-surface,#fff)" /></g><g data-part="slider"><circle cx="16" cy="12" r="2" fill="var(--dashboard-surface,#fff)" /></g><g data-part="slider"><circle cx="10" cy="18" r="2" fill="var(--dashboard-surface,#fff)" /></g></>}
    {name === "security" && <><path d="m12 2 8 3v6c0 5-4 8-8 11-4-3-8-6-8-11V5z" /><path data-part="shield-check" d="m8 12 3 3 5-6" /></>}
    {name === "keys" && <><circle cx="7.5" cy="8.5" r="5.5" /><circle cx="6.5" cy="7.5" r=".75" fill="currentColor" stroke="none" /><g data-part="key-shaft"><path d="m11.5 12.5 8 8 2-2-2-2 1-1-2-2-1 1-3-3" /></g></>}
    {name === "integrations" && <><path d="M4 4h5a3 3 0 1 1 6 0h5v5M20 15v5h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 1 0-6V4" /><path data-part="puzzle-tab" d="M20 9a3 3 0 1 1 0 6" /></>}
    {name === "account" && <><circle data-part="user-head" cx="12" cy="8" r="4" /><path data-part="user-body" d="M5 20a7 7 0 0 1 14 0" /></>}
    {name === "previews" && <><path d="M9 3h6M10 3v5.5L5.2 17.6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 1.8-2.9L14 8.5V3" /><path data-part="flask-liquid" d="M7.2 15h9.6" /><circle data-part="flask-bubble" cx="10.5" cy="18" r=".75" fill="currentColor" stroke="none" /><circle data-part="flask-bubble" cx="13.5" cy="17" r=".65" fill="currentColor" stroke="none" /></>}
    {name === "changelog" && <><path d="M8 21h10a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-3h4" /><path data-part="log-line" d="M10 8h6" /><path data-part="log-line" d="M10 12h6" /><path data-part="log-line" d="M10 16h4" /></>}
    {name === "light" && <><circle data-part="sun-core" cx="12" cy="12" r="4" /><g data-part="sun-rays"><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></g></>}
    {name === "dark" && <><path data-part="moon-crescent" d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" /><path data-part="moon-star" d="M18 4v3M16.5 5.5h3" /></>}
    {name === "system" && <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /><path data-part="table-scan" d="M5 7h14" /></>}
    {name === "signout" && <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><g data-part="arrow-out"><path d="M16 17l5-5-5-5M21 12H9" /></g></>}
    {name === "docs" && <><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /><path data-part="book-page" d="M12 7a4 4 0 0 1 4-4h5v14h-5a3 3 0 0 0-4 3z" fill="var(--dashboard-surface,#fff)" /></>}
    {name === "notifications" && <><path data-part="bell-body" d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path data-part="bell-clapper" d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>}
    {name === "billing" && <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /><path data-part="card-chip" d="M6 15h4" /><path data-part="table-scan" d="M4 10h16" /></>}
    {name === "activity" && <><path data-part="clock-arc" d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path data-part="clock-hand" d="M12 7v5l3 2" /></>}
  </svg>;
}
