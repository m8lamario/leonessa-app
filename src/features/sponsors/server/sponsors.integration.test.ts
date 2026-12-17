import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

import { ROLE_PERMISSION_GRANTS } from "@/features/auth/lib/permission-catalog";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { can, ensurePermissionCatalogReady } from "@/features/auth/server/principal-service";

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

const { createPlacementDraft, publishPlacement, updatePlacementDraft, archivePlacement } =
  await import("./admin-placement-service");
const { listPublishedSponsors } = await import("./public-sponsors");
const { dtoContainsPersonalKeys } = await import("../lib/dto");
const { attachShareCardSponsor } = await import("@/features/share/lib/share-card-sponsor");
const { resolveShareCardSponsor } = await import("@/features/share/server/share-card-service");

describe.skipIf(!ready)("sponsor presence (postgres)", () => {
  const ids: {
    competitionId?: string;
    extraCompetitionIds: string[];
    partnerId?: string;
    extraPartnerIds: string[];
    inactivePartnerId?: string;
    adminId?: string;
    organizerId?: string;
    staffId?: string;
    userId?: string;
    placementIds: string[];
  } = { placementIds: [], extraPartnerIds: [], extraCompetitionIds: [] };

  afterAll(async () => {
    if (ids.placementIds.length) {
      await prisma.sponsorPlacement.deleteMany({ where: { id: { in: ids.placementIds } } });
    }
    const partnerIds = [ids.partnerId, ids.inactivePartnerId, ...ids.extraPartnerIds].filter(
      Boolean,
    ) as string[];
    if (partnerIds.length) {
      await prisma.partner.deleteMany({ where: { id: { in: partnerIds } } });
    }
    const userIds = [ids.adminId, ids.organizerId, ids.staffId, ids.userId].filter(
      Boolean,
    ) as string[];
    if (userIds.length) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    const competitionIds = [ids.competitionId, ...ids.extraCompetitionIds].filter(
      Boolean,
    ) as string[];
    if (competitionIds.length) {
      await prisma.competition.deleteMany({ where: { id: { in: competitionIds } } });
    }
    await prisma.$disconnect();
  });

  it("hides drafts, inactive partners and expired placements; caps overlapping publish", async () => {
    await ensurePermissionCatalogReady();
    const competition = await prisma.competition.create({
      data: {
        name: `Sponsor cup ${suffix}`,
        slug: `sponsor-cup-${suffix}`,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-04-01T00:00:00.000Z"),
        endDate: new Date("2026-06-30T00:00:00.000Z"),
      },
    });
    ids.competitionId = competition.id;

    const partner = await prisma.partner.create({
      data: { name: `Sponsor ${suffix}`, slug: `sponsor-${suffix}`, active: true },
    });
    ids.partnerId = partner.id;
    const inactive = await prisma.partner.create({
      data: { name: `Inactive ${suffix}`, slug: `sponsor-off-${suffix}`, active: false },
    });
    ids.inactivePartnerId = inactive.id;

    const admin = await prisma.user.create({
      data: {
        email: `sponsor-admin-${suffix}@example.com`,
        name: "Admin",
        surname: "Sponsor",
        roles: { create: { role: "ADMIN", isPrimary: true } },
      },
    });
    ids.adminId = admin.id;
    const organizer = await prisma.user.create({
      data: {
        email: `sponsor-org-${suffix}@example.com`,
        name: "Org",
        surname: "Sponsor",
        roles: { create: { role: "ORGANIZER", isPrimary: true } },
      },
    });
    ids.organizerId = organizer.id;
    const staff = await prisma.user.create({
      data: {
        email: `sponsor-staff-${suffix}@example.com`,
        name: "Staff",
        surname: "Sponsor",
        roles: { create: { role: "STAFF", isPrimary: true } },
      },
    });
    ids.staffId = staff.id;
    const user = await prisma.user.create({
      data: {
        email: `sponsor-user-${suffix}@example.com`,
        name: "User",
        surname: "Sponsor",
        roles: { create: { role: "USER", isPrimary: true } },
      },
    });
    ids.userId = user.id;

    expect(await can(admin.id, CAPABILITY.partnerManage)).toBe(true);
    expect(await can(organizer.id, CAPABILITY.partnerManage)).toBe(false);
    expect(await can(staff.id, CAPABILITY.partnerManage)).toBe(false);
    expect(await can(user.id, CAPABILITY.partnerManage)).toBe(false);
    expect(ROLE_PERMISSION_GRANTS.ORGANIZER.includes(CAPABILITY.partnerManage)).toBe(false);

    const now = new Date("2026-04-15T12:00:00.000Z");
    const draft = await createPlacementDraft({
      actorId: admin.id,
      now,
      draft: {
        partnerId: partner.id,
        competitionId: competition.id,
        surface: "MATCH_LIVE",
        label: "Offerto da",
      },
    });
    ids.placementIds.push(draft.id);
    expect(
      await listPublishedSponsors("MATCH_LIVE", { competitionId: competition.id, now }),
    ).toEqual([]);

    await expect(publishPlacement({ actorId: admin.id, id: draft.id, now })).rejects.toMatchObject({
      status: 422,
      message: "Il partner non ha un logo: conferma la pubblicazione con il solo nome",
    });

    const published = await publishPlacement({
      actorId: admin.id,
      id: draft.id,
      now,
      confirmNameOnly: true,
    });
    expect(published.status).toBe("PUBLISHED");
    const visible = await listPublishedSponsors("MATCH_LIVE", {
      competitionId: competition.id,
      now,
    });
    expect(visible).toHaveLength(1);
    expect(visible[0]?.partnerName).toBe(partner.name);
    expect(Object.keys(visible[0] ?? {})).not.toEqual(
      expect.arrayContaining(["email", "userId", "firstName", "lastName", "surname"]),
    );

    const inactivePlacement = await createPlacementDraft({
      actorId: admin.id,
      now,
      draft: {
        partnerId: inactive.id,
        competitionId: competition.id,
        surface: "MATCH_LIVE",
        sortOrder: 1,
      },
    });
    ids.placementIds.push(inactivePlacement.id);
    await expect(
      publishPlacement({
        actorId: admin.id,
        id: inactivePlacement.id,
        now,
        confirmNameOnly: true,
      }),
    ).rejects.toMatchObject({ status: 409 });

    const expired = await createPlacementDraft({
      actorId: admin.id,
      now,
      draft: {
        partnerId: partner.id,
        competitionId: competition.id,
        surface: "SCHOOL_RANKING",
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-01-31T00:00:00.000Z",
      },
    });
    ids.placementIds.push(expired.id);
    await publishPlacement({
      actorId: admin.id,
      id: expired.id,
      now,
      confirmNameOnly: true,
    });
    expect(
      await listPublishedSponsors("SCHOOL_RANKING", { competitionId: competition.id, now }),
    ).toEqual([]);

    for (let index = 0; index < 3; index += 1) {
      const extraPartner = await prisma.partner.create({
        data: {
          name: `Extra ${suffix}-${index}`,
          slug: `sponsor-extra-${suffix}-${index}`,
          active: true,
        },
      });
      ids.extraPartnerIds.push(extraPartner.id);
      const extra = await createPlacementDraft({
        actorId: admin.id,
        now,
        draft: {
          partnerId: extraPartner.id,
          competitionId: competition.id,
          surface: "PARTNER_PAGE",
          sortOrder: index,
        },
      });
      ids.placementIds.push(extra.id);
      await publishPlacement({
        actorId: admin.id,
        id: extra.id,
        now,
        confirmNameOnly: true,
      });
    }
    const fourthPartner = await prisma.partner.create({
      data: { name: `Fourth ${suffix}`, slug: `sponsor-fourth-${suffix}`, active: true },
    });
    ids.extraPartnerIds.push(fourthPartner.id);
    const fourth = await createPlacementDraft({
      actorId: admin.id,
      now,
      draft: {
        partnerId: fourthPartner.id,
        competitionId: competition.id,
        surface: "PARTNER_PAGE",
      },
    });
    ids.placementIds.push(fourth.id);
    await expect(
      publishPlacement({ actorId: admin.id, id: fourth.id, now, confirmNameOnly: true }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("treats global placements as visible and overlapping on every competition; PATCH re-checks publish", async () => {
    await ensurePermissionCatalogReady();
    const now = new Date("2026-05-15T12:00:00.000Z");
    const competition = await prisma.competition.create({
      data: {
        name: `Sponsor global ${suffix}`,
        slug: `sponsor-global-${suffix}`,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-04-01T00:00:00.000Z"),
        endDate: new Date("2026-06-30T00:00:00.000Z"),
      },
    });
    ids.extraCompetitionIds.push(competition.id);

    const otherCompetition = await prisma.competition.create({
      data: {
        name: `Sponsor other ${suffix}`,
        slug: `sponsor-other-${suffix}`,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-04-01T00:00:00.000Z"),
        endDate: new Date("2026-06-30T00:00:00.000Z"),
      },
    });
    ids.extraCompetitionIds.push(otherCompetition.id);

    const admin =
      ids.adminId ??
      (
        await prisma.user.create({
          data: {
            email: `sponsor-admin-g-${suffix}@example.com`,
            name: "Admin",
            surname: "Global",
            roles: { create: { role: "ADMIN", isPrimary: true } },
          },
        })
      ).id;
    ids.adminId = admin;

    const partners: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const partner = await prisma.partner.create({
        data: {
          name: `Global P ${suffix}-${index}`,
          slug: `sponsor-g-${suffix}-${index}`,
          active: true,
        },
      });
      partners.push(partner.id);
      ids.extraPartnerIds.push(partner.id);
    }

    const globalDraft = await createPlacementDraft({
      actorId: admin,
      now,
      draft: {
        partnerId: partners[0]!,
        competitionId: null,
        surface: "MVP_AWARD",
        label: "Offerto da",
        endsAt: "2026-06-30T00:00:00.000Z",
      },
    });
    ids.placementIds.push(globalDraft.id);
    await publishPlacement({ actorId: admin, id: globalDraft.id, now, confirmNameOnly: true });

    const visibleOnA = await listPublishedSponsors("MVP_AWARD", {
      competitionId: competition.id,
      now,
    });
    const visibleOnB = await listPublishedSponsors("MVP_AWARD", {
      competitionId: otherCompetition.id,
      now,
    });
    expect(visibleOnA.map((row) => row.placementId)).toContain(globalDraft.id);
    expect(visibleOnB.map((row) => row.placementId)).toContain(globalDraft.id);

    for (let index = 1; index <= 2; index += 1) {
      const extra = await createPlacementDraft({
        actorId: admin,
        now,
        draft: {
          partnerId: partners[index]!,
          competitionId: competition.id,
          surface: "MVP_AWARD",
          sortOrder: index,
          endsAt: "2026-06-30T00:00:00.000Z",
        },
      });
      ids.placementIds.push(extra.id);
      await publishPlacement({ actorId: admin, id: extra.id, now, confirmNameOnly: true });
    }

    const fourth = await createPlacementDraft({
      actorId: admin,
      now,
      draft: {
        partnerId: partners[3]!,
        competitionId: competition.id,
        surface: "MVP_AWARD",
        sortOrder: 3,
      },
    });
    ids.placementIds.push(fourth.id);
    await expect(
      publishPlacement({ actorId: admin, id: fourth.id, now, confirmNameOnly: true }),
    ).rejects.toMatchObject({ status: 409 });

    const future = await createPlacementDraft({
      actorId: admin,
      now,
      draft: {
        partnerId: partners[3]!,
        competitionId: competition.id,
        surface: "MVP_AWARD",
        sortOrder: 4,
        startsAt: "2026-08-01T00:00:00.000Z",
        endsAt: "2026-08-31T00:00:00.000Z",
      },
    });
    ids.placementIds.push(future.id);
    const publishedFuture = await publishPlacement({
      actorId: admin,
      id: future.id,
      now,
      confirmNameOnly: true,
    });
    expect(publishedFuture.status).toBe("PUBLISHED");

    await expect(
      updatePlacementDraft({
        actorId: admin,
        id: future.id,
        now,
        draft: {
          partnerId: partners[3]!,
          competitionId: competition.id,
          surface: "MVP_AWARD",
          sortOrder: 4,
          startsAt: null,
          endsAt: null,
        },
      }),
    ).rejects.toMatchObject({ status: 409 });

    const labelOnly = await updatePlacementDraft({
      actorId: admin,
      id: future.id,
      now,
      draft: {
        partnerId: partners[3]!,
        competitionId: competition.id,
        surface: "MVP_AWARD",
        sortOrder: 4,
        label: "Con il supporto di",
        startsAt: "2026-08-01T00:00:00.000Z",
        endsAt: "2026-08-31T00:00:00.000Z",
      },
    });
    expect(labelOnly.label).toBe("Con il supporto di");
    expect(labelOnly.status).toBe("PUBLISHED");
  });

  it("exposes SHARE_CARD on share cards only when the placement is published and active", async () => {
    await ensurePermissionCatalogReady();
    const now = new Date();
    const admin =
      ids.adminId ??
      (
        await prisma.user.create({
          data: {
            email: `sponsor-admin-card-${suffix}@example.com`,
            name: "Admin",
            surname: "Card",
            roles: { create: { role: "ADMIN", isPrimary: true } },
          },
        })
      ).id;
    ids.adminId = admin;

    const partner = await prisma.partner.create({
      data: {
        name: `Card partner ${suffix}`,
        slug: `sponsor-card-${suffix}`,
        active: true,
      },
    });
    ids.extraPartnerIds.push(partner.id);

    const draft = await createPlacementDraft({
      actorId: admin,
      now,
      draft: {
        partnerId: partner.id,
        competitionId: null,
        surface: "SHARE_CARD",
        label: "Offerto da",
      },
    });
    ids.placementIds.push(draft.id);

    expect(await listPublishedSponsors("SHARE_CARD", { now })).toEqual([]);
    expect(await resolveShareCardSponsor()).toBeNull();

    const published = await publishPlacement({
      actorId: admin,
      id: draft.id,
      now,
      confirmNameOnly: true,
    });
    expect(published.status).toBe("PUBLISHED");

    const visible = await listPublishedSponsors("SHARE_CARD", { now });
    expect(visible).toHaveLength(1);
    expect(visible[0]?.partnerName).toBe(partner.name);
    expect(dtoContainsPersonalKeys(visible[0] ?? {})).toBe(false);
    expect(Object.keys(visible[0] ?? {})).not.toEqual(
      expect.arrayContaining(["email", "userId", "firstName", "lastName", "surname"]),
    );

    const sponsor = await resolveShareCardSponsor();
    expect(sponsor).toEqual({
      name: partner.name,
      logoUrl: null,
      label: "Offerto da",
    });
    expect(dtoContainsPersonalKeys(sponsor ?? {})).toBe(false);
    const card = attachShareCardSponsor(
      {
        kind: "match",
        homeTeam: "Liceo A",
        awayTeam: "Liceo B",
        homeScore: 1,
        awayScore: 0,
        competition: "Leonessa Cup",
        status: "FINISHED",
        startAt: now.toISOString(),
      },
      sponsor,
    );
    expect(card.kind === "match" && card.sponsor?.name).toBe(partner.name);
    expect(JSON.stringify(card)).not.toMatch(/email|userId|firstName|lastName|surname/);

    await archivePlacement({ actorId: admin, id: draft.id, now });
    expect(await listPublishedSponsors("SHARE_CARD", { now })).toEqual([]);
    expect(await resolveShareCardSponsor()).toBeNull();

    const expired = await createPlacementDraft({
      actorId: admin,
      now,
      draft: {
        partnerId: partner.id,
        competitionId: null,
        surface: "SHARE_CARD",
        sortOrder: 1,
        startsAt: "2020-01-01T00:00:00.000Z",
        endsAt: "2020-01-31T00:00:00.000Z",
      },
    });
    ids.placementIds.push(expired.id);
    await publishPlacement({
      actorId: admin,
      id: expired.id,
      now,
      confirmNameOnly: true,
    });
    expect(await listPublishedSponsors("SHARE_CARD", { now })).toEqual([]);
    expect(await resolveShareCardSponsor()).toBeNull();

    const inactivePartner = await prisma.partner.create({
      data: {
        name: `Card inactive ${suffix}`,
        slug: `sponsor-card-off-${suffix}`,
        active: true,
      },
    });
    ids.extraPartnerIds.push(inactivePartner.id);
    const inactivePlacement = await createPlacementDraft({
      actorId: admin,
      now,
      draft: {
        partnerId: inactivePartner.id,
        competitionId: null,
        surface: "SHARE_CARD",
        sortOrder: 2,
      },
    });
    ids.placementIds.push(inactivePlacement.id);
    await publishPlacement({
      actorId: admin,
      id: inactivePlacement.id,
      now,
      confirmNameOnly: true,
    });
    await prisma.partner.update({
      where: { id: inactivePartner.id },
      data: { active: false },
    });
    expect(await listPublishedSponsors("SHARE_CARD", { now })).toEqual([]);
    expect(await resolveShareCardSponsor()).toBeNull();
  });
});
