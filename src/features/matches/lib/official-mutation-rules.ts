import { AppError } from "@/utils/errors";

import type { OfficialMutationKind } from "./official-mutation-kinds";

export const CARD_EVENT_KINDS = new Set<OfficialMutationKind>(["YELLOW_CARD", "RED_CARD"]);
export const MINUTE_REQUIRED_KINDS = new Set<OfficialMutationKind>([
  "GOAL",
  "OWN_GOAL",
  "YELLOW_CARD",
  "RED_CARD",
]);
export const SETTLEMENT_ALERT_KINDS = new Set<OfficialMutationKind>([
  "VOID_EVENT",
  "GOAL",
  "OWN_GOAL",
  "YELLOW_CARD",
  "RED_CARD",
]);

export function normalizedOptionalId(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function assertGoalAssistRules(input: {
  kind: OfficialMutationKind;
  playerId?: string | null;
  assistPlayerId?: string | null;
}) {
  const assistPlayerId = normalizedOptionalId(input.assistPlayerId);
  if (!assistPlayerId) return;
  if (input.kind === "OWN_GOAL") {
    throw new AppError("BAD_REQUEST", "L'assist non è ammesso su un autogol.", 400);
  }
  if (input.kind !== "GOAL") {
    throw new AppError("BAD_REQUEST", "L'assist è ammesso solo su un gol.", 400);
  }
  const playerId = normalizedOptionalId(input.playerId);
  if (!playerId) {
    throw new AppError("BAD_REQUEST", "L'assist richiede un marcatore.", 400);
  }
  if (playerId === assistPlayerId) {
    throw new AppError("BAD_REQUEST", "L'assistente deve essere diverso dal marcatore.", 400);
  }
}

export function assertCardPlayerRules(input: {
  kind: OfficialMutationKind;
  teamSide?: "HOME" | "AWAY";
  playerId?: string | null;
}) {
  if (!CARD_EVENT_KINDS.has(input.kind)) return;
  if (input.teamSide !== "HOME" && input.teamSide !== "AWAY") {
    throw new AppError("BAD_REQUEST", "Il lato (casa/ospiti) è obbligatorio.", 400);
  }
  if (!normalizedOptionalId(input.playerId)) {
    throw new AppError("BAD_REQUEST", "Il giocatore è obbligatorio per un cartellino.", 400);
  }
}

export function isAssistChildVoidForbidden(event: {
  type: string;
  parentEventId?: string | null;
}) {
  return event.type === "ASSIST" && Boolean(event.parentEventId);
}
