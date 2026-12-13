export type OfficialMutationKind =
  | "TAKEOVER"
  | "START"
  | "GOAL"
  | "OWN_GOAL"
  | "YELLOW_CARD"
  | "RED_CARD"
  | "VOID_EVENT"
  | "FINISH"
  | "REOPEN";

export const OFFICIAL_MUTATION_KINDS = [
  "TAKEOVER",
  "START",
  "GOAL",
  "OWN_GOAL",
  "YELLOW_CARD",
  "RED_CARD",
  "VOID_EVENT",
  "FINISH",
  "REOPEN",
] as const satisfies readonly OfficialMutationKind[];

export const STATE_MUTATION_KINDS = new Set<OfficialMutationKind>([
  "TAKEOVER",
  "START",
  "FINISH",
  "REOPEN",
]);
