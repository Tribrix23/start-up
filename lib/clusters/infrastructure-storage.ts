export type StoragePartition = {
  id: string; clusterId: string; region?: string; name: string; label: string;
  allocatedBytes: string; usedBytes: string;
};
type StorageInfrastructure = {
  clusterId?: string; region?: string; partitions?: StoragePartition[];
  databases?: {id: string; name: string; allocatedBytes: string; usedBytes: string}[];
  accountStorage?: {reservedBytes: string};
};

// Older settings services returned every cluster's partitions. Keep the client
// boundary even after the API is upgraded; the plan allowance stays global.
export function clusterStorageView(data: StorageInfrastructure | null, clusterId: string) {
  const owned = !data?.clusterId || data.clusterId === clusterId;
  const local = !owned ? [] : data?.partitions
    ? data.partitions.filter(partition => partition.clusterId === clusterId)
    : (data?.databases ?? []).map(db => ({...db, clusterId, region: data?.region, label: ''}));
  const partitions = local.map((partition, index) => ({...partition, label: `Partition ${index + 1}`}));
  const localAllocated = partitions.reduce((total, partition) => total + Number(partition.allocatedBytes), 0);
  const otherAllocated = Math.max(0, Number(data?.accountStorage?.reservedBytes ?? 0) - localAllocated);
  return {partitions, localAllocated, otherAllocated};
}

export function maximumPartitionBytes(capacity: number, backups: number, otherClusters: number, otherPartitions: number, original: number) {
  // Account-wide allocations, including hidden clusters, still reserve space.
  return Math.max(original, capacity - backups - otherClusters - otherPartitions);
}
