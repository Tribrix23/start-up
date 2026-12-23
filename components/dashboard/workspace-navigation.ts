import { ArrowsLeftRight, ChartLine, Clock, Database, GearSix, GridFour, Receipt, Table, TreeStructure, Lightning } from "@phosphor-icons/react";
import TopologyIcon from "./topology-icon";

export const workspaceNavigation = [
  { id: "home", label: "Overview", group: "", icon: GridFour, description: "Your cluster at a glance." },
  { id: "databases", label: "Databases", group: "Infrastructure", icon: Database, description: "Manage the independently hosted databases connected to this cluster." },
  { id: "topology", label: "Topology", group: "Infrastructure", icon: TopologyIcon, description: "Organize database instances and define their roles in your topology." },
  { id: "policies", label: "Policies", group: "Orchestration", icon: TreeStructure, description: "Configure routing, replication, and sharding policies for your databases." },
  { id: "automation", label: "Automation", group: "Orchestration", icon: Lightning, description: "Manage automated workflows for your cluster." },
  { id: "cron", label: "Cron", group: "Orchestration", icon: Clock, description: "Schedule recurring SQL jobs for policies and databases." },
  { id: "data", label: "Data Workspace", group: "Data management", icon: Table, description: "Explore data across your connected database instances." },
  { id: "operations", label: "Data Operations", group: "Data management", icon: ArrowsLeftRight, description: "Review migrations and data movement between connected instances." },
  { id: "monitoring", label: "Monitoring", group: "Observability", icon: ChartLine, description: "Review connectivity, query metrics, capacity, and latency." },
  { id: "events", label: "Logs & Alerts", group: "Observability", icon: Receipt, description: "Review cluster events, alerts, and operational logs." },
  { id: "settings", label: "Cluster Settings", group: "Settings", icon: GearSix, description: "Review the configuration of this cluster." },
] as const;
