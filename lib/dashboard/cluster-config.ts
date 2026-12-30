export const audiences = ["Personal", "Startup team", "Enterprise platform"] as const;
export const useCases = ["Multi-provider HA topology", "Sharded PostgreSQL cluster", "Cross-cloud read replication", "Zero-downtime migration"] as const;
export const providers = ["AWS RDS", "Neon", "Supabase", "MongoDB Atlas", "Multiple providers"] as const;
export const topologies = ["Custom", "Mirrored", "Sharded", "Private bridge"] as const;

export type NewCluster = {
  region?: string;
  name: string;
  topology: string;
  audience: string;
  useCase: string;
  provider: string;
};

export type ClusterDraft = NewCluster & {
  id?: string;
  databaseCount?: number;
  plan: string;
};

export const isValidUserId = (value: string) => /^[a-zA-Z0-9_-]{1,64}$/.test(value);
export const clusterPath = (userId: string) => `/dashboard/${encodeURIComponent(userId)}/cluster`;
export const workspacePath = (userId: string, clusterId: string, view = "home") => `/dashboard/${encodeURIComponent(userId)}/${encodeURIComponent(clusterId)}/workspace?=${encodeURIComponent(view)}`;

// Resolve stable identity before supporting an older display-name URL.
export function resolveCluster<T extends ClusterDraft>(clusters:readonly T[],reference:string){
  return clusters.find(cluster=>cluster.id===reference)??clusters.find(cluster=>cluster.name===reference);
}

export function validateClusterDraft(value: NewCluster): string | null {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,62}$/.test(value.name)) return "Use 2–63 letters, numbers, spaces, hyphens, or underscores for the cluster name.";
  if (!topologies.some(item => item === value.topology)) return "Select a valid topology.";
  if (!audiences.some(item => item === value.audience)) return "Select who the cluster is for.";
  if (value.useCase && !useCases.some(item => item === value.useCase)) return "Select a valid use case.";
  if (value.provider && !providers.some(item => item === value.provider)) return "Select an available provider.";
  return null;
}
