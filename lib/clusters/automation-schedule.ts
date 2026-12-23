export function formatInterval(seconds: number) {
  for (const [size, unit] of [[86400, "day"], [3600, "hour"], [60, "minute"]] as const) {
    if (seconds % size === 0) {
      const count = seconds / size;
      return count === 1 ? "Every " + unit : "Every " + count + " " + unit + "s";
    }
  }
  return "Every " + seconds + " seconds";
}

export function parseSchedule(input: string) {
  const value = input.trim().replace(/\s+/g, " ");
  const duration = /^(?:every )?(\d+) *(\*|m|min|minutes?|h|hours?|d|days?)$/i.exec(value);
  const step = /^\*\/(\d+)$/.exec(value);
  if (duration || step) {
    const unit = duration?.[2].toLowerCase()[0];
    const seconds = Number(duration?.[1] ?? step?.[1]) * (unit === "d" ? 86400 : unit === "h" ? 3600 : 60);
    if (seconds >= 60 && seconds <= 2147483647) {
      return { payload: { intervalSeconds: seconds }, preview: formatInterval(seconds) + " · First check runs immediately." };
    }
  }
  if (value.split(" ").length === 5 && /^[a-z0-9*,/ -]+$/i.test(value)) {
    return { payload: { cron: value }, preview: "Cron · UTC · First check runs at the next match." };
  }
  return null;
}
