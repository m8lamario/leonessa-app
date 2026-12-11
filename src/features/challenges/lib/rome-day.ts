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

function addCalendarDays(year: number, month: number, day: number, delta: number) {
  const utc = new Date(Date.UTC(year, month - 1, day + delta));
  return { year: utc.getUTCFullYear(), month: utc.getUTCMonth() + 1, day: utc.getUTCDate() };
}

function romeWeekdayMonday0(date: Date): number {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: ROME_TIME_ZONE,
    weekday: "short",
  }).format(date);
  const map: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  return map[weekday] ?? 0;
}

function isoWeekKeyFromMonday(year: number, month: number, day: number): string {
  const thursday = addCalendarDays(year, month, day, 3);
  const isoYear = thursday.year;
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(Date.UTC(isoYear, 0, 4 - jan4Day + 1));
  const monday = Date.UTC(year, month - 1, day);
  const week = Math.round((monday - mondayWeek1.getTime()) / 604_800_000) + 1;
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

function mondayYmdOfRomeWeek(date: Date) {
  const parts = romeDateParts(date);
  const mondayOffset = romeWeekdayMonday0(date);
  return addCalendarDays(parts.year, parts.month, parts.day, -mondayOffset);
}

export function romeWeekKey(now: Date): string {
  const monday = mondayYmdOfRomeWeek(now);
  return isoWeekKeyFromMonday(monday.year, monday.month, monday.day);
}

export function romeWeekBounds(weekKey: string): { start: Date; end: Date } {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) {
    throw new TypeError("weekKey deve essere YYYY-Www.");
  }
  const isoYear = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(Date.UTC(isoYear, 0, 4 - jan4Day + 1));
  const monday = new Date(mondayWeek1.getTime() + (week - 1) * 604_800_000);
  const year = monday.getUTCFullYear();
  const month = monday.getUTCMonth() + 1;
  const day = monday.getUTCDate();
  const start = romeLocalToUtc(year, month, day, 0, 0);
  const next = addCalendarDays(year, month, day, 7);
  const end = romeLocalToUtc(next.year, next.month, next.day, 0, 0);
  return { start, end };
}

export function previousRomeWeekKey(now: Date): string {
  const { start } = romeWeekBounds(romeWeekKey(now));
  return romeWeekKey(new Date(start.getTime() - 1));
}

export function nextRomeMonday(now: Date): Date {
  const current = romeWeekKey(now);
  const { end } = romeWeekBounds(current);
  return end;
}
