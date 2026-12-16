import "server-only";

import type { Prisma, SponsorPlacementStatus, SponsorPlacementSurface } from "@prisma/client";

import { writeAuditLog } from "@/features/auth/server/audit-service";
import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import { DEFAULT_PLACEMENT_LABEL, SPONSOR_PLACEMENT_SURFACES } from "../lib/surfaces";
import {
  countOverlappingWindows,
  invalidDateRange,
  MAX_PUBLISHED_PER_SURFACE,
  NAME_ONLY_PUBLISH_MESSAGE,
  overlappingCompetitionWhere,
  publishedPlacementConstraintsChanged,
  requiresNameOnlyConfirmation,
} from "../lib/placement-window";
import type {
  AdminCompetitionOption,
  AdminPlacement,
  PlacementDraftInput,
} from "../types/sponsors";
import { assertSponsorAdminAuditRateLimit } from "./sponsor-audit";

const OVERLAP_MESSAGE =
  "Ci sono già 3 presenze pubblicate sovrapposte su questa superficie nel periodo scelto.";

const placementInclude = {
  partner: {
    select: {
      name: true,
      active: true,
      deletedAt: true,
      logoUrl: true,
      websiteUrl: true,
    },
  },
  competition: { select: { name: true, slug: true } },
} satisfies Prisma.SponsorPlacementInclude;

type PlacementRow = Prisma.SponsorPlacementGetPayload<{ include: typeof placementInclude }>;

function serializePlacement(row: PlacementRow): AdminPlacement {
  return {
    id: row.id,
    partnerId: row.partnerId,
    partnerName: row.partner.name,
    partnerActive: row.partner.active && !row.partner.deletedAt,
    partnerHasLogo: Boolean(row.partner.logoUrl),
    partnerLogoUrl: row.partner.logoUrl,
    partnerWebsiteUrl: row.partner.websiteUrl,
    competitionId: row.competitionId,
    competitionSlug: row.competition?.slug ?? null,
    competitionName: row.competition?.name ?? null,
    surface: row.surface,
    status: row.status,
    sortOrder: row.sortOrder,
    label: row.label,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function parseOptionalDate(value: unknown, label: string): Date | null {
  if (value == null || value === "") return null;
  const date = typeof value === "string" || value instanceof Date ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    throw new AppError("BAD_REQUEST", `${label} non valida.`, 400);
  }
  return date;
}

function parseSurface(value: unknown): SponsorPlacementSurface {
  if (
    typeof value === "string" &&
    (SPONSOR_PLACEMENT_SURFACES as readonly string[]).includes(value)
  ) {
    return value as SponsorPlacementSurface;
  }
  throw new AppError("BAD_REQUEST", "Superficie non valida.", 400);
}

function parseSortOrder(value: unknown): number {
  if (value == null || value === "") return 0;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 999) {
    throw new AppError("BAD_REQUEST", "Ordine non valido.", 400);
  }
  return parsed;
}

function parseLabel(value: unknown): string {
  if (value == null || value === "") return DEFAULT_PLACEMENT_LABEL;
  if (typeof value !== "string") {
    throw new AppError("BAD_REQUEST", "Etichetta non valida.", 400);
  }
  const trimmed = value.trim();
  if (!trimmed) return DEFAULT_PLACEMENT_LABEL;
  if (trimmed.length > 40) {
    throw new AppError("BAD_REQUEST", "Etichetta troppo lunga.", 400);
  }
  return trimmed;
}

async function assertPlacementRateLimit(
  client: Prisma.TransactionClient,
  actorId: string,
  now: Date,
) {
  await assertSponsorAdminAuditRateLimit(client, actorId, now);
}

export async function listAdminPlacements(): Promise<AdminPlacement[]> {
  const rows = await prisma.sponsorPlacement.findMany({
    where: { deletedAt: null },
    include: placementInclude,
    orderBy: [{ surface: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
  });
  return rows.map(serializePlacement);
}

export async function listAdminCompetitions(): Promise<AdminCompetitionOption[]> {
  const rows = await prisma.competition.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, slug: true },
    orderBy: { slug: "asc" },
  });
  return rows;
}

export async function defaultCompetitionId(): Promise<string | null> {
  const slug = slugForLeonessaCupEdition("runtime");
  const row = await prisma.competition.findUnique({
    where: { slug },
    select: { id: true },
  });
  return row?.id ?? null;
}

async function loadPartnerForWrite(
  partnerId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const partner = await client.partner.findFirst({
    where: { id: partnerId, deletedAt: null },
    select: { id: true, active: true, logoUrl: true, deletedAt: true },
  });
  if (!partner) {
    throw new AppError("NOT_FOUND", "Partner non trovato.", 404);
  }
  return partner;
}

async function loadPlacement(
  id: string,
  client: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const row = await client.sponsorPlacement.findFirst({
    where: { id, deletedAt: null },
    include: placementInclude,
  });
  if (!row) {
    throw new AppError("NOT_FOUND", "Presenza non trovata.", 404);
  }
  return row;
}

function draftFields(input: PlacementDraftInput) {
  const startsAt = parseOptionalDate(input.startsAt, "Data inizio");
  const endsAt = parseOptionalDate(input.endsAt, "Data fine");
  if (invalidDateRange({ startsAt, endsAt })) {
    throw new AppError("BAD_REQUEST", "La data di fine deve essere successiva all'inizio.", 400);
  }
  return {
    partnerId: input.partnerId,
    competitionId: input.competitionId || null,
    surface: parseSurface(input.surface),
    sortOrder: parseSortOrder(input.sortOrder),
    label: parseLabel(input.label),
    startsAt,
    endsAt,
  };
}

export async function createPlacementDraft(input: {
  actorId: string;
  draft: PlacementDraftInput;
  now?: Date;
}): Promise<AdminPlacement> {
  const now = input.now ?? new Date();
  const fields = draftFields(input.draft);
  return prisma.$transaction(async (tx) => {
    await assertPlacementRateLimit(tx, input.actorId, now);
    await loadPartnerForWrite(fields.partnerId, tx);
    if (fields.competitionId) {
      const competition = await tx.competition.findFirst({
        where: { id: fields.competitionId, deletedAt: null },
        select: { id: true },
      });
      if (!competition) {
        throw new AppError("BAD_REQUEST", "Competizione non valida.", 400);
      }
    }
    const created = await tx.sponsorPlacement.create({
      data: {
        ...fields,
        status: "DRAFT",
        createdById: input.actorId,
      },
      include: placementInclude,
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "CREATE",
        entityType: "SponsorPlacement",
        entityId: created.id,
        metadata: { surface: created.surface, partnerId: created.partnerId },
      },
      tx,
    );
    return serializePlacement(created);
  });
}

export async function updatePlacementDraft(input: {
  actorId: string;
  id: string;
  draft: PlacementDraftInput;
  now?: Date;
}): Promise<AdminPlacement> {
  const now = input.now ?? new Date();
  const fields = draftFields(input.draft);
  return prisma.$transaction(async (tx) => {
    await assertPlacementRateLimit(tx, input.actorId, now);
    const existing = await loadPlacement(input.id, tx);
    await loadPartnerForWrite(fields.partnerId, tx);
    if (fields.competitionId) {
      const competition = await tx.competition.findFirst({
        where: { id: fields.competitionId, deletedAt: null },
        select: { id: true },
      });
      if (!competition) {
        throw new AppError("BAD_REQUEST", "Competizione non valida.", 400);
      }
    }
    if (
      existing.status === "PUBLISHED" &&
      publishedPlacementConstraintsChanged(
        {
          surface: existing.surface,
          competitionId: existing.competitionId,
          startsAt: existing.startsAt,
          endsAt: existing.endsAt,
        },
        {
          surface: fields.surface,
          competitionId: fields.competitionId,
          startsAt: fields.startsAt,
          endsAt: fields.endsAt,
        },
      )
    ) {
      await assertPublishable(
        tx,
        {
          id: existing.id,
          partnerId: fields.partnerId,
          surface: fields.surface,
          competitionId: fields.competitionId,
          startsAt: fields.startsAt,
          endsAt: fields.endsAt,
        },
        { confirmNameOnly: true },
      );
    }
    const updated = await tx.sponsorPlacement.update({
      where: { id: existing.id },
      data: fields,
      include: placementInclude,
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "UPDATE",
        entityType: "SponsorPlacement",
        entityId: updated.id,
        metadata: { surface: updated.surface, partnerId: updated.partnerId },
      },
      tx,
    );
    return serializePlacement(updated);
  });
}

async function assertPublishable(
  tx: Prisma.TransactionClient,
  placement: {
    id: string;
    partnerId: string;
    surface: SponsorPlacementSurface;
    competitionId: string | null;
    startsAt: Date | null;
    endsAt: Date | null;
  },
  options: { confirmNameOnly?: boolean },
) {
  if (invalidDateRange({ startsAt: placement.startsAt, endsAt: placement.endsAt })) {
    throw new AppError("BAD_REQUEST", "La data di fine deve essere successiva all'inizio.", 400);
  }
  const partner = await tx.partner.findFirst({
    where: { id: placement.partnerId },
    select: { id: true, active: true, deletedAt: true, logoUrl: true },
  });
  if (!partner || partner.deletedAt) {
    throw new AppError("NOT_FOUND", "Partner non trovato.", 404);
  }
  if (!partner.active) {
    throw new AppError("CONFLICT", "Il partner non è attivo.", 409);
  }
  if (requiresNameOnlyConfirmation(Boolean(partner.logoUrl), options.confirmNameOnly)) {
    throw new AppError("BAD_REQUEST", NAME_ONLY_PUBLISH_MESSAGE, 422);
  }

  const others = await tx.sponsorPlacement.findMany({
    where: {
      id: { not: placement.id },
      deletedAt: null,
      status: "PUBLISHED",
      surface: placement.surface,
      ...overlappingCompetitionWhere(placement.competitionId),
    },
    select: { startsAt: true, endsAt: true },
  });
  const overlapping = countOverlappingWindows(
    { startsAt: placement.startsAt, endsAt: placement.endsAt },
    others,
  );
  if (overlapping >= MAX_PUBLISHED_PER_SURFACE) {
    throw new AppError("CONFLICT", OVERLAP_MESSAGE, 409);
  }
}

export async function publishPlacement(input: {
  actorId: string;
  id: string;
  confirmNameOnly?: boolean;
  now?: Date;
}): Promise<AdminPlacement> {
  const now = input.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    await assertPlacementRateLimit(tx, input.actorId, now);
    const existing = await loadPlacement(input.id, tx);
    await assertPublishable(
      tx,
      {
        id: existing.id,
        partnerId: existing.partnerId,
        surface: existing.surface,
        competitionId: existing.competitionId,
        startsAt: existing.startsAt,
        endsAt: existing.endsAt,
      },
      { confirmNameOnly: input.confirmNameOnly },
    );
    const updated = await tx.sponsorPlacement.update({
      where: { id: existing.id },
      data: { status: "PUBLISHED", publishedAt: existing.publishedAt ?? now },
      include: placementInclude,
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "PUBLISH",
        entityType: "SponsorPlacement",
        entityId: updated.id,
        metadata: {
          surface: updated.surface,
          partnerId: updated.partnerId,
          confirmNameOnly: Boolean(input.confirmNameOnly),
        },
      },
      tx,
    );
    return serializePlacement(updated);
  });
}

async function setPlacementStatus(input: {
  actorId: string;
  id: string;
  status: Exclude<SponsorPlacementStatus, "PUBLISHED">;
  now?: Date;
}): Promise<AdminPlacement> {
  const now = input.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    await assertPlacementRateLimit(tx, input.actorId, now);
    const existing = await loadPlacement(input.id, tx);
    const updated = await tx.sponsorPlacement.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        publishedAt: input.status === "DRAFT" ? null : existing.publishedAt,
      },
      include: placementInclude,
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "UPDATE",
        entityType: "SponsorPlacement",
        entityId: updated.id,
        metadata: { surface: updated.surface, status: updated.status },
      },
      tx,
    );
    return serializePlacement(updated);
  });
}

export async function unpublishPlacement(input: { actorId: string; id: string; now?: Date }) {
  return setPlacementStatus({ ...input, status: "DRAFT" });
}

export async function archivePlacement(input: { actorId: string; id: string; now?: Date }) {
  return setPlacementStatus({ ...input, status: "ARCHIVED" });
}

export async function softDeletePlacement(input: { actorId: string; id: string; now?: Date }) {
  const now = input.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    await assertPlacementRateLimit(tx, input.actorId, now);
    const existing = await loadPlacement(input.id, tx);
    await tx.sponsorPlacement.update({
      where: { id: existing.id },
      data: { deletedAt: now, status: "ARCHIVED" },
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "DELETE",
        entityType: "SponsorPlacement",
        entityId: existing.id,
        metadata: { surface: existing.surface, partnerId: existing.partnerId },
      },
      tx,
    );
  });
}

export async function getPlacementResource(id: string) {
  const row = await prisma.sponsorPlacement.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, partnerId: true, competitionId: true },
  });
  if (!row) {
    throw new AppError("NOT_FOUND", "Presenza non trovata.", 404);
  }
  return row;
}
