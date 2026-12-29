const batchSize = 1000;
const suffix = /\bFROM\s+generate_series\s*\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)(\s+(?:AS\s+)?[a-z_][a-z_0-9]*\s*;?\s*)$/i;

// The backend still validates every expression, target and confirmed range.
export function generatedBatches(sql: string) {
  if (sql.length > 131072 || !/^\s*INSERT\s+INTO\b/i.test(sql)) return;
  const match = suffix.exec(sql);
  if (!match) return;
  const first = Number(match[1]), last = Number(match[2]);
  const total = last - first + 1;
  if (first < -1e9 || last > 1e9 || total <= batchSize || total > 5_000_000) return;
  const prefix = sql.slice(0, match.index);
  const statement = (start: number) =>
    prefix + 'FROM generate_series(' + start + ', ' + Math.min(start + batchSize - 1, last) + ')' + match[3];
  return { first, last, total, statement, preview: statement(first) };
}

export type BatchProgress = { completed: number; total: number };
export const batchNotice = 'Large inserts commit every 1,000 rows. Keep this tab open. Stopping or an error leaves completed batches saved. Timestamps can differ between batches.';

export async function runGeneratedBatches(
  plan: NonNullable<ReturnType<typeof generatedBatches>>,
  send: (sql: string) => Promise<{ inserted?: number; affected?: number }>,
  progress: (value: BatchProgress) => void,
  stopped: () => boolean,
) {
  const { first, last, total } = plan;
  let completed = 0;
  progress({ completed, total });
  while (completed < total) {
    const start = first + completed;
    const end = Math.min(last, start + batchSize - 1);
    if (stopped()) throw Error(`Stopped after ${completed.toLocaleString()} committed rows. Next series value is ${start}.`);
    try {
      const result = await send(plan.statement(start));
      if (Number(result.inserted ?? result.affected) !== end - start + 1) {
        throw Error('The database did not confirm the expected row count.');
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Request failed.';
      throw Error(`${reason} ${completed.toLocaleString()} rows confirmed. Verify range ${start}–${end} before retrying. Later ranges were not sent.`);
    }
    completed += end - start + 1;
    progress({ completed, total });
  }
  return { inserted: completed };
}
