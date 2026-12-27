export function calendarMonth(date: string, delta = 0) {
  const first = new Date(date.slice(0, 7) + "-01T00:00:00Z");
  first.setUTCMonth(first.getUTCMonth() + delta);
  const month = first.toISOString().slice(0, 7);
  const offset = (first.getUTCDay() + 6) % 7;
  first.setUTCMonth(first.getUTCMonth() + 1, 0);
  const days = Array.from({ length: first.getUTCDate() }, (_, i) =>
    month + "-" + String(i + 1).padStart(2, "0"));
  return { month, offset, days };
}
