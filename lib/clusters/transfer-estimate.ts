export type TransferCapacity = {
  plan: string;
  tier: string;
  rowsPerSecond: number;
  bytesPerSecond: number;
  paused: boolean;
  inboundBytesPerSecond?: number;
};

type Source = {estimatedRows?: number; estimatedBytes?: number};

// These inputs are catalog estimates. Table pages are a proxy for payload.
// Indexes, skew, history overhead, WAL and incoming changes are separate.
export function estimateTransfer(tables: Source[], capacity: TransferCapacity, copies: number) {
  if (!tables.length || !Number.isInteger(copies) || copies < 1 || copies > 3) return null;
  const total = (field: keyof Source) => {
    let sum = 0;
    for (const table of tables) {
      const value = table[field];
      if (value == null || value <= 0 || !Number.isSafeInteger(value)) return null;
      sum += value;
    }
    return Number.isSafeInteger(sum) ? sum : null;
  };
  const rows = total('estimatedRows');
  const bytes = total('estimatedBytes');
  const outbound = bytes == null ? null : bytes * copies;
  const retained = bytes == null ? null : bytes * (1 + 2 * copies);
  const inbound = capacity.inboundBytesPerSecond ?? Infinity;
  const valid = inbound > 0 && !capacity.paused && capacity.rowsPerSecond > 0 && capacity.bytesPerSecond > 0;
  const seconds = valid && rows !== null && bytes !== null && outbound !== null
    ? Math.ceil(Math.max(bytes / inbound, rows / capacity.rowsPerSecond, outbound / capacity.bytesPerSecond))
    : null;
  return {rows, bytes, outbound, retained, seconds};
}
