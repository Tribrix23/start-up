export const clusterPlans = [
  { value: "Developer", label: "Developer — $0/month" },
  { value: "Pro", label: "Pro — $22/month (7-day free trial)" },
  { value: "Business Basic", label: "Business Basic — $49/month" },
  { value: "Business Pro", label: "Business Pro — $99/month" },
  { value: "Enterprise", label: "Enterprise — Custom" },
] as const;

export const audiences = ["Personal", "Startup team", "Enterprise platform"] as const;
export const useCases = ["Multi-provider HA topology", "Sharded PostgreSQL cluster", "Cross-cloud read replication", "Zero-downtime migration"] as const;
export const providers = ["AWS RDS", "Neon", "Supabase", "MongoDB Atlas", "Multiple providers"] as const;
export const topologies = ["Custom", "Mirrored", "Sharded", "Private bridge"] as const;

export type ClusterDraft = {
	region?:string;
  id?: string;
  databaseCount?: number;
  planStatus?: "active" | "requested";
  name: string;
  plan: string;
  topology: string;
  audience: string;
  useCase: string;
  provider: string;
};

export const isValidUserId = (value: string) => /^[a-zA-Z0-9_-]{1,64}$/.test(value);
export const clusterPath = (userId: string) => `/dashboard/${encodeURIComponent(userId)}/cluster`;
export const workspacePath = (userId: string, clusterId: string, view = "home") => `/dashboard/${encodeURIComponent(userId)}/${encodeURIComponent(clusterId)}/workspace?=${encodeURIComponent(view)}`;

// Resolve stable identity before supporting an older display-name URL.
export function resolveCluster<T extends ClusterDraft>(clusters:readonly T[],reference:string){
  return clusters.find(cluster=>cluster.id===reference)??clusters.find(cluster=>cluster.name===reference);
}

export function validateClusterDraft(value: ClusterDraft): string | null {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,62}$/.test(value.name)) return "Use 2–63 letters, numbers, spaces, hyphens, or underscores for the cluster name.";
  if (!clusterPlans.some(plan => plan.value === value.plan)) return "Select an available plan.";
  if (!topologies.some(item => item === value.topology)) return "Select a valid topology.";
  if (!audiences.some(item => item === value.audience)) return "Select who the cluster is for.";
  if (value.useCase && !useCases.some(item => item === value.useCase)) return "Select a valid use case.";
  if (value.provider && !providers.some(item => item === value.provider)) return "Select an available provider.";
  return null;
}
