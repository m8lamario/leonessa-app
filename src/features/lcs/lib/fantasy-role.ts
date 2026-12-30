const ROLE_ALIASES: Record<string, "PORTIERE" | "DIFENSORE" | "CENTROCAMPISTA" | "ATTACCANTE"> = {
  portiere: "PORTIERE",
  por: "PORTIERE",
  gk: "PORTIERE",
  goalkeeper: "PORTIERE",
  keeper: "PORTIERE",
  p: "PORTIERE",
  difensore: "DIFENSORE",
  difensori: "DIFENSORE",
  dif: "DIFENSORE",
  df: "DIFENSORE",
  defender: "DIFENSORE",
  d: "DIFENSORE",
  centrocampista: "CENTROCAMPISTA",
  centrocampisti: "CENTROCAMPISTA",
  cen: "CENTROCAMPISTA",
  cc: "CENTROCAMPISTA",
  mf: "CENTROCAMPISTA",
  midfielder: "CENTROCAMPISTA",
  mid: "CENTROCAMPISTA",
  c: "CENTROCAMPISTA",
  attaccante: "ATTACCANTE",
  attaccanti: "ATTACCANTE",
  att: "ATTACCANTE",
  fw: "ATTACCANTE",
  forward: "ATTACCANTE",
  striker: "ATTACCANTE",
  a: "ATTACCANTE",
};

export type FantasyRoleName = "PORTIERE" | "DIFENSORE" | "CENTROCAMPISTA" | "ATTACCANTE";

export function normalizeLcsPositionToFantasyRole(position: string | null | undefined): FantasyRoleName {
  if (!position) return "CENTROCAMPISTA";
  const key = position
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!key) return "CENTROCAMPISTA";
  return ROLE_ALIASES[key] ?? "CENTROCAMPISTA";
}
