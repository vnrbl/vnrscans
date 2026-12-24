// Match public.current_season(). End dates are exclusive.
const origin = Date.UTC(2026, 11, 15);
const lengthMs = 60 * 86400000;
export function currentSeason(now = Date.now()) {
  return Math.max(1, 1 + Math.floor((now - origin) / lengthMs));
}
export function seasonDates(number: number) {
  const date = (ms: number) =>
    new Date(ms).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  return (
    date(origin + (number - 1) * lengthMs) + " – " + date(origin + number * lengthMs - 1) + " UTC"
  );
}
