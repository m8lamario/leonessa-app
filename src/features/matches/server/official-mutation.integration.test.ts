import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { OfficialVersionConflictError } from "./official-mutation-service";

function loadEnvFiles() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

loadEnvFiles();

function isAllowedIsolationDatabaseUrl(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "").split("/")[0] ?? "");
    return Boolean(process.env.CI) || dbName.toLowerCase().includes("test");
  } catch {
    return false;
  }
}

const ready = isAllowedIsolationDatabaseUrl(process.env.DATABASE_URL);
const prisma = new PrismaClient();
const suffix = randomUUID().slice(0, 8);

const { ensurePermissionCatalogReady, resolvePrincipal } = await import(
  "@/features/auth/server/principal-service"
);
const { applyOfficialMutation } = await import("./official-mutation-service");
const { eventCandidateSource } = await import("@/features/fan/server/candidate-source");
const { toScorableMatch } = await import("@/features/fanta/lib/to-scorable-match");
const { officialMatchEventsWhere } = await import("@/features/matches/lib/official-events");
const { settleDuePredictions } = await import("@/features/predictions/server/prediction-service");
const { getPlayerWorkspace } = await import("@/features/team/server/player-workspace-service");
const { LEONESSA_CUP_CANONICAL_SLUG } = await import(
  "@/features/cup/lib/competition-identifiers"
);
const { romeWeekBounds, romeWeekKey } = await import("@/features/challenges/lib/rome-day");

const ids: {
  school?: string;
  cup?: string;
  home?: string;
  away?: string;
  staff?: string;
  admin?: string;
  player?: string;
  member?: string;
  assistant?: string;
  awayMember?: string;
  rep?: string;
  workspaceUser?: string;
  match?: string;
  eslMatch?: string;
  graceMatch?: string;
} = {};
const extraMatchIds: string[] = [];

async function cleanup() {
  const userIds = [ids.staff, ids.admin, ids.player, ids.rep, ids.workspaceUser].filter(
    Boolean,
  ) as string[];
  const matchIds = [ids.match, ids.eslMatch, ids.graceMatch, ...extraMatchIds].filter(
    Boolean,
  ) as string[];
  const memberIds = [ids.member, ids.assistant, ids.awayMember].filter(Boolean) as string[];
  if (matchIds.length) {
    await prisma.officialMatchMutation.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.matchEvent.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.matchPrediction.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.match.deleteMany({ where: { id: { in: matchIds } } });
  }
  if (userIds.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.rewardEvent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.pointTransaction.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userLPBalance.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userXPBalance.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
  }
  if (memberIds.length) {
    await prisma.teamMember.updateMany({
      where: { id: { in: memberIds } },
      data: { userId: null },
    });
  }
  if (userIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (memberIds.length) await prisma.teamMember.deleteMany({ where: { id: { in: memberIds } } });
  if (ids.home) await prisma.team.deleteMany({ where: { id: ids.home } });
  if (ids.away) await prisma.team.deleteMany({ where: { id: ids.away } });
  if (ids.school) await prisma.school.deleteMany({ where: { id: ids.school } });
  if (ids.cup) await prisma.competition.deleteMany({ where: { id: ids.cup } });
}

describe.skipIf(!ready)("official match mutations (postgres)", () => {
  beforeAll(async () => {
    await ensurePermissionCatalogReady();
    await cleanup();
    const school = await prisma.school.create({
      data: { name: `Staff scuola ${suffix}`, shortName: `ST${suffix.slice(0, 6)}` },
    });
    const cup = await prisma.competition.create({
      data: {
        name: `Staff cup ${suffix}`,
        slug: `staff-cup-${suffix}`,
        season: "2026",
        status: "ACTIVE",
        startDate: new Date("2026-09-01T00:00:00.000Z"),
        endDate: new Date("2027-06-30T00:00:00.000Z"),
      },
    });
    const home = await prisma.team.create({
      data: { name: `Home ${suffix}`, schoolId: school.id, competitionId: cup.id },
    });
    const away = await prisma.team.create({
      data: { name: `Away ${suffix}`, schoolId: school.id, competitionId: cup.id },
    });
    const admin = await prisma.user.create({
      data: {
        email: `staff-admin-${suffix}@example.com`,
        name: "Ada",
        surname: "Admin",
        roles: { create: { role: "ADMIN", isPrimary: true } },
      },
    });
    const staff = await prisma.user.create({
      data: {
        email: `staff-${suffix}@example.com`,
        name: "Stefano",
        surname: "Staff",
        roles: { create: { role: "STAFF", isPrimary: true, competitionId: cup.id } },
      },
    });
    const player = await prisma.user.create({
      data: {
        email: `staff-player-${suffix}@example.com`,
        name: "Paolo",
        surname: "Gol",
        schoolId: school.id,
        roles: { create: { role: "USER", isPrimary: true } },
      },
    });
    const member = await prisma.teamMember.create({
      data: {
        teamId: home.id,
        userId: player.id,
        role: "PLAYER",
        jerseyNumber: 9,
        isVerifiedPlayer: true,
      },
    });
    const assistant = await prisma.teamMember.create({
      data: {
        teamId: home.id,
        firstName: "Alex",
        lastName: "Assist",
        role: "PLAYER",
        jerseyNumber: 10,
        isVerifiedPlayer: true,
      },
    });
    const awayMember = await prisma.teamMember.create({
      data: {
        teamId: away.id,
        firstName: "Omar",
        lastName: "Ospiti",
        role: "PLAYER",
        jerseyNumber: 7,
      },
    });
    const workspaceUser = await prisma.user.create({
      data: {
        email: `staff-ws-${suffix}@example.com`,
        name: "Alex",
        surname: "Assist",
        schoolId: school.id,
        roles: { create: { role: "PLAYER", isPrimary: true, teamMemberId: assistant.id } },
      },
    });
    await prisma.teamMember.update({
      where: { id: assistant.id },
      data: { userId: workspaceUser.id },
    });
    const rep = await prisma.user.create({
      data: {
        email: `staff-rep-${suffix}@example.com`,
        name: "Rita",
        surname: "Rep",
        schoolId: school.id,
        roles: {
          create: {
            role: "SCHOOL_REP",
            isPrimary: true,
            schoolId: school.id,
            competitionId: cup.id,
          },
        },
      },
    });
    const match = await prisma.match.create({
      data: {
        competitionId: cup.id,
        homeTeamId: home.id,
        awayTeamId: away.id,
        startAt: new Date(),
        status: "SCHEDULED",
      },
    });
    const eslMatch = await prisma.match.create({
      data: {
        competitionId: cup.id,
        homeTeamId: home.id,
        awayTeamId: away.id,
        startAt: new Date(),
        status: "LIVE",
        eslId: `esl-${suffix}`,
      },
    });
    await prisma.matchEvent.create({
      data: { matchId: eslMatch.id, type: "GOAL", minute: 12, source: "ESL" },
    });
    ids.school = school.id;
    ids.cup = cup.id;
    ids.home = home.id;
    ids.away = away.id;
    ids.admin = admin.id;
    ids.staff = staff.id;
    ids.player = player.id;
    ids.member = member.id;
    ids.assistant = assistant.id;
    ids.awayMember = awayMember.id;
    ids.workspaceUser = workspaceUser.id;
    ids.rep = rep.id;
    ids.match = match.id;
    ids.eslMatch = eslMatch.id;
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("is idempotent on the same clientMutationId and conflicts on stale version", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const takeoverId = randomUUID();
    const first = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: takeoverId,
      expectedVersion: 0,
      kind: "TAKEOVER",
    });
    const replay = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: takeoverId,
      expectedVersion: 0,
      kind: "TAKEOVER",
    });
    expect(replay.version).toBe(first.version);
    expect(replay.managedBy).toBe("STAFF");

    const started = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: randomUUID(),
      expectedVersion: first.version,
      kind: "START",
    });
    expect(Date.parse(started.liveSince)).toBeGreaterThanOrEqual(Date.parse(started.startAt));

    const goalId = randomUUID();
    const scored = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: goalId,
      expectedVersion: first.version + 1,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: ids.member,
      minute: 7,
    });
    expect(scored.homeScore).toBe(1);
    expect(scored.events.some((event) => event.type === "GOAL" && event.minute === 7)).toBe(true);
    const scoredAgain = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: goalId,
      expectedVersion: first.version + 1,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: ids.member,
      minute: 7,
    });
    expect(scoredAgain.homeScore).toBe(1);
    expect(scoredAgain.events.filter((event) => event.type === "GOAL")).toHaveLength(1);

    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: ids.match!,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "AWAY",
        minute: 9,
      }),
    ).rejects.toBeInstanceOf(OfficialVersionConflictError);
  });

  it("requires a goal minute between 1 and 130 with no silent 0 default", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const match = await prisma.match.create({
      data: {
        competitionId: ids.cup!,
        homeTeamId: ids.home!,
        awayTeamId: ids.away!,
        startAt: new Date(),
        status: "LIVE",
        managedBy: "STAFF",
      },
    });
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "HOME",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "HOME",
        minute: 0,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const events = await prisma.matchEvent.findFirst({ where: { matchId: match.id } });
    expect(events).toBeNull();
    await prisma.match.delete({ where: { id: match.id } });
  });

  it("voids a goal and recalculates the score", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const current = await prisma.match.findUniqueOrThrow({
      where: { id: ids.match! },
      select: { version: true },
    });
    const snapshot = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: randomUUID(),
      expectedVersion: current.version,
      kind: "GOAL",
      teamSide: "AWAY",
      minute: 20,
    });
    expect(snapshot.awayScore).toBe(1);
    const eventId = snapshot.events.find((event) => event.teamSide === "AWAY")?.id;
    expect(eventId).toBeTruthy();
    const undone = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: randomUUID(),
      expectedVersion: snapshot.version,
      kind: "VOID_EVENT",
      eventId,
    });
    expect(undone.awayScore).toBe(0);
  });

  it("reopens only within 5 minutes", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const current = await prisma.match.findUniqueOrThrow({
      where: { id: ids.match! },
      select: { version: true },
    });
    const finished = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: randomUUID(),
      expectedVersion: current.version,
      kind: "FINISH",
    });
    expect(finished.status).toBe("FINISHED");
    const reopened = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: randomUUID(),
      expectedVersion: finished.version,
      kind: "REOPEN",
    });
    expect(reopened.status).toBe("LIVE");
    expect(reopened.finishedAt).toBeNull();

    const finishedAgain = await applyOfficialMutation({
      principal: staff,
      matchId: ids.match!,
      clientMutationId: randomUUID(),
      expectedVersion: reopened.version,
      kind: "FINISH",
      now: new Date(),
    });
    await prisma.match.update({
      where: { id: ids.match! },
      data: { finishedAt: new Date(Date.now() - 6 * 60 * 1000) },
    });
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: ids.match!,
        clientMutationId: randomUUID(),
        expectedVersion: finishedAgain.version,
        kind: "REOPEN",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("lets only an admin take over a match that already has ESL events", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    const admin = await resolvePrincipal(ids.admin!);
    if (!staff || !admin) throw new Error("principals");
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: ids.eslMatch!,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "TAKEOVER",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const taken = await applyOfficialMutation({
      principal: admin,
      matchId: ids.eslMatch!,
      clientMutationId: randomUUID(),
      expectedVersion: 0,
      kind: "TAKEOVER",
    });
    expect(taken.managedBy).toBe("STAFF");
    expect(taken.homeScore).toBe(0);
    expect(taken.events).toEqual([]);
  });

  it("returns 409 for one of two concurrent mutations on the same version", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const match = await prisma.match.create({
      data: {
        competitionId: ids.cup!,
        homeTeamId: ids.home!,
        awayTeamId: ids.away!,
        startAt: new Date(),
        status: "LIVE",
        managedBy: "STAFF",
        version: 0,
      },
    });
    ids.graceMatch = match.id;
    const results = await Promise.allSettled([
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "HOME",
        minute: 12,
      }),
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "AWAY",
        minute: 13,
      }),
    ]);
    const fulfilled = results.filter((row) => row.status === "fulfilled");
    const rejected = results.filter((row) => row.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({
      status: "rejected",
      reason: expect.any(OfficialVersionConflictError),
    });
  });

  it("does not let ESL updateMany overwrite a STAFF match", async () => {
    const result = await prisma.match.updateMany({
      where: { id: ids.eslMatch!, managedBy: "ESL" },
      data: { homeScore: 9 },
    });
    expect(result.count).toBe(0);
    const row = await prisma.match.findUniqueOrThrow({
      where: { id: ids.eslMatch! },
      select: { homeScore: true, managedBy: true },
    });
    expect(row.managedBy).toBe("STAFF");
    expect(row.homeScore).not.toBe(9);
  });

  it("skips settling a STAFF match inside the grace window", async () => {
    const match = await prisma.match.create({
      data: {
        competitionId: ids.cup!,
        homeTeamId: ids.home!,
        awayTeamId: ids.away!,
        startAt: new Date(),
        status: "FINISHED",
        managedBy: "STAFF",
        finishedAt: new Date(),
        homeScore: 1,
        awayScore: 0,
      },
    });
    const prediction = await prisma.matchPrediction.create({
      data: {
        matchId: match.id,
        userId: ids.player!,
        choice: "HOME",
        status: "LOCKED",
      },
    });
    await settleDuePredictions();
    const still = await prisma.matchPrediction.findUniqueOrThrow({
      where: { id: prediction.id },
      select: { status: true },
    });
    expect(still.status).toBe("LOCKED");
    await prisma.match.update({
      where: { id: match.id },
      data: { finishedAt: new Date(Date.now() - 6 * 60 * 1000) },
    });
    await settleDuePredictions();
    const settled = await prisma.matchPrediction.findUniqueOrThrow({
      where: { id: prediction.id },
      select: { status: true },
    });
    expect(settled.status).not.toBe("LOCKED");
    await prisma.matchPrediction.delete({ where: { id: prediction.id } });
    await prisma.match.delete({ where: { id: match.id } });
  });

  it("includes staff goals with a scorer in MVP candidates", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const match = await prisma.match.create({
      data: {
        competitionId: ids.cup!,
        homeTeamId: ids.home!,
        awayTeamId: ids.away!,
        startAt: new Date(),
        status: "LIVE",
        managedBy: "STAFF",
      },
    });
    const scored = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: 0,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: ids.member,
      minute: 11,
    });
    expect(scored.homeScore).toBe(1);
    const runtimeCup = await prisma.competition.findFirst({
      where: { slug: LEONESSA_CUP_CANONICAL_SLUG },
      select: { id: true },
    });
    if (runtimeCup) {
      await prisma.match.update({
        where: { id: match.id },
        data: { competitionId: runtimeCup.id },
      });
    }
    const candidates = await eventCandidateSource.matchCandidates(match.id);
    if (runtimeCup) {
      expect(candidates.some((row) => row.playerId === ids.member && row.goals >= 1)).toBe(true);
    }
    await prisma.officialMatchMutation.deleteMany({ where: { matchId: match.id } });
    await prisma.matchEvent.deleteMany({ where: { matchId: match.id } });
    await prisma.match.delete({ where: { id: match.id } });
  });

  async function createLiveStaffMatch() {
    const match = await prisma.match.create({
      data: {
        competitionId: ids.cup!,
        homeTeamId: ids.home!,
        awayTeamId: ids.away!,
        startAt: new Date(),
        status: "LIVE",
        managedBy: "STAFF",
      },
    });
    extraMatchIds.push(match.id);
    return match;
  }

  it("creates a separate ASSIST event, is idempotent, and hides it from the snapshot list", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const match = await createLiveStaffMatch();
    const mutationId = randomUUID();
    const scored = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: mutationId,
      expectedVersion: 0,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: ids.member,
      assistPlayerId: ids.assistant,
      minute: 14,
    });
    expect(scored.homeScore).toBe(1);
    expect(scored.events.filter((event) => event.type === "GOAL")).toHaveLength(1);
    expect(scored.events.some((event) => event.type === "ASSIST")).toBe(false);
    expect(scored.events[0]).toMatchObject({
      type: "GOAL",
      assistName: "Alex Assist",
      assist: "Alex Assist",
      assistPlayerId: ids.assistant,
    });
    const replay = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: mutationId,
      expectedVersion: 0,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: ids.member,
      assistPlayerId: ids.assistant,
      minute: 14,
    });
    expect(replay.homeScore).toBe(1);
    const dbEvents = await prisma.matchEvent.findMany({
      where: { matchId: match.id, ...officialMatchEventsWhere() },
      select: { id: true, type: true, playerId: true, parentEventId: true, relatedPlayerId: true },
    });
    expect(dbEvents.filter((event) => event.type === "GOAL")).toHaveLength(1);
    expect(dbEvents.filter((event) => event.type === "ASSIST")).toHaveLength(1);
    const assist = dbEvents.find((event) => event.type === "ASSIST");
    const goal = dbEvents.find((event) => event.type === "GOAL");
    expect(assist).toMatchObject({
      playerId: ids.assistant,
      relatedPlayerId: ids.member,
      parentEventId: goal?.id,
    });
  });

  it("rejects assist on own goal, without scorer, same player, or other team", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const match = await createLiveStaffMatch();
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "OWN_GOAL",
        teamSide: "HOME",
        playerId: ids.member,
        assistPlayerId: ids.assistant,
        minute: 15,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "HOME",
        assistPlayerId: ids.assistant,
        minute: 16,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "HOME",
        playerId: ids.member,
        assistPlayerId: ids.member,
        minute: 17,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "HOME",
        playerId: ids.member,
        assistPlayerId: ids.awayMember,
        minute: 18,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const leftover = await prisma.matchEvent.findMany({
      where: { matchId: match.id, ...officialMatchEventsWhere() },
    });
    expect(leftover).toHaveLength(0);
  });

  it("voids the child assist with the goal and forbids voiding the assist alone", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const match = await createLiveStaffMatch();
    const scored = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: 0,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: ids.member,
      assistPlayerId: ids.assistant,
      minute: 21,
    });
    const assistRow = await prisma.matchEvent.findFirst({
      where: { matchId: match.id, type: "ASSIST", ...officialMatchEventsWhere() },
      select: { id: true },
    });
    expect(assistRow).toBeTruthy();
    await expect(
      applyOfficialMutation({
        principal: staff,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: scored.version,
        kind: "VOID_EVENT",
        eventId: assistRow!.id,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    const undone = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: scored.version,
      kind: "VOID_EVENT",
      eventId: scored.events[0]!.id,
    });
    expect(undone.homeScore).toBe(0);
    expect(undone.events).toEqual([]);
    const liveEvents = await prisma.matchEvent.findMany({
      where: { matchId: match.id, ...officialMatchEventsWhere() },
    });
    expect(liveEvents).toHaveLength(0);
  });

  it("records cards without changing the score and voids them", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    if (!staff) throw new Error("staff principal");
    const match = await createLiveStaffMatch();
    const yellow = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: 0,
      kind: "YELLOW_CARD",
      teamSide: "HOME",
      playerId: ids.assistant,
      minute: 33,
    });
    expect(yellow.homeScore).toBe(0);
    expect(yellow.awayScore).toBe(0);
    expect(yellow.events.some((event) => event.type === "YELLOW_CARD")).toBe(true);
    const red = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: yellow.version,
      kind: "RED_CARD",
      teamSide: "AWAY",
      playerId: ids.awayMember,
      minute: 70,
    });
    expect(red.homeScore).toBe(0);
    expect(red.events.filter((event) => event.type === "RED_CARD")).toHaveLength(1);
    const cardId = red.events.find((event) => event.type === "YELLOW_CARD")?.id;
    const cleared = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: red.version,
      kind: "VOID_EVENT",
      eventId: cardId,
    });
    expect(cleared.events.filter((event) => event.type === "YELLOW_CARD")).toHaveLength(0);
    expect(cleared.events.filter((event) => event.type === "RED_CARD")).toHaveLength(1);
    expect(cleared.homeScore).toBe(0);
  });

  it("forbids a school representative from recording events", async () => {
    const rep = await resolvePrincipal(ids.rep!);
    if (!rep) throw new Error("rep principal");
    const match = await createLiveStaffMatch();
    await expect(
      applyOfficialMutation({
        principal: rep,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "GOAL",
        teamSide: "HOME",
        playerId: ids.member,
        minute: 10,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    await expect(
      applyOfficialMutation({
        principal: rep,
        matchId: match.id,
        clientMutationId: randomUUID(),
        expectedVersion: 0,
        kind: "YELLOW_CARD",
        teamSide: "HOME",
        playerId: ids.assistant,
        minute: 11,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("feeds assist, cards and voided goals into fanta, POTW and player stats", async () => {
    const staff = await resolvePrincipal(ids.staff!);
    const workspace = await resolvePrincipal(ids.workspaceUser!);
    if (!staff || !workspace) throw new Error("principals");
    const match = await createLiveStaffMatch();
    const scored = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: 0,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: ids.member,
      assistPlayerId: ids.assistant,
      minute: 9,
    });
    const loaded = await prisma.match.findUniqueOrThrow({
      where: { id: match.id },
      include: { events: { where: officialMatchEventsWhere() } },
    });
    const scorable = toScorableMatch(loaded);
    expect(scorable.events.some((event) => event.type === "ASSIST" && event.playerId === ids.assistant)).toBe(
      true,
    );

    const runtimeCup = await prisma.competition.findFirst({
      where: { slug: LEONESSA_CUP_CANONICAL_SLUG },
      select: { id: true },
    });
    async function withRuntimeCup<T>(run: () => Promise<T>): Promise<T | undefined> {
      if (!runtimeCup) return undefined;
      await prisma.match.update({
        where: { id: match.id },
        data: { competitionId: runtimeCup.id },
      });
      try {
        return await run();
      } finally {
        await prisma.match.update({
          where: { id: match.id },
          data: { competitionId: ids.cup! },
        });
      }
    }

    await withRuntimeCup(async () => {
      const matchCandidates = await eventCandidateSource.matchCandidates(match.id);
      expect(
        matchCandidates.some((row) => row.playerId === ids.assistant && row.assists === 1),
      ).toBe(true);
      const now = new Date();
      const bounds = romeWeekBounds(romeWeekKey(now));
      await prisma.match.update({
        where: { id: match.id },
        data: {
          status: "FINISHED",
          finishedAt: new Date(now.getTime() - 6 * 60 * 1000),
          startAt: new Date(bounds.start.getTime() + 60_000),
        },
      });
      const weekCandidates = await eventCandidateSource.weekCandidates(bounds, now);
      expect(
        weekCandidates.some((row) => row.playerId === ids.assistant && row.assists >= 1),
      ).toBe(true);
      await prisma.match.update({
        where: { id: match.id },
        data: { status: "LIVE", finishedAt: null },
      });
    });

    const carded = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: scored.version,
      kind: "YELLOW_CARD",
      teamSide: "HOME",
      playerId: ids.assistant,
      minute: 40,
    });
    const withRed = await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: carded.version,
      kind: "RED_CARD",
      teamSide: "HOME",
      playerId: ids.assistant,
      minute: 81,
    });
    await withRuntimeCup(async () => {
      const matchCandidates = await eventCandidateSource.matchCandidates(match.id);
      expect(
        matchCandidates.some(
          (row) => row.playerId === ids.assistant && row.yellowCards === 1 && row.redCards === 1,
        ),
      ).toBe(true);
    });

    const playerView = await getPlayerWorkspace(workspace);
    expect(playerView.stats.assists).toBeGreaterThanOrEqual(1);
    expect(playerView.stats.yellowCards).toBeGreaterThanOrEqual(1);
    expect(playerView.stats.redCards).toBeGreaterThanOrEqual(1);

    await applyOfficialMutation({
      principal: staff,
      matchId: match.id,
      clientMutationId: randomUUID(),
      expectedVersion: withRed.version,
      kind: "VOID_EVENT",
      eventId: scored.events[0]!.id,
    });
    const afterVoid = await prisma.match.findUniqueOrThrow({
      where: { id: match.id },
      include: { events: { where: officialMatchEventsWhere() } },
    });
    expect(toScorableMatch(afterVoid).events.some((event) => event.type === "ASSIST")).toBe(false);
    const remaining = await prisma.matchEvent.findMany({
      where: { matchId: match.id, ...officialMatchEventsWhere() },
    });
    expect(remaining.some((event) => event.type === "ASSIST")).toBe(false);
  });
});
