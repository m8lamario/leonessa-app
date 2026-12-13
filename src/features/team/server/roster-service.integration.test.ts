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

const { ensurePermissionCatalogReady, resolvePrincipal } = await import(
  "@/features/auth/server/principal-service"
);
const { maskEmail } = await import("@/features/team/lib/mask-email");
const { LEONESSA_CUP_CANONICAL_SLUG } = await import("@/features/cup/lib/competition-identifiers");
const {
  ROSTER_LINK_GENERIC_MESSAGE,
  getRepresentativeRoster,
  linkPlaceholderToUser,
} = await import("./roster-service");

const targetEmail = `linked-${suffix}@dominio.it`;
const otherSchoolEmail = `other-${suffix}@dominio.it`;
const alreadyEmail = `already-${suffix}@dominio.it`;

const ids: {
  school?: string;
  schoolB?: string;
  team?: string;
  createdCup?: string;
  cupId?: string;
  rep?: string;
  target?: string;
  otherSchool?: string;
  alreadyUser?: string;
  alreadyMember?: string;
  placeholder?: string;
} = {};

async function cleanup() {
  const userIds = [ids.rep, ids.target, ids.otherSchool, ids.alreadyUser].filter(Boolean) as string[];
  if (ids.team) {
    await prisma.teamApplication.deleteMany({ where: { teamId: ids.team } });
    await prisma.teamMember.deleteMany({ where: { teamId: ids.team } });
  }
  if (userIds.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (ids.team) await prisma.team.deleteMany({ where: { id: ids.team } });
  if (ids.school) await prisma.school.deleteMany({ where: { id: ids.school } });
  if (ids.schoolB) await prisma.school.deleteMany({ where: { id: ids.schoolB } });
  if (ids.createdCup) await prisma.competition.deleteMany({ where: { id: ids.createdCup } });
}

describe.skipIf(!ready)("representative roster link privacy (postgres)", () => {
  beforeAll(async () => {
    await ensurePermissionCatalogReady();
    await cleanup();
    const existing = await prisma.competition.findFirst({
      where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
      select: { id: true },
    });
    const cup =
      existing ??
      (await prisma.competition.create({
        data: {
          name: `Rosa cup ${suffix}`,
          slug: LEONESSA_CUP_CANONICAL_SLUG,
          season: "2026",
          status: "ACTIVE",
          startDate: new Date("2026-09-01T00:00:00.000Z"),
          endDate: new Date("2027-06-30T00:00:00.000Z"),
        },
      }));
    if (!existing) ids.createdCup = cup.id;
    ids.cupId = cup.id;
    const school = await prisma.school.create({
      data: { name: `Rosa scuola ${suffix}`, shortName: `RS${suffix.slice(0, 6)}` },
    });
    const schoolB = await prisma.school.create({
      data: { name: `Rosa altra ${suffix}`, shortName: `RA${suffix.slice(0, 6)}` },
    });
    const team = await prisma.team.create({
      data: { name: `Rosa team ${suffix}`, schoolId: school.id, competitionId: cup.id },
    });
    const rep = await prisma.user.create({
      data: {
        email: `rep-${suffix}@example.com`,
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
    const target = await prisma.user.create({
      data: {
        email: targetEmail,
        name: "Nora",
        surname: "Neri",
        schoolId: school.id,
        roles: { create: { role: "USER", isPrimary: true } },
      },
    });
    const otherSchool = await prisma.user.create({
      data: {
        email: otherSchoolEmail,
        name: "Olga",
        surname: "Altra",
        schoolId: schoolB.id,
        roles: { create: { role: "USER", isPrimary: true } },
      },
    });
    const alreadyUser = await prisma.user.create({
      data: {
        email: alreadyEmail,
        name: "Aldo",
        surname: "Rosa",
        schoolId: school.id,
        roles: { create: { role: "USER", isPrimary: true } },
      },
    });
    const alreadyMember = await prisma.teamMember.create({
      data: {
        teamId: team.id,
        userId: alreadyUser.id,
        firstName: "Aldo",
        lastName: "Rosa",
        role: "PLAYER",
        jerseyNumber: 7,
      },
    });
    const placeholder = await prisma.teamMember.create({
      data: {
        teamId: team.id,
        userId: null,
        firstName: "Pia",
        lastName: "Holder",
        role: "PLAYER",
        jerseyNumber: 10,
      },
    });
    ids.school = school.id;
    ids.schoolB = schoolB.id;
    ids.team = team.id;
    ids.rep = rep.id;
    ids.target = target.id;
    ids.otherSchool = otherSchool.id;
    ids.alreadyUser = alreadyUser.id;
    ids.alreadyMember = alreadyMember.id;
    ids.placeholder = placeholder.id;
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("links an exact school email, hides identity in the JSON, and masks GET emails", async () => {
    const principal = await resolvePrincipal(ids.rep!);
    if (!principal) throw new Error("rep principal");

    const linked = await linkPlaceholderToUser({
      principal,
      memberId: ids.placeholder!,
      email: `  ${targetEmail.toUpperCase()}  `,
    });
    expect(linked).toEqual({ message: ROSTER_LINK_GENERIC_MESSAGE });
    expect(JSON.stringify(linked)).not.toContain(ids.target);
    expect(JSON.stringify(linked)).not.toContain("Nora");
    expect(JSON.stringify(linked)).not.toContain(targetEmail);

    const member = await prisma.teamMember.findUniqueOrThrow({
      where: { id: ids.placeholder! },
      select: { userId: true },
    });
    expect(member.userId).toBe(ids.target);
    const application = await prisma.teamApplication.findUniqueOrThrow({
      where: {
        teamId_userId_kind: { teamId: ids.team!, userId: ids.target!, kind: "PLAYER" },
      },
      select: { status: true },
    });
    expect(application.status).toBe("PENDING");

    const roster = await getRepresentativeRoster(principal);
    expect(roster).not.toHaveProperty("schoolUsers");
    const payload = JSON.stringify(roster);
    expect(payload).not.toContain("schoolUsers");
    expect(payload).not.toContain(targetEmail);
    expect(payload).not.toContain(alreadyEmail);
    expect(payload).not.toContain(otherSchoolEmail);
    const linkedRow = roster.members.find((row) => row.id === ids.placeholder);
    expect(linkedRow?.email).toBe(maskEmail(targetEmail));
    const alreadyRow = roster.members.find((row) => row.id === ids.alreadyMember);
    expect(alreadyRow?.email).toBe(maskEmail(alreadyEmail));
  });

  it("returns the same generic payload for missing, other-school, and already-on-roster emails", async () => {
    const principal = await resolvePrincipal(ids.rep!);
    if (!principal) throw new Error("rep principal");
    const extra = await prisma.teamMember.create({
      data: {
        teamId: ids.team!,
        userId: null,
        firstName: "Lina",
        lastName: "Link",
        role: "PLAYER",
        jerseyNumber: 11,
      },
    });

    const missing = await linkPlaceholderToUser({
      principal,
      memberId: extra.id,
      email: `missing-${suffix}@dominio.it`,
    });
    const foreign = await linkPlaceholderToUser({
      principal,
      memberId: extra.id,
      email: otherSchoolEmail,
    });
    const duplicate = await linkPlaceholderToUser({
      principal,
      memberId: extra.id,
      email: alreadyEmail,
    });
    expect(missing).toEqual({ message: ROSTER_LINK_GENERIC_MESSAGE });
    expect(foreign).toEqual({ message: ROSTER_LINK_GENERIC_MESSAGE });
    expect(duplicate).toEqual({ message: ROSTER_LINK_GENERIC_MESSAGE });
    expect(JSON.stringify(missing)).toBe(JSON.stringify(foreign));
    expect(JSON.stringify(foreign)).toBe(JSON.stringify(duplicate));
    expect(JSON.stringify(missing)).not.toContain(ids.otherSchool);
    expect(JSON.stringify(missing)).not.toContain("Olga");

    const still = await prisma.teamMember.findUniqueOrThrow({
      where: { id: extra.id },
      select: { userId: true },
    });
    expect(still.userId).toBeNull();
    expect(
      await prisma.teamApplication.count({
        where: { teamId: ids.team!, userId: ids.otherSchool },
      }),
    ).toBe(0);
  });

  it("rate-limits link attempts including empty lookups", async () => {
    const principal = await resolvePrincipal(ids.rep!);
    if (!principal) throw new Error("rep principal");
    const extra = await prisma.teamMember.create({
      data: {
        teamId: ids.team!,
        userId: null,
        firstName: "Rita",
        lastName: "Rate",
        role: "PLAYER",
        jerseyNumber: 12,
      },
    });
    await prisma.auditLog.deleteMany({ where: { actorId: ids.rep } });
    await prisma.auditLog.createMany({
      data: Array.from({ length: 20 }, () => ({
        actorId: ids.rep!,
        action: "UPDATE" as const,
        entityType: "TeamMember",
        entityId: extra.id,
        metadata: { attempt: true, matched: false },
      })),
    });
    await expect(
      linkPlaceholderToUser({
        principal,
        memberId: extra.id,
        email: `rate-${suffix}@dominio.it`,
      }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", status: 429 });
    const still = await prisma.teamMember.findUniqueOrThrow({
      where: { id: extra.id },
      select: { userId: true },
    });
    expect(still.userId).toBeNull();
  });
});
