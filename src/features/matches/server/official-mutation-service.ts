import "server-only";

import { Prisma, type MatchEventType, type MatchSide, type PrismaClient } from "@prisma/client";

import {
  isLcsLiveCommandsEnabled,
  isLcsStaffLiveS2SEnabled,
} from "@/features/lcs/lib/flags";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import {
  applyLcsOfficialMutation,
  isLcsManagedMatch,
  overlayStaffRoster,
} from "@/features/lcs/server/live-bridge";
import { coveringAssignmentAllowsScopedWrite } from "@/features/auth/lib/scoped-write";
import {
  assertAuditRateLimit,
  writeAuditLog,
} from "@/features/auth/server/audit-service";
import type { AuthorizationPrincipal } from "@/features/auth/server/principal-service";
import { LEONESSA_CUP_CANONICAL_SLUG } from "@/features/cup/lib/competition-identifiers";
import { GOAL_MINUTE_MAX, GOAL_MINUTE_MIN, isRequiredGoalMinute } from "@/features/matches/lib/goal-minute";
import { buildOfficialEventRows } from "@/features/matches/lib/official-event-rows";
import { officialMatchEventsWhere } from "@/features/matches/lib/official-events";
import {
  STATE_MUTATION_KINDS,
  type OfficialMutationKind,
} from "@/features/matches/lib/official-mutation-kinds";
import {
  SETTLEMENT_ALERT_KINDS,
  assertCardPlayerRules,
  assertGoalAssistRules,
  isAssistChildVoidForbidden,
  normalizedOptionalId,
} from "@/features/matches/lib/official-mutation-rules";
import type { OfficialEventRow, OfficialMatchSnapshot } from "@/features/matches/lib/official-types";
import { projectOfficialScore } from "@/features/matches/lib/score-projection";
import { STAFF_GRACE_MS, isStaffInsideGraceWindow } from "@/features/matches/lib/staff-grace";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

export const OFFICIAL_MUTATION_RATE_LIMIT = 60;
export const OFFICIAL_MUTATION_WINDOW_MS = 5 * 60 * 1000;

export type { OfficialMutationKind };

export type OfficialMutationInput = {
  principal: AuthorizationPrincipal;
  matchId: string;
  clientMutationId: string;
  expectedVersion: number;
  kind: OfficialMutationKind;
  teamSide?: MatchSide;
  playerId?: string | null;
  assistPlayerId?: string | null;
  minute?: number;
  eventId?: string;
  requestId?: string;
  now?: Date;
};

export type { OfficialEventRow, OfficialMatchSnapshot };

export class OfficialVersionConflictError extends AppError {
  constructor(
    message: string,
    public readonly snapshot: OfficialMatchSnapshot,
  ) {
    super("CONFLICT", message, 409);
  }
}

type Db = PrismaClient | Prisma.TransactionClient;

const matchSelect = {
  id: true,
  version: true,
  status: true,
  managedBy: true,
  homeScore: true,
  awayScore: true,
  homeTeamId: true,
  awayTeamId: true,
  competitionId: true,
  venue: true,
  startAt: true,
  finishedAt: true,
  rankingProcessed: true,
  rankingHeldAt: true,
  externalMatchId: true,
  lcsVersion: true,
  homeTeam: { select: { id: true, name: true } },
  awayTeam: { select: { id: true, name: true } },
} satisfies Prisma.MatchSelect;

type MatchRow = Prisma.MatchGetPayload<{ select: typeof matchSelect }>;

const memberNameSelect = {
  id: true,
  jerseyNumber: true,
  firstName: true,
  lastName: true,
  teamId: true,
  user: { select: { name: true, surname: true } },
  ...LCS_IDENTITY_SELECT,
} as const;

function permissionForKind(kind: OfficialMutationKind) {
  return STATE_MUTATION_KINDS.has(kind)
    ? ("match.official.update" as const)
    : ("match.event.manage" as const);
}

function assertMatchWrite(
  principal: AuthorizationPrincipal,
  permission: "match.official.update" | "match.event.manage",
  competitionId: string,
) {
  if (!coveringAssignmentAllowsScopedWrite(principal.assignments, permission, { competitionId })) {
    throw new AppError(
      "FORBIDDEN",
      "Serve uno scope di torneo: un'assegnazione globale non basta.",
      403,
    );
  }
}

function principalIsAdmin(principal: AuthorizationPrincipal) {
  return principal.assignments.some((assignment) => assignment.role === "ADMIN" && !assignment.revokedAt);
}

function auditActionForKind(kind: OfficialMutationKind): "CREATE" | "UPDATE" {
  if (kind === "VOID_EVENT" || kind === "TAKEOVER" || kind === "REOPEN") return "UPDATE";
  return "CREATE";
}

async function loadSnapshot(
  client: Db,
  matchId: string,
  now = new Date(),
  options?: { pendingStartAt?: Date },
): Promise<OfficialMatchSnapshot> {
  const matchHead = await client.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: { managedBy: true },
  });
  const match = await client.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: {
      ...matchSelect,
      events: {
        where: officialMatchEventsWhere(matchHead),
        select: {
          id: true,
          type: true,
          minute: true,
          teamSide: true,
          source: true,
          voidedAt: true,
          playerId: true,
          parentEventId: true,
          player: { select: memberNameSelect },
        },
        orderBy: [{ minute: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!match) {
    throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
  }
  const [eslEventCount, homeRoster, awayRoster, lastStart] = await Promise.all([
    client.matchEvent.count({ where: { matchId, source: "ESL" } }),
    client.teamMember.findMany({
      where: {
        teamId: match.homeTeamId,
        leftAt: null,
        role: "PLAYER",
      },
      select: memberNameSelect,
      orderBy: [{ jerseyNumber: "asc" }, { lastName: "asc" }],
    }),
    client.teamMember.findMany({
      where: {
        teamId: match.awayTeamId,
        leftAt: null,
        role: "PLAYER",
      },
      select: memberNameSelect,
      orderBy: [{ jerseyNumber: "asc" }, { lastName: "asc" }],
    }),
    client.officialMatchMutation.findFirst({
      where: { matchId, kind: "START" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  const canReopen = match.status === "FINISHED" && isStaffInsideGraceWindow(match, now);
  const reopenSecondsLeft = canReopen && match.finishedAt
    ? Math.max(0, Math.ceil((STAFF_GRACE_MS - (now.getTime() - match.finishedAt.getTime())) / 1000))
    : 0;
  return {
    id: match.id,
    version: match.managedBy === "LCS" ? match.lcsVersion : match.version,
    status: match.status,
    managedBy: match.managedBy,
    lcsLiveControlsEnabled:
      match.managedBy === "LCS" && isLcsStaffLiveS2SEnabled() && isLcsLiveCommandsEnabled(),
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    venue: match.venue,
    startAt: match.startAt.toISOString(),
    liveSince: (options?.pendingStartAt ?? lastStart?.createdAt ?? match.startAt).toISOString(),
    finishedAt: match.finishedAt?.toISOString() ?? null,
    canReopen,
    reopenSecondsLeft,
    eslEventCount,
    takeoverRequiresAdmin: eslEventCount > 0,
    events: buildOfficialEventRows(
      match.events.map((event) => ({
        id: event.id,
        type: event.type,
        minute: event.minute,
        teamSide: event.teamSide,
        source: event.source,
        voidedAt: event.voidedAt,
        playerId: event.playerId,
        parentEventId: event.parentEventId,
        playerName: event.player
          ? teamMemberDisplayName(event.player, match.managedBy === "LCS" ? "staff_live" : "authenticated")
          : null,
      })),
    ),
    homeRoster: homeRoster.map((row) => ({
      id: row.id,
      name: teamMemberDisplayName(row, match.managedBy === "LCS" ? "staff_live" : "authenticated"),
      jerseyNumber: row.jerseyNumber,
    })),
    awayRoster: awayRoster.map((row) => ({
      id: row.id,
      name: teamMemberDisplayName(row, match.managedBy === "LCS" ? "staff_live" : "authenticated"),
      jerseyNumber: row.jerseyNumber,
    })),
  };
}

export async function getOfficialMatchSnapshot(
  principal: AuthorizationPrincipal,
  matchId: string,
  now = new Date(),
) {
  const match = await prisma.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: { id: true, competitionId: true, externalMatchId: true, managedBy: true },
  });
  if (!match) {
    throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
  }
  assertMatchWrite(principal, "match.official.update", match.competitionId);
  const snapshot = await loadSnapshot(prisma, matchId, now);
  if (match.externalMatchId && isLcsManagedMatch(match)) {
    return overlayStaffRoster(snapshot, match.externalMatchId, principal.userId);
  }
  return snapshot;
}

async function alertAdminsOfRevision(
  client: Prisma.TransactionClient,
  input: { matchId: string; version: number; kind: string; actorId: string },
) {
  const admins = await client.user.findMany({
    where: {
      deletedAt: null,
      roles: { some: { role: "ADMIN", revokedAt: null } },
    },
    select: { id: true },
  });
  const dedupeKey = `official-revision:${input.matchId}:${input.version}`;
  for (const admin of admins) {
    await client.notification.create({
      data: {
        userId: admin.id,
        type: "COMPETITION",
        title: "Tabellino ufficiale corretto dopo la liquidazione",
        body: `La partita è stata corretta (${input.kind}) dopo ranking, pronostici o Fanta. Nessun replay automatico.`,
        linkUrl: `/staff/match/${input.matchId}`,
        sentAt: new Date(),
        dedupeKey: `${dedupeKey}:${admin.id}`,
      },
    });
  }
}

async function maybeAlertAfterSettlement(
  client: Prisma.TransactionClient,
  match: MatchRow,
  kind: OfficialMutationKind,
  actorId: string,
) {
  if (!SETTLEMENT_ALERT_KINDS.has(kind)) return;
  const [settledPrediction, fantasyClaim, mvpPoll] = await Promise.all([
    client.matchPrediction.findFirst({
      where: {
        matchId: match.id,
        status: { in: ["SETTLED_CORRECT", "SETTLED_WRONG", "VOID"] },
      },
      select: { id: true },
    }),
    client.fantasyProcessedMatch.findUnique({
      where: { matchId: match.id },
      select: { matchId: true },
    }),
    client.matchMvpPoll.findUnique({
      where: { matchId: match.id },
      select: { id: true },
    }),
  ]);
  const ranked = match.rankingProcessed && !match.rankingHeldAt;
  if (!ranked && !settledPrediction && !fantasyClaim && !mvpPoll) return;
  await alertAdminsOfRevision(client, {
    matchId: match.id,
    version: match.version + 1,
    kind,
    actorId,
  });
}

async function recalcScore(client: Prisma.TransactionClient, match: MatchRow) {
  const events = await client.matchEvent.findMany({
    where: { matchId: match.id, ...officialMatchEventsWhere(match) },
    select: { type: true, teamSide: true, source: true, voidedAt: true },
  });
  return projectOfficialScore(events, match.managedBy);
}

function assertMinute(minute: number | undefined) {
  if (!isRequiredGoalMinute(minute)) {
    throw new AppError(
      "BAD_REQUEST",
      `Il minuto è obbligatorio e deve essere tra ${GOAL_MINUTE_MIN} e ${GOAL_MINUTE_MAX}.`,
      400,
    );
  }
  return minute;
}

async function assertActiveSidePlayer(
  client: Prisma.TransactionClient,
  match: MatchRow,
  teamSide: MatchSide,
  playerId: string,
  message: string,
) {
  const teamId = teamSide === "HOME" ? match.homeTeamId : match.awayTeamId;
  const member = await client.teamMember.findFirst({
    where: { id: playerId, teamId, leftAt: null, role: "PLAYER" },
    select: { id: true },
  });
  if (!member) {
    throw new AppError("BAD_REQUEST", message, 400);
  }
}

async function assertScorer(
  client: Prisma.TransactionClient,
  match: MatchRow,
  teamSide: MatchSide,
  playerId: string | null | undefined,
) {
  if (!playerId) return;
  await assertActiveSidePlayer(
    client,
    match,
    teamSide,
    playerId,
    "Il marcatore non appartiene alla squadra di quel lato.",
  );
}

export async function applyOfficialMutation(input: OfficialMutationInput): Promise<OfficialMatchSnapshot> {
  const now = input.now ?? new Date();
  if (!input.clientMutationId.trim()) {
    throw new AppError("BAD_REQUEST", "clientMutationId obbligatorio.", 400);
  }
  if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 0) {
    throw new AppError("BAD_REQUEST", "expectedVersion non valida.", 400);
  }
  if (
    input.kind === "GOAL" ||
    input.kind === "OWN_GOAL" ||
    input.kind === "YELLOW_CARD" ||
    input.kind === "RED_CARD"
  ) {
    assertMinute(input.minute);
  }
  assertGoalAssistRules(input);
  assertCardPlayerRules(input);

  const existingMatch = await prisma.match.findFirst({
    where: { id: input.matchId, deletedAt: null },
    select: { id: true, competitionId: true, externalMatchId: true, managedBy: true },
  });
  if (!existingMatch) {
    throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
  }
  assertMatchWrite(input.principal, permissionForKind(input.kind), existingMatch.competitionId);

  if (isLcsManagedMatch(existingMatch)) {
    if (!existingMatch.externalMatchId) {
      throw new AppError("SERVICE_UNAVAILABLE", "Partita LCS senza identificativo esterno.", 503);
    }
    const forwarded = await applyLcsOfficialMutation({
      matchId: input.matchId,
      externalMatchId: existingMatch.externalMatchId,
      clientMutationId: input.clientMutationId,
      expectedVersion: input.expectedVersion,
      kind: input.kind,
      teamSide: input.teamSide,
      playerId: input.playerId,
      assistPlayerId: input.assistPlayerId,
      minute: input.minute,
      eventId: input.eventId,
      leonessaStaffId: input.principal.userId,
    });
    const snapshot = await overlayStaffRoster(
      await loadSnapshot(prisma, input.matchId, now),
      existingMatch.externalMatchId,
      input.principal.userId,
    );
    if (forwarded.reload) {
      throw new OfficialVersionConflictError(forwarded.reloadMessage ?? "Ricarica lo stato.", snapshot);
    }
    return snapshot;
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        await assertAuditRateLimit(tx, {
          actorId: input.principal.userId,
          actions: ["CREATE", "UPDATE"],
          entityTypes: ["Match", "MatchEvent"],
          windowMs: OFFICIAL_MUTATION_WINDOW_MS,
          limit: OFFICIAL_MUTATION_RATE_LIMIT,
          now,
        });

        const replay = await tx.officialMatchMutation.findUnique({
          where: {
            matchId_clientMutationId: {
              matchId: input.matchId,
              clientMutationId: input.clientMutationId,
            },
          },
          select: { payload: true },
        });
        if (replay) {
          const payload = replay.payload as { result?: OfficialMatchSnapshot };
          if (payload.result) return payload.result;
          return loadSnapshot(tx, input.matchId, now);
        }

        const match = await tx.match.findFirst({
          where: { id: input.matchId, deletedAt: null },
          select: matchSelect,
        });
        if (!match) {
          throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
        }

        if (match.version !== input.expectedVersion) {
          throw new OfficialVersionConflictError(
            "Un altro staff ha aggiornato la partita. Ricarica lo stato.",
            await loadSnapshot(tx, match.id, now),
          );
        }

        if (input.kind !== "TAKEOVER" && match.managedBy !== "STAFF") {
          throw new AppError("CONFLICT", "Prendi in carico la partita prima di segnare.", 409);
        }

        const claimed = await tx.match.updateMany({
          where: { id: match.id, version: input.expectedVersion },
          data: { version: { increment: 1 } },
        });
        if (claimed.count === 0) {
          throw new OfficialVersionConflictError(
            "Un altro staff ha aggiornato la partita. Ricarica lo stato.",
            await loadSnapshot(tx, match.id, now),
          );
        }

        let eventType: MatchEventType | null = null;
        if (input.kind === "TAKEOVER") {
          if (match.status !== "SCHEDULED" && match.status !== "LIVE") {
            throw new AppError("CONFLICT", "Si può prendere in carico solo una partita in programma o in corso.", 409);
          }
          const eslEvents = await tx.matchEvent.count({ where: { matchId: match.id, source: "ESL" } });
          if (eslEvents > 0 && !principalIsAdmin(input.principal)) {
            throw new AppError(
              "FORBIDDEN",
              "Questa partita ha già eventi ESL: solo un admin può prenderla in carico.",
              403,
            );
          }
          const staffed = await tx.match.updateMany({
            where: { id: match.id, managedBy: "ESL" },
            data: { managedBy: "STAFF" },
          });
          if (staffed.count === 0 && match.managedBy !== "STAFF") {
            throw new OfficialVersionConflictError(
              "La partita è cambiata durante la presa in carico.",
              await loadSnapshot(tx, match.id, now),
            );
          }
          const score = await recalcScore(tx, { ...match, managedBy: "STAFF" });
          await tx.match.update({
            where: { id: match.id },
            data: { homeScore: score.homeScore, awayScore: score.awayScore },
          });
        } else if (input.kind === "START") {
          if (match.status !== "SCHEDULED" && match.status !== "LIVE") {
            throw new AppError("CONFLICT", "La partita non può essere avviata.", 409);
          }
          if (match.status === "SCHEDULED") {
            await tx.match.update({ where: { id: match.id }, data: { status: "LIVE" } });
          }
        } else if (input.kind === "GOAL" || input.kind === "OWN_GOAL") {
          if (match.status !== "LIVE") {
            throw new AppError("CONFLICT", "Si può segnare solo a partita in corso.", 409);
          }
          if (input.teamSide !== "HOME" && input.teamSide !== "AWAY") {
            throw new AppError("BAD_REQUEST", "Il lato (casa/ospiti) è obbligatorio.", 400);
          }
          const minute = assertMinute(input.minute);
          const playerId = normalizedOptionalId(input.playerId);
          const assistPlayerId = normalizedOptionalId(input.assistPlayerId);
          await assertScorer(tx, match, input.teamSide, playerId);
          if (assistPlayerId) {
            await assertActiveSidePlayer(
              tx,
              match,
              input.teamSide,
              assistPlayerId,
              "L'assistente non appartiene alla squadra di quel lato.",
            );
          }
          eventType = input.kind === "OWN_GOAL" ? "OWN_GOAL" : "GOAL";
          const goal = await tx.matchEvent.create({
            data: {
              matchId: match.id,
              type: eventType,
              minute,
              teamSide: input.teamSide,
              playerId,
              source: "STAFF",
              createdById: input.principal.userId,
            },
            select: { id: true },
          });
          if (assistPlayerId) {
            await tx.matchEvent.create({
              data: {
                matchId: match.id,
                type: "ASSIST",
                minute,
                teamSide: input.teamSide,
                playerId: assistPlayerId,
                relatedPlayerId: playerId,
                parentEventId: goal.id,
                source: "STAFF",
                createdById: input.principal.userId,
              },
            });
          }
          const score = await recalcScore(tx, { ...match, managedBy: "STAFF" });
          await tx.match.update({
            where: { id: match.id },
            data: { homeScore: score.homeScore, awayScore: score.awayScore },
          });
          await maybeAlertAfterSettlement(tx, match, input.kind, input.principal.userId);
        } else if (input.kind === "YELLOW_CARD" || input.kind === "RED_CARD") {
          if (match.status !== "LIVE") {
            throw new AppError("CONFLICT", "Si può ammonire o espellere solo a partita in corso.", 409);
          }
          if (input.teamSide !== "HOME" && input.teamSide !== "AWAY") {
            throw new AppError("BAD_REQUEST", "Il lato (casa/ospiti) è obbligatorio.", 400);
          }
          const minute = assertMinute(input.minute);
          const playerId = normalizedOptionalId(input.playerId);
          if (!playerId) {
            throw new AppError("BAD_REQUEST", "Il giocatore è obbligatorio per un cartellino.", 400);
          }
          await assertActiveSidePlayer(
            tx,
            match,
            input.teamSide,
            playerId,
            "Il giocatore non appartiene alla squadra di quel lato.",
          );
          eventType = input.kind === "YELLOW_CARD" ? "YELLOW_CARD" : "RED_CARD";
          await tx.matchEvent.create({
            data: {
              matchId: match.id,
              type: eventType,
              minute,
              teamSide: input.teamSide,
              playerId,
              source: "STAFF",
              createdById: input.principal.userId,
            },
          });
          await maybeAlertAfterSettlement(tx, match, input.kind, input.principal.userId);
        } else if (input.kind === "VOID_EVENT") {
          if (!input.eventId) {
            throw new AppError("BAD_REQUEST", "Evento da annullare mancante.", 400);
          }
          const event = await tx.matchEvent.findFirst({
            where: { id: input.eventId, matchId: match.id, source: "STAFF", voidedAt: null },
            select: { id: true, type: true, parentEventId: true },
          });
          if (!event) {
            throw new AppError("NOT_FOUND", "Evento non trovato o già annullato.", 404);
          }
          if (isAssistChildVoidForbidden(event)) {
            throw new AppError(
              "CONFLICT",
              "Non si può annullare un assist separatamente: annulla il gol.",
              409,
            );
          }
          await tx.matchEvent.update({
            where: { id: event.id },
            data: { voidedAt: now },
          });
          if (event.type === "GOAL") {
            await tx.matchEvent.updateMany({
              where: { parentEventId: event.id, voidedAt: null },
              data: { voidedAt: now },
            });
          }
          const score = await recalcScore(tx, { ...match, managedBy: "STAFF" });
          await tx.match.update({
            where: { id: match.id },
            data: { homeScore: score.homeScore, awayScore: score.awayScore },
          });
          await maybeAlertAfterSettlement(tx, match, input.kind, input.principal.userId);
        } else if (input.kind === "FINISH") {
          if (match.status !== "LIVE") {
            throw new AppError("CONFLICT", "Si può chiudere solo una partita in corso.", 409);
          }
          const score = await recalcScore(tx, { ...match, managedBy: "STAFF" });
          await tx.match.update({
            where: { id: match.id },
            data: {
              status: "FINISHED",
              finishedAt: now,
              homeScore: score.homeScore,
              awayScore: score.awayScore,
            },
          });
        } else if (input.kind === "REOPEN") {
          if (match.status !== "FINISHED") {
            throw new AppError("CONFLICT", "Si può riaprire solo una partita finita.", 409);
          }
          if (!isStaffInsideGraceWindow(match, now)) {
            throw new AppError(
              "CONFLICT",
              "La finestra di 5 minuti per riaprire è scaduta.",
              409,
            );
          }
          await tx.match.update({
            where: { id: match.id },
            data: { status: "LIVE", finishedAt: null },
          });
          await tx.matchMvpPoll.updateMany({
            where: { matchId: match.id, status: { in: ["OPEN", "AWAITING_ADMIN"] } },
            data: { status: "SKIPPED", closedAt: now },
          });
        } else {
          throw new AppError("BAD_REQUEST", "Mutazione non supportata.", 400);
        }

        const snapshot = await loadSnapshot(
          tx,
          match.id,
          now,
          input.kind === "START" ? { pendingStartAt: now } : undefined,
        );
        const requestPayload = {
          kind: input.kind,
          teamSide: input.teamSide ?? null,
          playerId: input.playerId ?? null,
          assistPlayerId: input.assistPlayerId ?? null,
          minute: input.minute ?? null,
          eventId: input.eventId ?? null,
          expectedVersion: input.expectedVersion,
        };
        await tx.officialMatchMutation.create({
          data: {
            matchId: match.id,
            actorId: input.principal.userId,
            clientMutationId: input.clientMutationId,
            kind: input.kind,
            payload: { request: requestPayload, result: snapshot } as Prisma.InputJsonValue,
            resultVersion: snapshot.version,
          },
        });
        await writeAuditLog(
          {
            actorId: input.principal.userId,
            action: auditActionForKind(input.kind),
            entityType: eventType ? "MatchEvent" : "Match",
            entityId: match.id,
            metadata: {
              requestId: input.requestId ?? null,
              kind: input.kind,
              matchId: match.id,
              version: snapshot.version,
              clientMutationId: input.clientMutationId,
            },
          },
          tx,
        );
        return snapshot;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (error instanceof OfficialVersionConflictError || error instanceof AppError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const replay = await prisma.officialMatchMutation.findUnique({
        where: {
          matchId_clientMutationId: {
            matchId: input.matchId,
            clientMutationId: input.clientMutationId,
          },
        },
        select: { payload: true },
      });
      const payload = replay?.payload as { result?: OfficialMatchSnapshot } | undefined;
      if (payload?.result) return payload.result;
      return loadSnapshot(prisma, input.matchId, now);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt === 0) {
      lastError = error;
      continue;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new OfficialVersionConflictError(
        "Un altro staff ha aggiornato la partita. Ricarica lo stato.",
        await loadSnapshot(prisma, input.matchId, now),
      );
    }
    throw error;
  }
  }
  throw lastError;
}

export async function listStaffMatches(principal: AuthorizationPrincipal, now = new Date()) {
  const competition = await prisma.competition.findFirst({
    where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
    select: { id: true },
  });
  if (!competition) {
    throw new AppError("NOT_FOUND", "Torneo non trovato.", 404);
  }
  assertMatchWrite(principal, "match.official.update", competition.id);
  const slug = LEONESSA_CUP_CANONICAL_SLUG;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 2);

  const matches = await prisma.match.findMany({
    where: {
      deletedAt: null,
      competition: { slug, deletedAt: null },
      OR: [
        { status: "LIVE" },
        { status: "FINISHED", finishedAt: { gte: new Date(now.getTime() - STAFF_GRACE_MS) } },
        { status: "SCHEDULED", startAt: { gte: start, lt: end } },
      ],
    },
    select: {
      id: true,
      status: true,
      managedBy: true,
      version: true,
      startAt: true,
      finishedAt: true,
      homeScore: true,
      awayScore: true,
      venue: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
    },
    orderBy: [{ status: "asc" }, { startAt: "asc" }],
    take: 40,
  });
  return matches.map((match) => ({
    ...match,
    startAt: match.startAt.toISOString(),
    finishedAt: match.finishedAt?.toISOString() ?? null,
    canTakeOver: match.managedBy === "ESL" && (match.status === "SCHEDULED" || match.status === "LIVE"),
    canReopen: match.status === "FINISHED" && isStaffInsideGraceWindow(match, now),
  }));
}
