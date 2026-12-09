const ROME_TIME_ZONE = "Europe/Rome";
export const QUIET_HOURS_START_HOUR = 22;
export const QUIET_HOURS_END_HOUR = 8;

type RomeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

function romeParts(date: Date): RomeParts {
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

function romeLocalToUtc(year: number, month: number, day: number, hour: number, minute = 0): Date {
  for (const offsetHours of [1, 2]) {
    const utc = new Date(Date.UTC(year, month - 1, day, hour - offsetHours, minute, 0, 0));
    const local = romeParts(utc);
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
  return new Date(Date.UTC(year, month - 1, day, hour - 1, minute, 0, 0));
}

function addRomeDays(parts: RomeParts, days: number): RomeParts {
  const utcNoon = Date.UTC(parts.year, parts.month - 1, parts.day + days, 12, 0, 0);
  return romeParts(new Date(utcNoon));
}

/** Quiet hours are fixed 22:00–08:00 Europe/Rome and are not user-configurable. */
export function isWithinQuietHours(now: Date): boolean {
  const hour = romeParts(now).hour;
  return hour >= QUIET_HOURS_START_HOUR || hour < QUIET_HOURS_END_HOUR;
}

/** Next 08:00 Europe/Rome strictly after the current quiet window. */
export function nextQuietHoursEnd(now: Date): Date {
  const local = romeParts(now);
  const targetDay =
    local.hour >= QUIET_HOURS_END_HOUR ? addRomeDays(local, 1) : local;
  return romeLocalToUtc(
    targetDay.year,
    targetDay.month,
    targetDay.day,
    QUIET_HOURS_END_HOUR,
  );
}
