import type { workspaceNavigation } from "./workspace-navigation";

// Chapter boundaries in seconds, aligned to workspace-tour-v1.mp3.
export const tourSteps = [
  {
    id: "home", start: 0, title: "Your cluster at a glance",
    text: "Welcome to Pollybase. This is your cluster overview. Once you connect a database, you can check its status, see your topology, and track query activity here.",
  },
  {
    id: "databases", start: 9.81, title: "Connect a database",
    text: "Start in Databases. Choose Connect database, select your provider, and enter your connection details. Saving tests the connection for you.",
  },
  {
    id: "topology", start: 19, title: "Map your connections",
    text: "Open Topology to see how your databases fit together. Check which databases are connected before you decide where traffic should go.",
  },
  {
    id: "policies", start: 26.6, title: "Decide where data goes",
    text: "In Policies, routing directs traffic, replication keeps copies, and sharding divides rows across databases. Review the placement before applying changes.",
  },
  {
    id: "data", start: 37.39, title: "Find a record",
    text: "Use the Data Workspace to browse tables and run SQL. Try filtering the orders table by ID to find one record.",
  },
  {
    id: "operations", start: 45.55, title: "Back up before moving data",
    text: "Data Operations is where you move and protect data. Before a migration, take a backup. You can restore it to a separate location for review.",
  },
  {
    id: "automation", start: 54.5, title: "Build a workflow",
    text: "Open Automation to build a workflow. Choose what triggers it, then review the actions it will run.",
  },
  {
    id: "cron", start: 60.42, title: "Schedule a query",
    text: "For recurring SQL jobs, use Cron. Choose the target, set a schedule, and double-check the query before enabling it.",
  },
  {
    id: "monitoring", start: 68.47, title: "Check database health",
    text: "Monitoring shows how your cluster is performing. Check probe latency and success rate together to spot slow or unreachable databases.",
  },
  {
    id: "events", start: 77.23, title: "Trace an alert",
    text: "If something goes wrong, open Logs and Alerts. Filter events by severity, then check which database reported the problem.",
  },
  {
    id: "settings", start: 85.2, title: "Create an API key",
    text: "In Cluster Settings, open API Keys to create a key for your app. Grant only the permissions it needs. You can replay this tour from Overview at any time.",
  },
] as const satisfies readonly {
  id: (typeof workspaceNavigation)[number]["id"];
  start: number;
  title: string;
  text: string;
}[];

export type TourChapter = (typeof tourSteps)[number]["id"];
