const LABELS: Record<string, string> = {
  GOAL: "Gol",
  ASSIST: "Assist",
  YELLOW_CARD: "Cartellino giallo",
  RED_CARD: "Cartellino rosso",
  OWN_GOAL: "Autogol",
  MVP: "MVP",
};

export function matchEventLabel(type: string): string {
  return LABELS[type] ?? type.replaceAll("_", " ");
}
