import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { goalClipVoteWindow } from "../lib/goal-clip-window";
import { verifyCloudinaryResponseSignature } from "../lib/cloudinary-sign";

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
const WEEK_KEY = "2098-W04";

const { voteGoalClip } = await import("./vote-service");
const { closeDueGoalClipRounds, closeGoalClipRound } = await import("./goal-clip-service");

type Ids = {
  schoolId: string;
  voterId: string;
  otherId: string;
  unverifiedId: string;
  uploaderId: string;
  clipA: string;
  clipB: string;
};

const ids: Partial<Ids> = {};

async function cleanup() {
  await prisma.goalClipVote.deleteMany({ where: { weekKey: WEEK_KEY } });
  await prisma.goalClipRound.updateMany({ where: { weekKey: WEEK_KEY }, data: { winnerClipId: null } });
  await prisma.goalClip.deleteMany({ where: { weekKey: WEEK_KEY } });
  await prisma.goalClipRound.deleteMany({ where: { weekKey: WEEK_KEY } });
  const userIds = [ids.voterId, ids.otherId, ids.unverifiedId, ids.uploaderId].filter(Boolean) as string[];
  if (userIds.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (ids.schoolId) await prisma.school.deleteMany({ where: { id: ids.schoolId } });
}

async function createClip(publicSuffix: string, createdAt: Date) {
  const clip = await prisma.goalClip.create({
    data: {
      weekKey: WEEK_KEY,
      publicId: `leonessa/goals/${WEEK_KEY}/${publicSuffix}`,
      version: 1,
      secureUrl: "https://res.cloudinary.com/demo/video/upload/dog.mp4",
      posterUrl: "https://res.cloudinary.com/demo/video/upload/so_0/dog.jpg",
      bytes: 1000,
      durationSeconds: 8,
      format: "mp4",
      title: publicSuffix,
      status: "APPROVED",
      consentAttestedAt: createdAt,
      uploadedById: ids.uploaderId!,
      createdAt,
    },
    select: { id: true },
  });
  return clip.id;
}

describe.skipIf(!ready)("goal clips (postgres)", () => {
  beforeAll(async () => {
    await cleanup();
    const school = await prisma.school.create({
      data: { name: `Gol scuola ${suffix}`, shortName: `G${suffix.slice(0, 5)}` },
    });
    ids.schoolId = school.id;
    const verified = new Date();
    const voter = await prisma.user.create({
      data: {
        email: `gol-voter-${suffix}@leonessa.test`,
        name: "Vito",
        surname: "Gol",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    const other = await prisma.user.create({
      data: {
        email: `gol-other-${suffix}@leonessa.test`,
        name: "Olga",
        surname: "Altro",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    const unverified = await prisma.user.create({
      data: {
        email: `gol-unverified-${suffix}@leonessa.test`,
        name: "Una",
        surname: "Vera",
        schoolId: school.id,
      },
    });
    const uploader = await prisma.user.create({
      data: {
        email: `gol-up-${suffix}@leonessa.test`,
        name: "Ugo",
        surname: "Load",
        schoolId: school.id,
        emailVerified: verified,
      },
    });
    ids.voterId = voter.id;
    ids.otherId = other.id;
    ids.unverifiedId = unverified.id;
    ids.uploaderId = uploader.id;

    const { opensAt, closesAt } = goalClipVoteWindow(WEEK_KEY);
    await prisma.goalClipRound.create({
      data: { weekKey: WEEK_KEY, status: "OPEN", opensAt, closesAt },
    });
    const early = new Date("2026-01-01T10:00:00.000Z");
    const later = new Date("2026-01-01T11:00:00.000Z");
    ids.clipA = await createClip(`a-${suffix}`, early);
    ids.clipB = await createClip(`b-${suffix}`, later);
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("rejects a second weekly goal vote with 409", async () => {
    const now = new Date(goalClipVoteWindow(WEEK_KEY).opensAt.getTime() + 60_000);
    await prisma.goalClipVote.deleteMany({ where: { weekKey: WEEK_KEY } });
    await prisma.auditLog.deleteMany({ where: { actorId: ids.voterId } });
    const user = {
      id: ids.voterId!,
      email: `gol-voter-${suffix}@leonessa.test`,
      emailVerified: now,
    };
    await voteGoalClip({ user, clipId: ids.clipA!, now });
    await expect(voteGoalClip({ user, clipId: ids.clipB!, now })).rejects.toMatchObject({
      status: 409,
      code: "CONFLICT",
    });
  });

  it("allows only one vote per week across clips", async () => {
    const now = new Date(goalClipVoteWindow(WEEK_KEY).opensAt.getTime() + 120_000);
    await prisma.goalClipVote.deleteMany({ where: { userId: ids.otherId } });
    await prisma.auditLog.deleteMany({ where: { actorId: ids.otherId } });
    const user = {
      id: ids.otherId!,
      email: `gol-other-${suffix}@leonessa.test`,
      emailVerified: now,
    };
    await voteGoalClip({ user, clipId: ids.clipB!, now });
    const votes = await prisma.goalClipVote.findMany({ where: { userId: ids.otherId, weekKey: WEEK_KEY } });
    expect(votes).toHaveLength(1);
    expect(votes[0]?.clipId).toBe(ids.clipB);
  });

  it("rejects unverified email", async () => {
    const now = new Date(goalClipVoteWindow(WEEK_KEY).opensAt.getTime() + 60_000);
    await expect(
      voteGoalClip({
        user: {
          id: ids.unverifiedId!,
          email: `gol-unverified-${suffix}@leonessa.test`,
          emailVerified: null,
        },
        clipId: ids.clipA!,
        now,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("closes the round idempotently and keeps the vote leader", async () => {
    const now = new Date(goalClipVoteWindow(WEEK_KEY).closesAt.getTime() + 1_000);
    await prisma.goalClipRound.update({
      where: { weekKey: WEEK_KEY },
      data: { status: "OPEN", winnerClipId: null, closedAt: null },
    });
    const first = await closeGoalClipRound({ weekKey: WEEK_KEY, now });
    const second = await closeDueGoalClipRounds(now);
    const round = await prisma.goalClipRound.findUnique({
      where: { weekKey: WEEK_KEY },
      select: { status: true, winnerClipId: true },
    });
    expect(first.closed).toBe(true);
    expect(round?.status).toBe("CLOSED");
    expect(round?.winnerClipId).toBe(first.winnerClipId);
    expect(second.closed).toBe(0);
  });
});

describe("goal clip signature gate", () => {
  it("does not accept an arbitrary URL as a verified Cloudinary response", () => {
    expect(
      verifyCloudinaryResponseSignature({
        publicId: "https://evil.example/clip.mp4",
        version: 1,
        signature: "c3470533147774275dd37996cc4d0e68fd03cd4f",
        apiSecret: "abcd",
      }),
    ).toBe(false);
  });
});
