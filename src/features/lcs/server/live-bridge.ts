import "server-only";

import type { MatchSide } from "@prisma/client";

import {
  isLcsLiveCommandsEnabled,
  isLcsStaffLiveS2SEnabled,
} from "@/features/lcs/lib/flags";
import type { LcsLiveCommandKind } from "@/features/lcs/lib/types";
import type { OfficialMutationKind } from "@/features/matches/lib/official-mutation-kinds";
import { overlayRosterSides } from "@/features/lcs/lib/staff-roster";
import type { OfficialMatchSnapshot } from "@/features/matches/lib/official-types";
import { AppError } from "@/utils/errors";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

import { lcsPostLiveCommand, lcsStaffAuthorize, lcsStaffRoster } from "./s2s-client";
import { LcsS2SError } from "./s2s-errors";
import { reReadLcsMatch } from "./sync-service";

export const LCS_LOCAL_WRITE_DISABLED =
  "Partita gestita da LegaCalcioStudenti. La scrittura locale è disabilitata.";

export function isLcsManagedMatch(match: { managedBy?: string | null; externalMatchId?: string | null }) {
  return match.managedBy === "LCS" || Boolean(match.externalMatchId);
}

function mapKind(kind: OfficialMutationKind): LcsLiveCommandKind | null {
  if (kind === "START") return "clock.start";
  if (kind === "FINISH") return "clock.finish";
  if (kind === "REOPEN") return "clock.reopen";
  if (kind === "GOAL" || kind === "OWN_GOAL" || kind === "YELLOW_CARD" || kind === "RED_CARD") {
    return "event.add";
  }
  if (kind === "VOID_EVENT") return "event.delete";
  return null;
}

async function externalIdsForLocalPlayers(ids: Array<string | null | undefined>) {
  const wanted = ids.filter((value): value is string => Boolean(value));
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.teamMember.findMany({
    where: { id: { in: wanted } },
    select: { id: true, externalPlayerId: true },
  });
  return new Map(rows.filter((row) => row.externalPlayerId).map((row) => [row.id, row.externalPlayerId as string]));
}

async function buildEventPayload(input: {
  kind: OfficialMutationKind;
  teamSide?: MatchSide;
  playerId?: string | null;
  assistPlayerId?: string | null;
  minute?: number;
  eventId?: string;
  match: { homeTeamId: string; awayTeamId: string };
}) {
  if (input.kind === "VOID_EVENT") {
    if (!input.eventId) throw new AppError("BAD_REQUEST", "Evento da annullare mancante.", 400);
    const event = await prisma.matchEvent.findFirst({
      where: { id: input.eventId },
      select: { externalEventId: true },
    });
    if (!event?.externalEventId) {
      throw new AppError("NOT_FOUND", "Evento LCS non trovato.", 404);
    }
    return { id: event.externalEventId };
  }

  const team = await prisma.team.findUnique({
    where: { id: input.teamSide === "AWAY" ? input.match.awayTeamId : input.match.homeTeamId },
    select: { externalTeamId: true },
  });
  const mapped = await externalIdsForLocalPlayers([input.playerId, input.assistPlayerId]);
  const payload: Record<string, unknown> = {
    minute: input.minute,
    teamId: team?.externalTeamId ?? null,
    playerId: input.playerId ? mapped.get(input.playerId) ?? null : null,
  };
  if (input.kind === "GOAL") {
    payload.type = "goal";
    payload.goalKind = "regular";
    payload.assistPlayerId = input.assistPlayerId ? mapped.get(input.assistPlayerId) ?? null : null;
  } else if (input.kind === "OWN_GOAL") {
    payload.type = "goal";
    payload.goalKind = "own_goal";
  } else if (input.kind === "YELLOW_CARD") {
    payload.type = "yellow_card";
  } else if (input.kind === "RED_CARD") {
    payload.type = "red_card";
  }
  return payload;
}

export async function applyLcsOfficialMutation(input: {
  matchId: string;
  externalMatchId: string;
  clientMutationId: string;
  expectedVersion: number;
  kind: OfficialMutationKind;
  teamSide?: MatchSide;
  playerId?: string | null;
  assistPlayerId?: string | null;
  minute?: number;
  eventId?: string;
  leonessaStaffId: string;
}): Promise<{ reload: boolean; reloadMessage?: string }> {
  if (!isLcsStaffLiveS2SEnabled() || !isLcsLiveCommandsEnabled()) {
    throw new AppError("SERVICE_UNAVAILABLE", LCS_LOCAL_WRITE_DISABLED, 503);
  }

  const auth = await lcsStaffAuthorize(input.externalMatchId, input.leonessaStaffId);
  if (!auth.authorized) {
    throw new AppError("FORBIDDEN", "Staff non autorizzato su LegaCalcioStudenti.", 403);
  }

  if (input.kind === "TAKEOVER") {
    await reReadLcsMatch(input.externalMatchId);
    return { reload: false };
  }

  const mappedKind = mapKind(input.kind);
  if (!mappedKind) {
    throw new AppError("BAD_REQUEST", "Azione non supportata per le partite LCS.", 400);
  }

  const match = await prisma.match.findUnique({
    where: { id: input.matchId },
    select: { homeTeamId: true, awayTeamId: true, lcsVersion: true },
  });
  if (!match) throw new AppError("NOT_FOUND", "Partita non trovata.", 404);

  const expectedVersion = Number.isInteger(input.expectedVersion)
    ? input.expectedVersion
    : match.lcsVersion;

  try {
    await lcsPostLiveCommand({
      clientMutationId: input.clientMutationId,
      matchId: input.externalMatchId,
      expectedVersion,
      kind: mappedKind,
      payload: await buildEventPayload({ ...input, match }),
      leonessaStaffId: input.leonessaStaffId,
    });
  } catch (error) {
    if (error instanceof LcsS2SError && error.code === "VERSION_CONFLICT") {
      await reReadLcsMatch(input.externalMatchId);
      return { reload: true, reloadMessage: "Versione LCS non allineata. Ricarica lo stato." };
    }
    if (error instanceof LcsS2SError && error.code === "MATCH_LOCKED") {
      throw new AppError("CONFLICT", "Giornata chiusa. I controlli sono bloccati.", 409);
    }
    if (error instanceof LcsS2SError && error.code === "IDEMPOTENCY_CONFLICT") {
      await reReadLcsMatch(input.externalMatchId);
      return {
        reload: true,
        reloadMessage: "Comando già registrato con un payload diverso. Ricarica lo stato.",
      };
    }
    if (error instanceof LcsS2SError && error.code === "FORBIDDEN") {
      throw new AppError("FORBIDDEN", "Comando rifiutato da LegaCalcioStudenti.", 403);
    }
    throw error;
  }

  await reReadLcsMatch(input.externalMatchId);
  return { reload: false };
}

export async function overlayStaffRoster(
  snapshot: OfficialMatchSnapshot,
  externalMatchId: string,
  leonessaStaffId: string,
): Promise<OfficialMatchSnapshot> {
  if (!isLcsStaffLiveS2SEnabled()) return snapshot;
  try {
    const roster = await lcsStaffRoster(externalMatchId, leonessaStaffId);
    const members = await prisma.teamMember.findMany({
      where: { externalPlayerId: { in: roster.players.map((row) => row.playerId) } },
      select: { id: true, externalPlayerId: true, teamId: true, jerseyNumber: true },
    });
    const byExternal = new Map(members.map((row) => [row.externalPlayerId as string, row]));
    const sides = overlayRosterSides({
      homeTeamId: snapshot.homeTeam.id,
      awayTeamId: snapshot.awayTeam.id,
      players: roster.players.flatMap((player) => {
        const local = byExternal.get(player.playerId);
        if (!local) return [];
        return [
          {
            localId: local.id,
            teamId: local.teamId,
            name: player.displayName,
            jerseyNumber: player.jerseyNumber ?? local.jerseyNumber,
          },
        ];
      }),
    });
    const version = await prisma.match.findUnique({
      where: { id: snapshot.id },
      select: { lcsVersion: true },
    });
    return {
      ...snapshot,
      version: version?.lcsVersion ?? snapshot.version,
      homeRoster: sides.home.length > 0 ? sides.home : snapshot.homeRoster,
      awayRoster: sides.away.length > 0 ? sides.away : snapshot.awayRoster,
    };
  } catch (error) {
    logger.warn({ err: error }, "LCS staff roster overlay failed");
    return snapshot;
  }
}
