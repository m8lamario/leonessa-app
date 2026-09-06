import { compareNumericRows, type CompareRow } from "./identity";
import { formatEconomyAmount } from "@/features/rewards/format";
import type { UserShowcase } from "../types/profile";

export function buildShowcaseStats(showcase: UserShowcase) {
  return [
    {
      label: "Ranking",
      value: `#${showcase.rankingPosition}`,
      detail: `${formatEconomyAmount(showcase.totalXp)} XP`,
    },
    {
      label: "Livello",
      value: String(showcase.level),
      detail: showcase.nextLevelXP
        ? `${formatEconomyAmount(showcase.currentXP)} / ${formatEconomyAmount(showcase.nextLevelXP)} XP`
        : "Livello massimo",
    },
    {
      label: "LP",
      value: formatEconomyAmount(showcase.totalLp),
      detail: "saldo spendibile",
    },
    {
      label: "Fanta",
      value: showcase.fantaPosition ? `#${showcase.fantaPosition}` : "—",
      detail: showcase.fantaPoints != null ? `${showcase.fantaPoints} pt` : "Squadra non creata",
    },
    {
      label: "Pronostici",
      value: showcase.predictionPercent != null ? `${showcase.predictionPercent}%` : "—",
      detail:
        showcase.predictionSettled > 0
          ? `${showcase.predictionSettled} liquidati`
          : "Nessun pronostico chiuso",
    },
    {
      label: "Badge",
      value: String(showcase.badgeCount),
      detail: "ottenuti",
    },
    {
      label: "Missioni",
      value: String(showcase.missionsCompleted),
      detail: "completate",
    },
    {
      label: "Eventi",
      value: String(showcase.eventsAttended),
      detail: "partecipati",
    },
    {
      label: "Referral",
      value: String(showcase.referralsCompleted),
      detail: "completati",
    },
  ];
}

export function buildProfileComparison(yours: UserShowcase, theirs: UserShowcase): CompareRow[] {
  return [
    compareNumericRows("Livello", yours.level, theirs.level),
    compareNumericRows("XP", yours.totalXp, theirs.totalXp),
    compareNumericRows("LP", yours.totalLp, theirs.totalLp),
    compareNumericRows("Ranking", yours.rankingPosition, theirs.rankingPosition, {
      invert: true,
      prefix: "#",
    }),
    compareNumericRows("Fanta", yours.fantaPosition, theirs.fantaPosition, {
      invert: true,
      prefix: "#",
      empty: "—",
    }),
    compareNumericRows("Punti Fanta", yours.fantaPoints, theirs.fantaPoints),
    compareNumericRows("Badge", yours.badgeCount, theirs.badgeCount),
    compareNumericRows("Pronostici", yours.predictionPercent, theirs.predictionPercent, {
      suffix: "%",
    }),
    compareNumericRows("Missioni", yours.missionsCompleted, theirs.missionsCompleted),
  ];
}
