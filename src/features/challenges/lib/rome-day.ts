const ROME_TIME_ZONE = "Europe/Rome";

type RomeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

function romeDateParts(date: Date): RomeParts {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ROME_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
  };
}

function romeLocalToUtc(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  for (const offsetHours of [1, 2]) {
    const utc = new Date(Date.UTC(year, month - 1, day, hour - offsetHours, minute, 0, 0));
    const local = romeDateParts(utc);
    if (
      local.year === year &&
      local.month === month &&
      local.day === day &&
      local.hour === hour &&
      local.minute === minute
    ) {
      return utc;
    }
  }
  return new Date(Date.UTC(year, month - 1, day, hour - 2, minute, 0, 0));
}

export function romeDayKey(now: Date): string {
  const { year, month, day } = romeDateParts(now);
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day
    .toString()
    .padStart(2, "0")}`;
}

export function romeDayBounds(dayKey: string): { start: Date; end: Date } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) {
    throw new TypeError("dayKey deve essere YYYY-MM-DD.");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = romeLocalToUtc(year, month, day, 0, 0);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const end = romeLocalToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, 0);
  return { start, end };
}
