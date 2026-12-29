type Sample = { at: number; rows: number };

// Use elapsed time between successful status reads, including zero-progress reads.
export function copyRateMeter() {
  let job = "";
  let samples: Sample[] = [];
  return (key: string, rows: number, at: number) => {
    const last = samples.at(-1);
    if (!key || job !== key || (last && (rows < last.rows || at <= last.at || at - last.at > 10000))) {
      samples = [];
    }
    job = key;
    if (!key) return;
    samples.push({ at, rows });
    while (samples.length > 1 && samples[0].at < at - 30000) samples.shift();
    const first = samples[0];
    const elapsed = at - first.at;
    if (elapsed < 10000) return;
    return { rate: (rows - first.rows) * 1000 / elapsed, seconds: Math.round(elapsed / 1000) };
  };
}
