export const workspaceNavigation = [
  { id: "home", label: "Overview", group: "", description: "Your cluster at a glance." },
  { id: "databases", label: "Databases", group: "Infrastructure", description: "Manage the independently hosted databases connected to this cluster." },
  { id: "topology", label: "Topology", group: "Infrastructure", description: "Organize database instances and define their roles in your topology." },
  { id: "policies", label: "Policies", group: "Orchestration", description: "Configure routing, replication, and sharding policies for your databases." },
  { id: "automation", label: "Automation", group: "Orchestration", description: "Manage automated workflows for your cluster." },
  { id: "cron", label: "Cron", group: "Orchestration", description: "Schedule recurring SQL jobs for policies and databases." },
  { id: "data", label: "Data Workspace", group: "Data management", description: "Explore data across your connected database instances." },
  { id: "operations", label: "Data Operations", group: "Data management", description: "Review migrations and data movement between connected instances." },
  { id: "monitoring", label: "Monitoring", group: "Observability", description: "Review connectivity, query metrics, capacity, and latency." },
  { id: "events", label: "Logs & Alerts", group: "Observability", description: "Review cluster events, alerts, and operational logs." },
  { id: "settings", label: "Cluster Settings", group: "Settings", description: "Review the configuration of this cluster." },
] as const;
