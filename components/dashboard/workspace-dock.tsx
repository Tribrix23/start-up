"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bell, Check, ListChecks, Table, TerminalWindow, TreeStructure, Gauge, HardDrives, ClockCounterClockwise } from "@phosphor-icons/react";
import { useDashboard } from "./dashboard-shell";
import NavigationIcon from "./navigation-icon";
import motion from "./navigation-motion.module.css";
import styles from "./dashboard-tools.module.css";

// Keep live actions with their owning page while presenting them in the dock.
export function WorkspaceDock({ children }: { children: ReactNode }) {
  const { dockTarget } = useDashboard();
  if (!dockTarget) return null;
  return createPortal(
    <div onClickCapture={event => {
      if (event.target instanceof Element && event.target.closest("button:enabled, a")) {
        dockTarget.closest("dialog")?.close();
      }
    }}>{children}</div>,
    dockTarget,
  );
}

const viewIcons: Record<string, ReactNode> = {
  rules: <ListChecks size={18} />,
  runs: <ClockCounterClockwise size={18} />,
  explorer: <Table size={18} />,
  sql: <TerminalWindow size={18} />,
  schema: <TreeStructure size={18} />,
  overview: <NavigationIcon name="home" />,
  performance: <Gauge size={18} />,
  usage: <HardDrives size={18} />,
  logs: <NavigationIcon name="events" />,
  alerts: <Bell size={18} />,
  migrations: <NavigationIcon name="operations" />,
  backups: <ClockCounterClockwise size={18} />,
};

export function DockChoices({ items, selected, onSelect }: {
  items: { id: string; label: string; icon?: ReactNode; count?: number }[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  return <WorkspaceDock>
    {items.map((item, index) =>
      <button key={item.id} type="button" className={motion.trigger} aria-current={selected === index ? "page" : undefined}
        onClick={() => {
          if (index !== selected) onSelect(index);
          window.scrollTo({ top: 0, behavior: "instant" });
        }}>
        {item.icon ?? viewIcons[item.id]}{item.label}
        {item.count !== undefined && <span className={styles.count}>{item.count}</span>}
        <Check className={styles.currentCheck} size={17} weight="bold" aria-hidden="true" />
      </button>
    )}
  </WorkspaceDock>;
}
