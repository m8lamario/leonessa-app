export type RewardEventKind = "XP_LP" | "LEVEL_UP" | "BADGE";

export type RewardEventToastInput = {
  kind: RewardEventKind;
  xpDelta: number;
  lpDelta: number;
  levelFrom: number | null;
  levelTo: number | null;
  title: string;
};

export type RewardEventCopy = {
  headline: string;
  subtitle: string;
};

function signedAmount(value: number, unit: "XP" | "LP") {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toLocaleString("it-IT")} ${unit}`;
}

export function buildRewardEventCopy(event: RewardEventToastInput): RewardEventCopy {
  if (event.kind === "LEVEL_UP") {
    const from = event.levelFrom ?? "?";
    const to = event.levelTo ?? "?";
    return {
      headline: `Livello ${from} → ${to}`,
      subtitle: event.title || "Nuovo livello raggiunto",
    };
  }

  if (event.kind === "BADGE") {
    return {
      headline: "Nuovo badge",
      subtitle: event.title,
    };
  }

  const parts: string[] = [];
  if (event.xpDelta) parts.push(signedAmount(event.xpDelta, "XP"));
  if (event.lpDelta) parts.push(signedAmount(event.lpDelta, "LP"));

  return {
    headline: parts.join("       ") || event.title,
    subtitle: parts.length > 0 ? event.title : "",
  };
}

export function shouldShowRewardEvent(event: RewardEventToastInput) {
  if (event.kind === "LEVEL_UP" || event.kind === "BADGE") return true;
  return event.xpDelta !== 0 || event.lpDelta !== 0;
}
