import { romeWeekBounds } from "@/features/challenges/lib/rome-day";

const rangeFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Rome",
});

const monthFormatter = new Intl.DateTimeFormat("it-IT", {
  month: "long",
  timeZone: "Europe/Rome",
});

const dayFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "numeric",
  timeZone: "Europe/Rome",
});

export function formatRomeWeekRange(weekKey: string): string {
  const { start, end } = romeWeekBounds(weekKey);
  const last = new Date(end.getTime() - 1);
  const startMonth = monthFormatter.format(start);
  const endMonth = monthFormatter.format(last);
  if (startMonth === endMonth) {
    return `Settimana ${dayFormatter.format(start)}–${dayFormatter.format(last)} ${endMonth}`;
  }
  return `Settimana ${rangeFormatter.format(start)} – ${rangeFormatter.format(last)}`;
}

export function weeklyPlayerNotifyCopy(input: {
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
}) {
  const number = input.jerseyNumber != null ? ` #${input.jerseyNumber}` : "";
  return {
    title: "Giocatore della settimana",
    body: `È uscito il giocatore della settimana: ${input.initials}${number} (${input.schoolShortName}).`,
  };
}

export function mvpNotifyCopy(input: {
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
}) {
  const number = input.jerseyNumber != null ? ` #${input.jerseyNumber}` : "";
  return {
    title: "MVP della partita",
    body: `MVP: ${input.initials}${number} (${input.schoolShortName}).`,
  };
}

export function formatVoteCountdown(closesAt: string | Date | null, now: number | Date): string | null {
  if (!closesAt) return null;
  const delta = new Date(closesAt).getTime() - (typeof now === "number" ? now : now.getTime());
  if (delta <= 0) return "Urne chiuse";
  const days = Math.floor(delta / 86_400_000);
  const hours = Math.floor((delta % 86_400_000) / 3_600_000);
  const minutes = Math.floor((delta % 3_600_000) / 60_000);
  if (days > 0) return `Chiude tra ${days}g ${hours}h`;
  if (hours > 0) return `Chiude tra ${hours}h ${minutes}m`;
  return `Chiude tra ${minutes}m`;
}
