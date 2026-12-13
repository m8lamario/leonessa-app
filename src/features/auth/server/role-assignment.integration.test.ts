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

const { ensurePermissionCatalogReady, resolvePrincipal } = await import("./principal-service");
const { assignScopedRole, revokeRole } = await import("./role-assignment-service");
const { reviewTeamApplication } = await import("@/features/team/server/verification-service");

type Ids = {
  schoolA: string;
  schoolB: string;
  cupA: string;
  cupB: string;
  teamA: string;
  teamB: string;
  adminId: string;
  admin2Id: string;
  organizerA: string;
  organizerB: string;
  schoolRepId: string;
  targetId: string;
  applicantId: string;
};

const ids: Partial<Ids> = {};

async function cleanup() {
  const userIds = [
    ids.adminId,
    ids.admin2Id,
    ids.organizerA,
    ids.organizerB,
    ids.schoolRepId,
    ids.targetId,
    ids.applicantId,
  ].filter(Boolean) as string[];
  if (userIds.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.teamApplication.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.teamMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (ids.teamA) await prisma.team.deleteMany({ where: { id: ids.teamA } });
  if (ids.teamB) await prisma.team.deleteMany({ where: { id: ids.teamB } });
  if (ids.schoolA) await prisma.school.deleteMany({ where: { id: ids.schoolA } });
  if (ids.schoolB) await prisma.school.deleteMany({ where: { id: ids.schoolB } });
  if (ids.cupA) await prisma.competition.deleteMany({ where: { id: ids.cupA } });
  if (ids.cupB) await prisma.competition.deleteMany({ where: { id: ids.cupB } });
}

describe.skipIf(!ready)("role assignment and verification (postgres)", () => {
  beforeAll(async () => {
    await ensurePermissionCatalogReady();
    await cleanup();
    const schoolA = await prisma.school.create({
      data: { name: `Authz scuola A ${suffix}`, shortName: `AA${suffix.slice(0, 6)}` },
    });
    const schoolB = await prisma.school.create({
      data: { name: `Authz scuola B ${suffix}`, shortName: `BB${suffix.slice(0, 6)}` },
    });
    const cupA = await prisma.competition.create({
      data: {
        name: `Cup A ${suffix}`,
        slug: `cup-a-${suffix}`,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-09-01T00:00:00.000Z"),
        endDate: new Date("2027-06-30T00:00:00.000Z"),
      },
    });
    const cupB = await prisma.competition.create({
      data: {
        name: `Cup B ${suffix}`,
        slug: `cup-b-${suffix}`,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-09-01T00:00:00.000Z"),
        endDate: new Date("2027-06-30T00:00:00.000Z"),
      },
    });
    const teamA = await prisma.team.create({
      data: { name: `Team A ${suffix}`, schoolId: schoolA.id, competitionId: cupA.id },
    });
    const teamB = await prisma.team.create({
      data: { name: `Team B ${suffix}`, schoolId: schoolB.id, competitionId: cupB.id },
    });
    const admin = await prisma.user.create({
      data: {
        email: `b2-admin-${suffix}@example.com`,
        name: "Ada",
        surname: "Admin",
        roles: { create: { role: "ADMIN", isPrimary: true } },
      },
    });
    const admin2 = await prisma.user.create({
      data: {
        email: `b2-admin2-${suffix}@example.com`,
        name: "Aldo",
        surname: "Admin",
        roles: { create: { role: "ADMIN", isPrimary: true } },
      },
    });
    const organizerA = await prisma.user.create({
      data: {
        email: `b2-org-a-${suffix}@example.com`,
        name: "Olga",
        surname: "Organizer",
        roles: { create: { role: "ORGANIZER", isPrimary: true, competitionId: cupA.id } },
      },
    });
    const organizerB = await prisma.user.create({
      data: {
        email: `b2-org-b-${suffix}@example.com`,
        name: "Omar",
        surname: "Organizer",
        roles: { create: { role: "ORGANIZER", isPrimary: true, competitionId: cupB.id } },
      },
    });
    const schoolRep = await prisma.user.create({
      data: {
        email: `b2-rep-${suffix}@example.com`,
        name: "Rita",
        surname: "Rep",
        schoolId: schoolA.id,
        roles: {
          create: {
            role: "SCHOOL_REP",
            isPrimary: true,
            schoolId: schoolA.id,
            competitionId: cupA.id,
          },
        },
      },
    });
    const target = await prisma.user.create({
      data: {
        email: `b2-target-${suffix}@example.com`,
        name: "Tito",
        surname: "Target",
        roles: { create: { role: "USER", isPrimary: true } },
      },
    });
    const applicant = await prisma.user.create({
      data: {
        email: `b2-player-${suffix}@example.com`,
        name: "Pia",
        surname: "Player",
        schoolId: schoolA.id,
        roles: { create: { role: "USER", isPrimary: true } },
      },
    });
    ids.schoolA = schoolA.id;
    ids.schoolB = schoolB.id;
    ids.cupA = cupA.id;
    ids.cupB = cupB.id;
    ids.teamA = teamA.id;
    ids.teamB = teamB.id;
    ids.adminId = admin.id;
    ids.admin2Id = admin2.id;
    ids.organizerA = organizerA.id;
    ids.organizerB = organizerB.id;
    ids.schoolRepId = schoolRep.id;
    ids.targetId = target.id;
    ids.applicantId = applicant.id;
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("lets an organizer assign STAFF in their tournament and rejects another tournament, ADMIN and PLAYER", async () => {
    const organizer = await resolvePrincipal(ids.organizerA!);
    expect(organizer).toBeTruthy();
    const created = await assignScopedRole({
      principal: organizer!,
      userId: ids.targetId!,
      role: "STAFF",
      competitionId: ids.cupA!,
      schoolId: null,
    });
    expect(created.role).toBe("STAFF");
    await expect(
      assignScopedRole({
        principal: organizer!,
        userId: ids.targetId!,
        role: "STAFF",
        competitionId: ids.cupB!,
        schoolId: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    await expect(
      assignScopedRole({
        principal: organizer!,
        userId: ids.targetId!,
        role: "ADMIN",
        competitionId: null,
        schoolId: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      assignScopedRole({
        principal: organizer!,
        userId: ids.targetId!,
        role: "PLAYER",
        competitionId: ids.cupA!,
        schoolId: null,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects a duplicate active assignment with 409", async () => {
    const organizer = await resolvePrincipal(ids.organizerA!);
    await expect(
      assignScopedRole({
        principal: organizer!,
        userId: ids.targetId!,
        role: "STAFF",
        competitionId: ids.cupA!,
        schoolId: null,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
  });

  it("revokes a non-last admin and keeps the assignment row", async () => {
    const admin = await resolvePrincipal(ids.adminId!);
    const first = await prisma.userRole.findFirst({
      where: { userId: ids.admin2Id, role: "ADMIN", revokedAt: null },
    });
    expect(first).toBeTruthy();
    const result = await revokeRole({ principal: admin!, assignmentId: first!.id });
    expect(result.revokedAt).toBeInstanceOf(Date);
    const row = await prisma.userRole.findUnique({ where: { id: first!.id } });
    expect(row?.revokedAt).not.toBeNull();
  });

  it("forbids a school representative from approving a PLAYER application", async () => {
    const application = await prisma.teamApplication.create({
      data: {
        teamId: ids.teamA!,
        userId: ids.applicantId!,
        kind: "PLAYER",
        status: "PENDING",
      },
    });
    const representative = await resolvePrincipal(ids.schoolRepId!);
    await expect(
      reviewTeamApplication({
        principal: representative!,
        teamId: ids.teamA!,
        applicationId: application.id,
        decision: "APPROVE",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("approves a PLAYER application in one transaction and rolls back a mid-flight failure", async () => {
    const organizer = await resolvePrincipal(ids.organizerA!);
    const application = await prisma.teamApplication.findFirst({
      where: { teamId: ids.teamA, userId: ids.applicantId, kind: "PLAYER" },
    });
    expect(application).toBeTruthy();

    await expect(
      reviewTeamApplication({
        principal: organizer!,
        teamId: ids.teamA!,
        applicationId: application!.id,
        decision: "APPROVE",
        failAfter: "role",
      }),
    ).rejects.toThrow("injected failure");

    const rolled = await prisma.teamApplication.findUnique({ where: { id: application!.id } });
    expect(rolled?.status).toBe("PENDING");
    expect(
      await prisma.userRole.count({
        where: { userId: ids.applicantId, role: "PLAYER", revokedAt: null },
      }),
    ).toBe(0);

    const approved = await reviewTeamApplication({
      principal: organizer!,
      teamId: ids.teamA!,
      applicationId: application!.id,
      decision: "APPROVE",
    });
    expect(approved.status).toBe("APPROVED");
    const member = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: ids.teamA!, userId: ids.applicantId! } },
    });
    expect(member?.isVerifiedPlayer).toBe(true);
    expect(
      await prisma.userRole.count({
        where: { userId: ids.applicantId, role: "PLAYER", teamMemberId: member!.id, revokedAt: null },
      }),
    ).toBe(1);
  });
});
