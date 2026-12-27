const format = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function Time({ date }: { date: Date | string }) {
  const at = new Date(date);
  return <time dateTime={at.toISOString()}>{format.format(at)}</time>;
}
