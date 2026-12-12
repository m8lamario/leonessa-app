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

const { romeWeekBounds, romeWeekKey } = await import("@/features/challenges/lib/rome-day");
const { LEONESSA_CUP_CANONICAL_SLUG } = await import("@/features/cup/lib/competition-identifiers");
const {
  countFinishedMatchesInWeek,
  countStaffMatchesInsideGraceInWeek,
  eventCandidateSource,
} = await import("./candidate-source");

const ids: {
  school?: string;
  home?: string;
  away?: string;
  member?: string;
  match?: string;
  createdCup?: string;
} = {};

async function cleanup() {
  if (ids.match) {
    await prisma.matchEvent.deleteMany({ where: { matchId: ids.match } });
    await prisma.match.deleteMany({ where: { id: ids.match } });
  }
  if (ids.member) await prisma.teamMember.deleteMany({ where: { id: ids.member } });
  if (ids.home) await prisma.team.deleteMany({ where: { id: ids.home } });
  if (ids.away) await prisma.team.deleteMany({ where: { id: ids.away } });
  if (ids.school) await prisma.school.deleteMany({ where: { id: ids.school } });
  if (ids.createdCup) await prisma.competition.deleteMany({ where: { id: ids.createdCup } });
}

describe.skipIf(!ready)("POTW week candidates staff grace (postgres)", () => {
  beforeAll(async () => {
    await cleanup();
    const existing = await prisma.competition.findFirst({
      where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
      select: { id: true },
    });
    const cup =
      existing ??
      (await prisma.competition.create({
        data: {
          name: `POTW cup ${suffix}`,
          slug: LEONESSA_CUP_CANONICAL_SLUG,
          season: "2026",
          status: "ACTIVE",
          startDate: new Date("2026-09-01T00:00:00.000Z"),
          endDate: new Date("2027-06-30T00:00:00.000Z"),
        },
      }));
    if (!existing) ids.createdCup = cup.id;
    const school = await prisma.school.create({
      data: { name: `POTW scuola ${suffix}`, shortName: `PW${suffix.slice(0, 6)}` },
    });
    const home = await prisma.team.create({
      data: { name: `POTW home ${suffix}`, schoolId: school.id, competitionId: cup.id },
    });
    const away = await prisma.team.create({
      data: { name: `POTW away ${suffix}`, schoolId: school.id, competitionId: cup.id },
    });
    const member = await prisma.teamMember.create({
      data: {
        teamId: home.id,
        firstName: "Pia",
        lastName: "Gol",
        role: "PLAYER",
        jerseyNumber: 9,
      },
    });
    ids.school = school.id;
    ids.home = home.id;
    ids.away = away.id;
    ids.member = member.id;
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("excludes a STAFF match finished 1 minute ago and includes it after 6 minutes", async () => {
    const now = new Date();
    const bounds = romeWeekBounds(romeWeekKey(now));
    const beforeFinished = await countFinishedMatchesInWeek(bounds, now);
    const beforeGrace = await countStaffMatchesInsideGraceInWeek(bounds, now);

    const match = await prisma.match.create({
      data: {
        competitionId: (await prisma.competition.findFirstOrThrow({
          where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
          select: { id: true },
        })).id,
        homeTeamId: ids.home!,
        awayTeamId: ids.away!,
        startAt: new Date(bounds.start.getTime() + 60_000),
        status: "FINISHED",
        managedBy: "STAFF",
        finishedAt: new Date(now.getTime() - 60_000),
        homeScore: 1,
        awayScore: 0,
      },
    });
    ids.match = match.id;
    await prisma.matchEvent.create({
      data: {
        matchId: match.id,
        type: "GOAL",
        minute: 12,
        teamSide: "HOME",
        playerId: ids.member,
        source: "STAFF",
      },
    });

    expect(await countFinishedMatchesInWeek(bounds, now)).toBe(beforeFinished);
    expect(await countStaffMatchesInsideGraceInWeek(bounds, now)).toBe(beforeGrace + 1);
    const early = await eventCandidateSource.weekCandidates(bounds, now);
    expect(early.some((row) => row.playerId === ids.member)).toBe(false);

    await prisma.match.update({
      where: { id: match.id },
      data: { finishedAt: new Date(now.getTime() - 6 * 60 * 1000) },
    });

    expect(await countFinishedMatchesInWeek(bounds, now)).toBe(beforeFinished + 1);
    expect(await countStaffMatchesInsideGraceInWeek(bounds, now)).toBe(beforeGrace);
    const late = await eventCandidateSource.weekCandidates(bounds, now);
    expect(late.some((row) => row.playerId === ids.member && row.goals >= 1)).toBe(true);
  });
});
