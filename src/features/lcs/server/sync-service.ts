import "server-only";

import type { MatchEventType, MatchStatus, Prisma } from "@prisma/client";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import {
  liveSnapshotToInboundEvents,
  mapLcsEventsToLocal,
  reservedFantasyRound,
  unknownExternalPlayerIds,
  type LcsInboundEvent,
} from "@/features/lcs/lib/event-mapping";
import { normalizeLcsPositionToFantasyRole } from "@/features/lcs/lib/fantasy-role";
import {
  isLcsFantasyS2SEnabled,
  isLcsMatchdayGroupingEnabled,
  isLcsRosterS2SEnabled,
  isLcsSportsSyncEnabled,
} from "@/features/lcs/lib/flags";
import { lcsRosterPersonalFields } from "@/features/lcs/lib/identity";
import type {
  LcsLiveSnapshot,
  LcsMatch,
  LcsMatchday,
  LcsRosterPlayer,
  LcsTeamRef,
} from "@/features/lcs/lib/types";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

import {
  lcsGetMatchLive,
  lcsGetPlayer,
  lcsListAllRoster,
  lcsListFantasyEvents,
  lcsListMatchdays,
  lcsListMatches,
} from "./s2s-client";
import { isLcsNotFoundError } from "./s2s-errors";

type Db = Prisma.TransactionClient | typeof prisma;

async function settleAfterFinishedLcsMatches() {
  const [{ settleDuePredictions }, { processRuntimeCupRankingAfterStaffGrace }] = await Promise.all([
    import("@/features/predictions/server"),
    import("@/features/matches/server/ranking-after-grace"),
  ]);
  await settleDuePredictions();
  return processRuntimeCupRankingAfterStaffGrace();
}

const RUNTIME_SLUG = slugForLeonessaCupEdition("runtime");

function mapLcsMatchStatus(status: string): MatchStatus {
  const normalized = status.trim().toLowerCase();
  if (normalized === "live") return "LIVE";
  if (normalized === "finished") return "FINISHED";
  return "SCHEDULED";
}

function windowBounds(day: LcsMatchday): { startsAt: Date | null; endsAt: Date | null } {
  const timestamps: number[] = [];
  for (const window of day.windows ?? []) {
    for (const value of [window.gateOpensAt, window.date, window.gateClosesAt]) {
      if (!value) continue;
      const time = Date.parse(value);
      if (!Number.isNaN(time)) timestamps.push(time);
    }
  }
  if (timestamps.length === 0) return { startsAt: null, endsAt: null };
  return {
    startsAt: new Date(Math.min(...timestamps)),
    endsAt: new Date(Math.max(...timestamps)),
  };
}

export async function listMappedLcsCompetitions(client: Db = prisma) {
  return client.competition.findMany({
    where: { deletedAt: null, externalCompetitionId: { not: null } },
    select: {
      id: true,
      slug: true,
      name: true,
      externalCompetitionId: true,
      externalEditionId: true,
    },
  });
}

async function resolveSchoolId(schoolName: string | null | undefined, client: Db) {
  const name = schoolName?.trim();
  if (!name) return null;
  const school = await client.school.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { name: { equals: name, mode: "insensitive" } },
        { shortName: { equals: name, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });
  return school?.id ?? null;
}

async function resolveLocalTeam(
  competitionId: string,
  ref: LcsTeamRef | null,
  client: Db,
): Promise<string | null> {
  if (!ref) return null;
  const mapped = await client.team.findFirst({
    where: { externalTeamId: ref.teamId, deletedAt: null },
    select: { id: true },
  });
  if (mapped) return mapped.id;

  const schoolId = await resolveSchoolId(ref.schoolName, client);
  if (!schoolId) {
    logger.warn({ competitionId }, "LCS team skipped: no local school");
    return null;
  }

  const existing = await client.team.findFirst({
    where: { competitionId, schoolId, deletedAt: null },
    select: { id: true },
  });
  if (existing) {
    await client.team.update({
      where: { id: existing.id },
      data: { externalTeamId: ref.teamId, name: ref.name },
    });
    return existing.id;
  }

  const created = await client.team.create({
    data: {
      competitionId,
      schoolId,
      name: ref.name,
      externalTeamId: ref.teamId,
    },
    select: { id: true },
  });
  return created.id;
}

async function upsertExternalMatchday(competitionId: string, day: LcsMatchday, client: Db) {
  const bounds = windowBounds(day);
  return client.externalMatchday.upsert({
    where: { externalMatchdayId: day.matchdayId },
    create: {
      competitionId,
      externalMatchdayId: day.matchdayId,
      phaseId: day.phaseId,
      phaseKind: day.phaseKind,
      number: day.number,
      label: day.label,
      status: day.status,
      accessPolicy: day.accessPolicy,
      startsAt: bounds.startsAt,
      endsAt: bounds.endsAt,
      sourceVersion: day.sourceVersion ?? 0,
    },
    update: {
      phaseId: day.phaseId,
      phaseKind: day.phaseKind,
      number: day.number,
      label: day.label,
      status: day.status,
      accessPolicy: day.accessPolicy,
      startsAt: bounds.startsAt,
      endsAt: bounds.endsAt,
      sourceVersion: day.sourceVersion ?? 0,
    },
  });
}

async function ensureFantasyMatchdayForExternal(external: { id: string; externalMatchdayId: string; startsAt: Date | null; number: number }) {
  const existing = await prisma.fantasyMatchday.findUnique({
    where: { externalMatchdayId: external.id },
    select: { id: true, round: true },
  });
  if (existing) return existing;

  let round = reservedFantasyRound(external.externalMatchdayId);
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const taken = await prisma.fantasyMatchday.findUnique({
      where: { round },
      select: { id: true, externalMatchdayId: true },
    });
    if (!taken) {
      return prisma.fantasyMatchday.create({
        data: {
          round,
          externalMatchdayId: external.id,
          startedAt: external.startsAt,
        },
      });
    }
    if (taken.externalMatchdayId === external.id) return taken;
    round += 1;
  }
  throw new Error("LCS fantasy round allocation failed");
}

async function loadEventsForMatch(matchId: string): Promise<LcsInboundEvent[]> {
  if (isLcsFantasyS2SEnabled()) {
    const payload = await lcsListFantasyEvents(matchId);
    return payload.events ?? [];
  }
  const live = await lcsGetMatchLive(matchId);
  return (live.events ?? []).map((event) => ({
    eventId: event.eventId,
    type: event.type,
    minute: event.minute,
    teamId: event.teamId,
    playerId: null,
    assistPlayerId: null,
    playerOutId: event.playerOutId ?? null,
    goalKind: event.goalKind,
    shootout: event.shootout,
    deleted: event.deleted,
  }));
}

async function projectMatchEvents(
  localMatchId: string,
  externalMatchId: string,
  inboundEvents?: LcsInboundEvent[],
  options?: { localCompetitionId?: string; rosterRetried?: boolean },
) {
  const inbound = inboundEvents ?? (await loadEventsForMatch(externalMatchId));
  const { active, voidedExternalIds } = mapLcsEventsToLocal(inbound);
  const members = await prisma.teamMember.findMany({
    where: { externalPlayerId: { not: null } },
    select: { id: true, externalPlayerId: true },
  });
  const memberByExternal = new Map(
    members
      .filter((row) => row.externalPlayerId)
      .map((row) => [row.externalPlayerId as string, row.id]),
  );

  const unknown = unknownExternalPlayerIds(active, memberByExternal);
  if (
    unknown.length > 0 &&
    !options?.rosterRetried &&
    options?.localCompetitionId &&
    isLcsRosterS2SEnabled()
  ) {
    const competition = await prisma.competition.findUnique({
      where: { id: options.localCompetitionId },
      select: { externalCompetitionId: true },
    });
    if (competition?.externalCompetitionId) {
      await syncMappedCompetitionRoster(options.localCompetitionId, competition.externalCompetitionId);
      return projectMatchEvents(localMatchId, externalMatchId, inbound, {
        localCompetitionId: options.localCompetitionId,
        rosterRetried: true,
      });
    }
  }

  const createdIds = new Map<string, string>();
  for (const event of active) {
    const playerId = event.externalPlayerId ? memberByExternal.get(event.externalPlayerId) ?? null : null;
    const relatedPlayerId = event.relatedExternalPlayerId
      ? memberByExternal.get(event.relatedExternalPlayerId) ?? null
      : null;
    const parentEventId = event.parentExternalEventId
      ? createdIds.get(event.parentExternalEventId) ??
        (
          await prisma.matchEvent.findUnique({
            where: { externalEventId: event.parentExternalEventId },
            select: { id: true },
          })
        )?.id ??
        null
      : null;

    const row = await prisma.matchEvent.upsert({
      where: { externalEventId: event.externalEventId },
      create: {
        matchId: localMatchId,
        externalEventId: event.externalEventId,
        type: event.type as MatchEventType,
        minute: event.minute,
        playerId,
        relatedPlayerId,
        parentEventId,
        source: "LCS",
        voidedAt: null,
      },
      update: {
        type: event.type as MatchEventType,
        minute: event.minute,
        playerId,
        relatedPlayerId,
        parentEventId,
        source: "LCS",
        voidedAt: null,
      },
    });
    createdIds.set(event.externalEventId, row.id);
  }

  if (voidedExternalIds.length > 0) {
    await prisma.matchEvent.updateMany({
      where: { matchId: localMatchId, source: "LCS", externalEventId: { in: voidedExternalIds } },
      data: { voidedAt: new Date() },
    });
  }
}

export async function projectLcsMatch(
  localCompetitionId: string,
  match: LcsMatch,
  extras?: {
    live?: { homePenaltyScore?: number | null; awayPenaltyScore?: number | null; version?: number };
    inboundEvents?: LcsInboundEvent[];
    skipEvents?: boolean;
  },
) {
  const homeTeamId = await resolveLocalTeam(localCompetitionId, match.homeTeam, prisma);
  const awayTeamId = await resolveLocalTeam(localCompetitionId, match.awayTeam, prisma);
  if (!homeTeamId || !awayTeamId || !match.kickoffAt) {
    logger.warn({ competitionId: localCompetitionId }, "LCS match skipped: unmapped team or kickoff");
    return null;
  }

  const startAt = new Date(match.kickoffAt);
  if (Number.isNaN(startAt.getTime())) {
    logger.warn({ competitionId: localCompetitionId }, "LCS match skipped: invalid kickoff");
    return null;
  }

  const status = mapLcsMatchStatus(match.status);
  const finishedAt = status === "FINISHED" ? new Date(match.updatedAt) : null;
  const lcsVersion = extras?.live?.version ?? match.version ?? 0;

  const existingByExternal = await prisma.match.findUnique({
    where: { externalMatchId: match.matchId },
    select: { id: true, managedBy: true, status: true },
  });

  const reuse =
    existingByExternal ??
    (await prisma.match.findFirst({
      where: {
        competitionId: localCompetitionId,
        homeTeamId,
        awayTeamId,
        startAt,
        deletedAt: null,
        managedBy: { not: "STAFF" },
      },
      select: { id: true, managedBy: true, status: true },
    }));

  if (reuse?.managedBy === "STAFF") {
    return { ...reuse, externalMatchId: match.matchId };
  }

  const data = {
    competitionId: localCompetitionId,
    homeTeamId,
    awayTeamId,
    venue: match.venueName,
    startAt,
    status,
    homeScore: match.homeScore ?? 0,
    awayScore: match.awayScore ?? 0,
    homePenaltyScore: extras?.live?.homePenaltyScore ?? null,
    awayPenaltyScore: extras?.live?.awayPenaltyScore ?? null,
    externalMatchId: match.matchId,
    externalMatchdayId: match.matchdayId,
    lcsVersion,
    managedBy: "LCS" as const,
    deletedAt: null,
    finishedAt: status === "FINISHED" ? finishedAt : null,
  };

  const saved = reuse
    ? await prisma.match.update({
        where: { id: reuse.id },
        data: {
          ...data,
          finishedAt: status === "FINISHED" ? (reuse.status === "FINISHED" ? undefined : finishedAt) : null,
        },
        select: { id: true, managedBy: true, status: true },
      })
    : await prisma.match.create({
        data,
        select: { id: true, managedBy: true, status: true },
      });

  if (!extras?.skipEvents) {
    await projectMatchEvents(saved.id, match.matchId, extras?.inboundEvents, {
      localCompetitionId,
    });
  }
  return { ...saved, externalMatchId: match.matchId };
}

export async function syncMappedCompetitionSports(
  localCompetitionId: string,
  externalCompetitionId: string,
  options?: { importRoster?: boolean },
) {
  const matchdays = await lcsListMatchdays(externalCompetitionId);
  const linkFantasy = isLcsMatchdayGroupingEnabled();
  for (const day of matchdays) {
    const saved = await upsertExternalMatchday(localCompetitionId, day, prisma);
    if (linkFantasy) {
      await ensureFantasyMatchdayForExternal(saved);
    }
  }
  const importRoster = Boolean(options?.importRoster);
  const matches = await lcsListMatches(externalCompetitionId);
  let imported = 0;
  let finished = 0;
  const savedMatches: Array<{ id: string; externalMatchId: string }> = [];
  for (const match of matches) {
    const saved = await projectLcsMatch(localCompetitionId, match, { skipEvents: importRoster });
    if (!saved) continue;
    imported += 1;
    if (saved.status === "FINISHED") finished += 1;
    if (saved.managedBy !== "STAFF") {
      savedMatches.push({ id: saved.id, externalMatchId: match.matchId });
    }
  }
  await prisma.lcsSyncCursor.upsert({
    where: { competitionId: localCompetitionId },
    create: { competitionId: localCompetitionId, lastMatchdaysAt: new Date(), lastMatchesAt: new Date() },
    update: { lastMatchdaysAt: new Date(), lastMatchesAt: new Date() },
  });
  if (importRoster) {
    await syncMappedCompetitionRoster(localCompetitionId, externalCompetitionId);
    for (const row of savedMatches) {
      await projectMatchEvents(row.id, row.externalMatchId, undefined, {
        localCompetitionId,
      });
    }
  }
  return { matchdays: matchdays.length, matches: imported, finished };
}

async function assignJerseyNumber(
  teamId: string,
  desired: number | null,
  keepMemberId: string | undefined,
  client: typeof prisma,
) {
  if (desired == null) return null;
  const occupant = await client.teamMember.findFirst({
    where: { teamId, jerseyNumber: desired, ...(keepMemberId ? { id: { not: keepMemberId } } : {}) },
    select: { id: true, externalPlayerId: true },
  });
  if (!occupant) return desired;
  if (!occupant.externalPlayerId) {
    await client.teamMember.update({
      where: { id: occupant.id },
      data: { jerseyNumber: null },
    });
    return desired;
  }
  logger.warn({ teamId }, "LCS jersey collision: imported without number");
  return null;
}

function personalFieldsFromRoster(player: LcsRosterPlayer, now: Date) {
  return lcsRosterPersonalFields(player, now);
}

export async function upsertLcsRosterPlayer(localCompetitionId: string, player: LcsRosterPlayer, now = new Date()) {
  const team = await prisma.team.findFirst({
    where: { competitionId: localCompetitionId, externalTeamId: player.teamId, deletedAt: null },
    select: { id: true },
  });
  if (!team) {
    logger.warn({ competitionId: localCompetitionId }, "LCS roster player skipped: unmapped team");
    return null;
  }

  const existing = await prisma.teamMember.findUnique({
    where: { externalPlayerId: player.playerId },
    select: {
      id: true,
      teamId: true,
      jerseyNumber: true,
      fantasyRole: true,
      fantasyRoleOverride: true,
      lcsVisibilityVersion: true,
    },
  });
  if (existing?.lcsVisibilityVersion != null && player.version < existing.lcsVisibilityVersion) {
    return existing;
  }

  const jerseyNumber = await assignJerseyNumber(team.id, player.jerseyNumber, existing?.id, prisma);
  const role = existing?.fantasyRoleOverride
    ? existing.fantasyRole
    : normalizeLcsPositionToFantasyRole(player.position);
  const personal = personalFieldsFromRoster(player, now);

  if (existing) {
    return prisma.teamMember.update({
      where: { id: existing.id },
      data: {
        teamId: team.id,
        jerseyNumber,
        fantasyRole: role,
        ...personal,
        leftAt: null,
        role: "PLAYER",
      },
      select: { id: true },
    });
  }

  return prisma.teamMember.create({
    data: {
      teamId: team.id,
      userId: null,
      jerseyNumber,
      fantasyRole: role,
      externalPlayerId: player.playerId,
      role: "PLAYER",
      isVerifiedPlayer: false,
      ...personal,
    },
    select: { id: true },
  });
}

export async function applyReducedLcsVisibility(memberId: string) {
  await prisma.teamMember.update({
    where: { id: memberId },
    data: {
      profileAllowed: false,
      statsAllowed: false,
      photoAllowed: false,
      fullSurnameAllowed: false,
      lcsVisibilityConfirmedAt: null,
      lcsFullName: null,
      firstName: null,
      lastName: null,
      avatarUrl: null,
    },
  });
}

/** Webhook `player.visibility_updated`: no S2S if the row was never imported. */
export async function applyVisibilityWebhook(playerId: string, version?: number) {
  const existing = await prisma.teamMember.findUnique({
    where: { externalPlayerId: playerId },
    select: { id: true },
  });
  if (!existing) {
    return { ok: true as const, ignored: true as const };
  }
  if (!isLcsRosterS2SEnabled()) {
    await applyReducedLcsVisibility(existing.id);
    return { ok: true as const, reduced: true as const };
  }
  await refreshLcsPlayer(playerId, version);
  return { ok: true as const, ignored: false as const };
}

export async function eraseLcsPlayer(playerId: string, version?: number) {
  const existing = await prisma.teamMember.findUnique({
    where: { externalPlayerId: playerId },
    select: { id: true, lcsVisibilityVersion: true },
  });
  if (!existing) return { ok: true as const, missing: true };
  if (version != null && existing.lcsVisibilityVersion != null && version < existing.lcsVisibilityVersion) {
    return { ok: true as const, missing: false };
  }
  await prisma.teamMember.update({
    where: { id: existing.id },
    data: {
      firstName: null,
      lastName: null,
      avatarUrl: null,
      lcsDisplayLabel: null,
      lcsFullName: null,
      lcsInitials: null,
      profileAllowed: false,
      statsAllowed: false,
      photoAllowed: false,
      fullSurnameAllowed: false,
      erasedAt: new Date(),
      lcsVisibilityVersion: version ?? existing.lcsVisibilityVersion,
      lcsVisibilityConfirmedAt: new Date(),
    },
  });
  return { ok: true as const, missing: false };
}

export async function syncMappedCompetitionRoster(localCompetitionId: string, externalCompetitionId: string) {
  if (!isLcsRosterS2SEnabled()) return { players: 0 };
  const players = await lcsListAllRoster(externalCompetitionId);
  const seen = new Set<string>();
  for (const player of players) {
    seen.add(player.playerId);
    await upsertLcsRosterPlayer(localCompetitionId, player);
  }
  const stale = await prisma.teamMember.findMany({
    where: {
      team: { competitionId: localCompetitionId },
      externalPlayerId: { not: null },
      erasedAt: null,
    },
    select: { externalPlayerId: true },
  });
  for (const row of stale) {
    if (row.externalPlayerId && !seen.has(row.externalPlayerId)) {
      await eraseLcsPlayer(row.externalPlayerId);
    }
  }
  await prisma.lcsSyncCursor.upsert({
    where: { competitionId: localCompetitionId },
    create: { competitionId: localCompetitionId, lastRosterAt: new Date() },
    update: { lastRosterAt: new Date() },
  });
  return { players: players.length };
}

export async function refreshLcsPlayer(playerId: string, version?: number) {
  let player: LcsRosterPlayer;
  try {
    player = await lcsGetPlayer(playerId);
  } catch (error) {
    if (isLcsNotFoundError(error)) {
      // GET /players/:id → 404 quando il giocatore non è più visibile in rosa.
      // Non è un errore transitorio: pulizia come erased e webhook elaborato.
      logger.warn("LCS player refresh 404: treating as roster removal");
      return eraseLcsPlayer(playerId, version);
    }
    throw error;
  }
  const team = await prisma.team.findFirst({
    where: { externalTeamId: player.teamId, deletedAt: null },
    select: { competitionId: true },
  });
  if (!team) {
    logger.warn("LCS player refresh skipped: unmapped team");
    return null;
  }
  // Revoca profilo ≠ cancellazione: restano in rosa con iniziali+numero, niente erasedAt.
  return upsertLcsRosterPlayer(team.competitionId, player);
}

export async function syncLcsSports(options?: { includeRoster?: boolean }) {
  if (!isLcsSportsSyncEnabled()) {
    return { competitions: 0, matches: 0, skipped: true as const };
  }
  const mapped = await listMappedLcsCompetitions();
  if (mapped.length === 0) {
    logger.warn("LCS sports sync: no mapped competitions, nothing written");
    return { competitions: 0, matches: 0, skipped: true as const };
  }
  let matches = 0;
  let finished = 0;
  for (const competition of mapped) {
    if (!competition.externalCompetitionId) continue;
    const result = await syncMappedCompetitionSports(competition.id, competition.externalCompetitionId, {
      importRoster: Boolean(options?.includeRoster && isLcsRosterS2SEnabled()),
    });
    matches += result.matches;
    finished += result.finished;
  }
  if (finished > 0) {
    await settleAfterFinishedLcsMatches();
  }
  return { competitions: mapped.length, matches, skipped: false as const };
}

async function inboundEventsForLive(externalMatchId: string, live: LcsLiveSnapshot): Promise<LcsInboundEvent[]> {
  if (!isLcsFantasyS2SEnabled()) {
    return liveSnapshotToInboundEvents(live.events);
  }
  try {
    const payload = await lcsListFantasyEvents(externalMatchId);
    return payload.events ?? [];
  } catch (error) {
    if (isLcsNotFoundError(error)) {
      logger.warn("LCS fantasy events 404 after live snapshot; using public live events");
      return liveSnapshotToInboundEvents(live.events);
    }
    throw error;
  }
}

/**
 * GET match/live 404: la partita non esiste più oppure la competizione non è published.
 * Non è un errore transitorio (Lega ritenterebbe 5xx all'infinito). Soft-delete locale
 * se la riga esiste; altrimenti ignora esplicitamente e considera l'evento elaborato.
 */
export async function handleGoneLcsMatch(externalMatchId: string) {
  const existing = await prisma.match.findUnique({
    where: { externalMatchId },
    select: { id: true, deletedAt: true },
  });
  if (!existing) {
    logger.warn("LCS match re-read 404: no local match, ignoring");
    return { ok: true as const, ignored: true as const };
  }
  if (!existing.deletedAt) {
    await prisma.match.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
  }
  logger.warn("LCS match re-read 404: local match soft-deleted (gone or unpublished competition)");
  return { ok: true as const, softDeleted: true as const };
}

export async function reReadLcsMatch(externalMatchId: string) {
  let live: LcsLiveSnapshot;
  try {
    // Snapshot live include calendar, punteggi e eventi: una sola GET evita il timeout webhook 4s.
    live = await lcsGetMatchLive(externalMatchId);
  } catch (error) {
    if (isLcsNotFoundError(error)) {
      return handleGoneLcsMatch(externalMatchId);
    }
    throw error;
  }

  const calendar = live.calendar;
  if (!calendar?.competitionId) {
    const existing = await prisma.match.findUnique({
      where: { externalMatchId },
      select: { id: true, status: true },
    });
    if (!existing) {
      logger.warn("LCS match re-read: live without calendar and no local match, ignoring");
      return { ok: true as const, ignored: true as const };
    }
    const status = mapLcsMatchStatus(live.status);
    const inboundEvents = await inboundEventsForLive(externalMatchId, live);
    const saved = await prisma.match.update({
      where: { id: existing.id },
      data: {
        status,
        homeScore: live.homeScore,
        awayScore: live.awayScore,
        homePenaltyScore: live.homePenaltyScore ?? null,
        awayPenaltyScore: live.awayPenaltyScore ?? null,
        lcsVersion: live.version ?? 0,
        finishedAt: status === "FINISHED" ? new Date(live.updatedAt) : null,
      },
      select: { id: true, managedBy: true, status: true, competitionId: true },
    });
    await projectMatchEvents(saved.id, externalMatchId, inboundEvents, {
      localCompetitionId: saved.competitionId,
    });
    if (saved.status === "FINISHED") {
      await settleAfterFinishedLcsMatches();
    }
    return saved;
  }

  const local = await prisma.competition.findFirst({
    where: { externalCompetitionId: calendar.competitionId, deletedAt: null },
    select: { id: true },
  });
  if (!local) {
    logger.warn("LCS match re-read skipped: competition not mapped");
    return null;
  }

  const inboundEvents = await inboundEventsForLive(externalMatchId, live);
  const saved = await projectLcsMatch(
    local.id,
    {
      ...calendar,
      matchId: externalMatchId,
      status: live.status || calendar.status,
      homeScore: live.homeScore,
      awayScore: live.awayScore,
      version: live.version ?? calendar.version,
      updatedAt: live.updatedAt || calendar.updatedAt,
    },
    { live, inboundEvents },
  );
  if (saved?.status === "FINISHED") {
    await settleAfterFinishedLcsMatches();
  }
  return saved;
}

export async function reReadCompetitionSchedule(externalCompetitionId: string) {
  const local = await prisma.competition.findFirst({
    where: { externalCompetitionId, deletedAt: null },
    select: { id: true },
  });
  if (!local) {
    logger.warn("LCS schedule re-read skipped: competition not mapped");
    return null;
  }
  return syncMappedCompetitionSports(local.id, externalCompetitionId);
}

export async function reReadCompetitionRoster(externalCompetitionId: string) {
  const local = await prisma.competition.findFirst({
    where: { externalCompetitionId, deletedAt: null },
    select: { id: true },
  });
  if (!local) {
    logger.warn("LCS roster re-read skipped: competition not mapped");
    return null;
  }
  return syncMappedCompetitionRoster(local.id, externalCompetitionId);
}

export async function softDeleteLcsMatch(externalMatchId: string) {
  const existing = await prisma.match.findUnique({
    where: { externalMatchId },
    select: { id: true },
  });
  if (!existing) return { ok: true as const };
  await prisma.match.update({
    where: { id: existing.id },
    data: { deletedAt: new Date() },
  });
  return { ok: true as const };
}

export async function hasImportedLcsMatchesForRuntimeCup() {
  const count = await prisma.match.count({
    where: {
      deletedAt: null,
      competition: { slug: RUNTIME_SLUG, deletedAt: null },
      OR: [{ managedBy: "LCS" }, { externalMatchId: { not: null } }],
    },
  });
  return count > 0;
}

export async function syncRuntimeCupFromLcs() {
  const competition = await prisma.competition.findFirst({
    where: { slug: RUNTIME_SLUG, deletedAt: null, externalCompetitionId: { not: null } },
    select: { id: true, externalCompetitionId: true },
  });
  if (!competition?.externalCompetitionId) {
    logger.warn("LCS runtime cup sync: leonessa-cup is not mapped");
    return {
      competitionId: competition?.id ?? "",
      teamsUpdated: 0,
      matchesRetrieved: 0,
      matchesUpdated: 0,
      rankingProcessed: 0,
    };
  }
  const result = await syncMappedCompetitionSports(competition.id, competition.externalCompetitionId, {
    importRoster: isLcsRosterS2SEnabled(),
  });
  const ranking = await settleAfterFinishedLcsMatches();
  return {
    competitionId: competition.id,
    teamsUpdated: 0,
    matchesRetrieved: result.matches,
    matchesUpdated: result.matches,
    rankingProcessed: ranking.processed,
  };
}
