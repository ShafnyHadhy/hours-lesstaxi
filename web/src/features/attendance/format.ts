const dayLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(date: string) {
  return dayLabel.format(new Date(`${date}T00:00:00Z`));
}

export function completedTime(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  if (milliseconds > 0 && milliseconds < 1000) return "<1s";
  if (minutes === 0) return Math.floor(milliseconds / 1000) + "s";
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes}m`;
  return `${hours}h ${String(remainingMinutes).padStart(2, "0")}m`;
}

export function formatElapsed(milliseconds: number) {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainingSeconds = seconds % 60;
  return [hours, minutes, remainingSeconds]
    .map((unit) => String(unit).padStart(2, "0"))
    .join(":");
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

export function monthLabel(month: string) {
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T12:00:00Z`));
}
