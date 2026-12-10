import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
const WEEK_KEY = "2097-W03";

const { voteMatchMvp, voteMatchSupport, voteWeeklyPlayer } = await import("./vote-service");
const { FAN_CANDIDATES_LOCKED_MESSAGE, setWeekCandidates } = await import("./admin-fan-service");
const { EventCandidateSource, hydrateAdminCandidates } = await import("./candidate-source");
const { WEEKLY_VOTE_KEY } = await import("../lib/weekly-economy");

type Ids = {
  schoolId: string;
  competitionId: string;
  homeTeamId: string;
  awayTeamId: string;
  voterId: string;
  unverifiedId: string;
  playerUserId: string;
  lpUserId: string;
  capUserId: string;
  thirdUserId: string;
  playerId: string;
  otherPlayerId: string;
  thirdPlayerId: string;
};

const ids: Partial<Ids> = {};

async function cleanup() {
  const userIds = [
    ids.voterId,
    ids.unverifiedId,
    ids.playerUserId,
    ids.lpUserId,
    ids.capUserId,
    ids.thirdUserId,
  ].filter(Boolean) as string[];
  await prisma.fanWeek.deleteMany({ where: { weekKey: WEEK_KEY } });
  if (ids.homeTeamId || ids.awayTeamId) {
    await prisma.match.deleteMany({
      where: { OR: [{ homeTeamId: ids.homeTeamId }, { awayTeamId: ids.awayTeamId }] },
    });
  }
  if (userIds.length) {
    await prisma.rewardEvent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.pointTransaction.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userLPBalance.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.teamMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (ids.homeTeamId) await prisma.team.deleteMany({ where: { id: ids.homeTeamId } });
  if (ids.awayTeamId) await prisma.team.deleteMany({ where: { id: ids.awayTeamId } });
  if (ids.schoolId) await prisma.school.deleteMany({ where: { id: ids.schoolId } });
}

async function setWeeklyVoteEnabled(enabled: boolean, rewardLp = 2) {
  await prisma.economyRewardConfig.upsert({
    where: { key: WEEKLY_VOTE_KEY },
    update: { enabled, rewardLp, rewardXp: 0 },
    create: {
      key: WEEKLY_VOTE_KEY,
      title: "Voto giocatore della settimana",
      category: "weekly",
      rewardXp: 0,
      rewardLp,
      enabled,
    },
  });
}

async function openWeek(now: Date, extraPlayers: string[] = []) {
  const actors = [ids.voterId, ids.lpUserId, ids.capUserId, ids.unverifiedId].filter(Boolean) as string[];
  if (actors.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: actors } } });
    await prisma.fanWeekVote.deleteMany({ where: { userId: { in: actors } } });
  }
  await prisma.fanWeek.deleteMany({ where: { weekKey: WEEK_KEY } });
  return prisma.fanWeek.create({
    data: {
      weekKey: WEEK_KEY,
      status: "OPEN",
      opensAt: new Date(now.getTime() - 60_000),
      closesAt: new Date(now.getTime() + 7 * 86_400_000),
      candidates: {
        create: [ids.playerId!, ids.otherPlayerId!, ids.thirdPlayerId!, ...extraPlayers].map((playerId, index) => ({
          playerId,
          rank: index + 1,
          goals: 1,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
          eventPoints: 100,
          jerseyNumber: index + 1,
          fantasyRole: "ATTACCANTE",
          schoolShortName: "CAL",
          schoolPrimaryColor: "#305cff",
          initials: "XX",
          teamName: "Home",
          source: "EVENTS",
        })),
      },
    },
  });
}

describe.skipIf(!ready)("fan vote-service (postgres)", () => {
  beforeAll(async () => {
    await cleanup();
    const cup =
      (await prisma.competition.findUnique({ where: { slug: "leonessa-cup" } })) ??
      (await prisma.competition.create({
        data: {
          name: `Leonessa Cup ${suffix}`,
          slug: "leonessa-cup",
          season: "2026",
          startDate: new Date("2026-01-01"),
          endDate: new Date("2026-12-31"),
        },
      }));
    ids.competitionId = cup.id;
    const school = await prisma.school.create({
      data: { name: `Fan scuola ${suffix}`, shortName: `F${suffix.slice(0, 5)}` },
    });
    ids.schoolId = school.id;
    const home = await prisma.team.create({
      data: { name: `Home ${suffix}`, schoolId: school.id, competitionId: cup.id },
    });
    const away = await prisma.team.create({
      data: { name: `Away ${suffix}`, schoolId: school.id, competitionId: cup.id },
    });
    ids.homeTeamId = home.id;
    ids.awayTeamId = away.id;
    const verified = new Date();
    const voter = await prisma.user.create({
      data: {
        email: `voter-${suffix}@leonessa.test`,
        name: "Vito",
        surname: "Voti",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    const unverified = await prisma.user.create({
      data: {
        email: `unverified-${suffix}@leonessa.test`,
        name: "Una",
        surname: "Vera",
        schoolId: school.id,
      },
    });
    const playerUser = await prisma.user.create({
      data: {
        email: `player-${suffix}@leonessa.test`,
        name: "Pia",
        surname: "Palla",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    ids.voterId = voter.id;
    ids.unverifiedId = unverified.id;
    ids.playerUserId = playerUser.id;
    await prisma.userLPBalance.create({ data: { userId: voter.id, balance: 0, lifetimeEarned: 0 } });
    const player = await prisma.teamMember.create({
      data: { teamId: home.id, userId: playerUser.id, role: "PLAYER", fantasyRole: "ATTACCANTE", jerseyNumber: 9 },
    });
    const other = await prisma.teamMember.create({
      data: { teamId: away.id, userId: voter.id, role: "PLAYER", fantasyRole: "DIFENSORE", jerseyNumber: 4 },
    });
    const thirdUser = await prisma.user.create({
      data: {
        email: `third-${suffix}@leonessa.test`,
        name: "Tina",
        surname: "Tre",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    const lpUser = await prisma.user.create({
      data: {
        email: `lp-${suffix}@leonessa.test`,
        name: "Lina",
        surname: "Punti",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    const capUser = await prisma.user.create({
      data: {
        email: `cap-${suffix}@leonessa.test`,
        name: "Cora",
        surname: "Cap",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    const third = await prisma.teamMember.create({
      data: { teamId: home.id, userId: thirdUser.id, role: "PLAYER", fantasyRole: "CENTROCAMPISTA", jerseyNumber: 8 },
    });
    await prisma.userLPBalance.create({ data: { userId: lpUser.id, balance: 0, lifetimeEarned: 0 } });
    await prisma.userLPBalance.create({ data: { userId: capUser.id, balance: 0, lifetimeEarned: 0 } });
    ids.playerId = player.id;
    ids.otherPlayerId = other.id;
    ids.thirdPlayerId = third.id;
    ids.thirdUserId = thirdUser.id;
    ids.lpUserId = lpUser.id;
    ids.capUserId = capUser.id;
    ids.voterId = voter.id;
  });

  afterAll(async () => {
    await setWeeklyVoteEnabled(false);
    await cleanup();
    await prisma.$disconnect();
  });

  it("rejects a second weekly vote with 409", async () => {
    const now = new Date();
    await openWeek(now);
    const user = { id: ids.voterId!, email: `voter-${suffix}@leonessa.test`, emailVerified: now };
    await voteWeeklyPlayer({ user, playerId: ids.playerId!, now });
    await expect(voteWeeklyPlayer({ user, playerId: ids.thirdPlayerId!, now })).rejects.toMatchObject({
      status: 409,
      code: "CONFLICT",
    });
  });

  it("rejects unverified email", async () => {
    const now = new Date();
    await openWeek(now);
    await expect(
      voteWeeklyPlayer({
        user: { id: ids.unverifiedId!, email: `unverified-${suffix}@leonessa.test`, emailVerified: null },
        playerId: ids.playerId!,
        now,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("rejects voting yourself", async () => {
    const now = new Date();
    await openWeek(now);
    await expect(
      voteWeeklyPlayer({
        user: { id: ids.voterId!, email: `voter-${suffix}@leonessa.test`, emailVerified: now },
        playerId: ids.otherPlayerId!,
        now,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("rejects votes when the week is closed", async () => {
    const now = new Date();
    const week = await openWeek(now);
    await prisma.fanWeek.update({ where: { id: week.id }, data: { status: "CLOSED", closedAt: now } });
    await expect(
      voteWeeklyPlayer({
        user: { id: ids.voterId!, email: `voter-${suffix}@leonessa.test`, emailVerified: now },
        playerId: ids.playerId!,
        now,
      }),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });
  });

  it("rejects support after kickoff", async () => {
    const now = new Date();
    const match = await prisma.match.create({
      data: {
        competitionId: ids.competitionId!,
        homeTeamId: ids.homeTeamId!,
        awayTeamId: ids.awayTeamId!,
        startAt: new Date(now.getTime() - 60_000),
        status: "SCHEDULED",
        venue: `fan-test-${suffix}`,
      },
    });
    await expect(
      voteMatchSupport({
        user: { id: ids.voterId!, email: `voter-${suffix}@leonessa.test`, emailVerified: now },
        matchId: match.id,
        choice: "HOME",
        now,
      }),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });
  });

  it("does not award LP when weekly.vote is disabled", async () => {
    const now = new Date();
    await openWeek(now);
    await setWeeklyVoteEnabled(false);
    await voteWeeklyPlayer({
      user: { id: ids.lpUserId!, email: `lp-${suffix}@leonessa.test`, emailVerified: now },
      playerId: ids.playerId!,
      now,
    });
    expect(
      await prisma.rewardEvent.count({ where: { userId: ids.lpUserId, sourceKey: WEEKLY_VOTE_KEY } }),
    ).toBe(0);
  });

  it("awards weekly.vote LP when enabled", async () => {
    const now = new Date();
    await openWeek(now);
    await prisma.rewardEvent.deleteMany({ where: { userId: ids.lpUserId } });
    await prisma.fanWeekVote.deleteMany({ where: { userId: ids.lpUserId } });
    await setWeeklyVoteEnabled(true, 2);
    await voteWeeklyPlayer({
      user: { id: ids.lpUserId!, email: `lp-${suffix}@leonessa.test`, emailVerified: now },
      playerId: ids.playerId!,
      now,
    });
    const awarded = await prisma.rewardEvent.aggregate({
      where: { userId: ids.lpUserId, sourceKey: WEEKLY_VOTE_KEY },
      _sum: { lpDelta: true },
    });
    expect(awarded._sum.lpDelta).toBe(2);
  });

  it("caps weekly fan LP at 10 per Rome week", async () => {
    const now = new Date();
    await openWeek(now);
    await setWeeklyVoteEnabled(true, 2);
    await prisma.rewardEvent.create({
      data: {
        userId: ids.capUserId!,
        kind: "XP_LP",
        lpDelta: 10,
        xpDelta: 0,
        title: "already at cap",
        sourceKey: "weekly.bonus",
        idempotencyKey: `already-cap-${suffix}`,
      },
    });
    await voteWeeklyPlayer({
      user: { id: ids.capUserId!, email: `cap-${suffix}@leonessa.test`, emailVerified: now },
      playerId: ids.playerId!,
      now,
    });
    expect(
      await prisma.rewardEvent.count({ where: { userId: ids.capUserId, sourceKey: WEEKLY_VOTE_KEY } }),
    ).toBe(0);
  });

  it("blocks admin candidate edits once votes exist", async () => {
    const now = new Date();
    await openWeek(now);
    const user = { id: ids.voterId!, email: `voter-${suffix}@leonessa.test`, emailVerified: now };
    await setWeeklyVoteEnabled(false);
    await voteWeeklyPlayer({ user, playerId: ids.playerId!, now });
    await expect(
      setWeekCandidates({
        actorId: user.id,
        weekKey: WEEK_KEY,
        playerIds: [ids.playerId!, ids.otherPlayerId!, ids.thirdPlayerId!],
        open: true,
        now,
      }),
    ).rejects.toMatchObject({ status: 409, message: FAN_CANDIDATES_LOCKED_MESSAGE });
  });

  it("tags shortlist/MVP snapshots as EVENTS or ADMIN", async () => {
    const now = new Date();
    const match = await prisma.match.create({
      data: {
        competitionId: ids.competitionId!,
        homeTeamId: ids.homeTeamId!,
        awayTeamId: ids.awayTeamId!,
        startAt: now,
        finishedAt: now,
        status: "FINISHED",
        venue: `fan-test-${suffix}`,
        homeScore: 1,
        awayScore: 0,
        events: {
          create: [
            { type: "GOAL", minute: 12, playerId: ids.playerId },
            { type: "GOAL", minute: 33, playerId: ids.thirdPlayerId },
          ],
        },
      },
    });
    const events = new EventCandidateSource();
    const matchCandidates = await events.matchCandidates(match.id);
    expect(matchCandidates.length).toBeGreaterThanOrEqual(2);
    expect(matchCandidates.every((row) => row.source === "EVENTS")).toBe(true);

    const admin = await hydrateAdminCandidates([ids.playerId!, ids.otherPlayerId!]);
    expect(admin).toHaveLength(2);
    expect(admin.every((row) => row.source === "ADMIN")).toBe(true);
    expect(admin.every((row) => row.goals === 0 && row.eventPoints === 0)).toBe(true);
  });

  it("rejects a closed MVP poll", async () => {
    const now = new Date();
    const match = await prisma.match.create({
      data: {
        competitionId: ids.competitionId!,
        homeTeamId: ids.homeTeamId!,
        awayTeamId: ids.awayTeamId!,
        startAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
        finishedAt: now,
        status: "FINISHED",
        venue: `fan-test-${suffix}`,
      },
    });
    await prisma.matchMvpPoll.create({
      data: {
        matchId: match.id,
        status: "CLOSED",
        opensAt: now,
        closesAt: new Date(now.getTime() - 1000),
        candidates: {
          create: {
            playerId: ids.playerId!,
            eventPoints: 100,
            goals: 1,
            yellowCards: 0,
            redCards: 0,
            jerseyNumber: 9,
            fantasyRole: "ATTACCANTE",
            schoolShortName: "CAL",
            initials: "PP",
            teamName: "Home",
            source: "EVENTS",
          },
        },
      },
    });
    await expect(
      voteMatchMvp({
        user: { id: ids.voterId!, email: `voter-${suffix}@leonessa.test`, emailVerified: now },
        matchId: match.id,
        playerId: ids.playerId!,
        now,
      }),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });
  });
});
