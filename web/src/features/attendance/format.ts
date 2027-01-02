const dayLabel = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

export function formatDate(date: string) {
  return dayLabel.format(new Date(`${date}T00:00:00Z`));
}

export function completedTime(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  if (minutes === 0) return milliseconds > 0 ? "<1 min" : "0m";
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export function formatTime(
  instant: string,
  timeZone: string,
  withDate = false,
) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    ...(withDate && { dateStyle: "medium" }),
    timeStyle: "short",
    hourCycle: "h23",
  }).format(new Date(instant));
}
