import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@prisma/client";

import { writeAuditLog } from "@/features/auth/server/audit-service";
import { previousRomeWeekKey, romeWeekBounds, romeWeekKey } from "@/features/challenges/lib/rome-day";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import {
  cloudinaryPosterUrl,
  cloudinaryVideoUploadUrl,
  goalClipFolder,
  publicIdInFolder,
  signCloudinaryParams,
  verifyCloudinaryResponseSignature,
} from "../lib/cloudinary-sign";
import {
  clipConstraintError,
  GOAL_CLIP_MAX_PER_WEEK,
  normalizeClipFormat,
} from "../lib/goal-clip-config";
import { goalClipVoteWindow, pickGoalClipWinner } from "../lib/goal-clip-window";
import { formatRomeWeekRange } from "../lib/week-copy";
import { FAN_VOTE_RATE_LIMIT, FAN_VOTE_RATE_WINDOW_MS } from "../lib/weekly-economy";
import { destroyCloudinaryVideo } from "./cloudinary-client";
import { cloudinaryUploadEnabled, goalClipsFanEnabled, requireCloudinaryUploadConfig } from "./goal-clip-env";

const WEEK_KEY = /^\d{4}-W\d{2}$/;

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function assertGoalClipRateLimit(
  transaction: Prisma.TransactionClient,
  userId: string,
  now: Date,
) {
  const windowStart = new Date(now.getTime() - FAN_VOTE_RATE_WINDOW_MS);
  const count = await transaction.auditLog.count({
    where: {
      actorId: userId,
      entityType: { in: ["GoalClip", "GoalClipVote", "GoalClipRound"] },
      createdAt: { gte: windowStart },
    },
  });
  if (count >= FAN_VOTE_RATE_LIMIT) {
    throw new AppError("RATE_LIMITED", "Troppe azioni, riprova tra un minuto.", 429);
  }
}

function parseWeekKey(weekKey: string) {
  if (!WEEK_KEY.test(weekKey)) {
    throw new AppError("BAD_REQUEST", "Settimana non valida.", 400);
  }
  return weekKey;
}

type DbClient = Prisma.TransactionClient | typeof prisma;

async function ensureRound(weekKey: string, client: DbClient = prisma) {
  const { opensAt, closesAt } = goalClipVoteWindow(weekKey);
  return client.goalClipRound.upsert({
    where: { weekKey },
    create: { weekKey, status: "OPEN", opensAt, closesAt },
    update: {},
  });
}

async function countActiveClips(weekKey: string, client: DbClient = prisma) {
  return client.goalClip.count({
    where: {
      weekKey,
      status: { not: "REMOVED" },
    },
  });
}

export type AdminGoalClipRow = {
  id: string;
  weekKey: string;
  publicId: string;
  secureUrl: string;
  posterUrl: string | null;
  bytes: number;
  durationSeconds: number;
  format: string;
  title: string | null;
  description: string | null;
  status: "PENDING" | "APPROVED" | "REMOVED";
  consentAttestedAt: string | null;
  createdAt: string;
  voteCount: number;
};

export type AdminGoalWeekRow = {
  weekKey: string;
  weekLabel: string;
  roundStatus: "OPEN" | "CLOSED" | "MISSING";
  opensAt: string | null;
  closesAt: string | null;
  winnerClipId: string | null;
  voteCount: number;
  clipCount: number;
  clips: AdminGoalClipRow[];
};

function recentWeekKeys(now: Date, count = 8): string[] {
  const keys: string[] = [];
  let cursor = now;
  for (let index = 0; index < count; index += 1) {
    const key = romeWeekKey(cursor);
    keys.push(key);
    const { start } = romeWeekBounds(key);
    cursor = new Date(start.getTime() - 1);
  }
  return keys;
}

export async function getAdminGoalOverview(input?: { weekKey?: string; now?: Date }) {
  const now = input?.now ?? new Date();
  const selected = input?.weekKey && WEEK_KEY.test(input.weekKey) ? input.weekKey : romeWeekKey(now);
  const listed = new Set(recentWeekKeys(now));
  listed.add(selected);
  const extra = await prisma.goalClipRound.findMany({
    where: { weekKey: { notIn: [...listed] } },
    select: { weekKey: true },
    orderBy: { weekKey: "desc" },
    take: 12,
  });
  for (const row of extra) listed.add(row.weekKey);

  const weekKeys = [...listed].sort((left, right) => (left < right ? 1 : -1));
  const rounds = await prisma.goalClipRound.findMany({
    where: { weekKey: { in: weekKeys } },
    include: {
      clips: {
        orderBy: { createdAt: "asc" },
        include: { _count: { select: { votes: true } } },
      },
    },
  });
  const roundMap = new Map(rounds.map((round) => [round.weekKey, round]));
  const weeks: AdminGoalWeekRow[] = weekKeys.map((weekKey) => {
    const round = roundMap.get(weekKey);
    const clips = (round?.clips ?? []).map((clip) => ({
      id: clip.id,
      weekKey: clip.weekKey,
      publicId: clip.publicId,
      secureUrl: clip.secureUrl,
      posterUrl: clip.posterUrl,
      bytes: clip.bytes,
      durationSeconds: clip.durationSeconds,
      format: clip.format,
      title: clip.title,
      description: clip.description,
      status: clip.status,
      consentAttestedAt: clip.consentAttestedAt?.toISOString() ?? null,
      createdAt: clip.createdAt.toISOString(),
      voteCount: clip._count.votes,
    }));
    const { opensAt, closesAt } = goalClipVoteWindow(weekKey);
    return {
      weekKey,
      weekLabel: formatRomeWeekRange(weekKey),
      roundStatus: round?.status ?? "MISSING",
      opensAt: (round?.opensAt ?? opensAt).toISOString(),
      closesAt: (round?.closesAt ?? closesAt).toISOString(),
      winnerClipId: round?.winnerClipId ?? null,
      voteCount: clips.reduce((sum, clip) => sum + clip.voteCount, 0),
      clipCount: clips.filter((clip) => clip.status !== "REMOVED").length,
      clips,
    };
  });

  return {
    uploadConfigured: cloudinaryUploadEnabled(),
    selectedWeekKey: selected,
    weeks,
  };
}

export async function createGoalClipUploadSignature(input: {
  actorId: string;
  weekKey: string;
  now?: Date;
}) {
  const config = requireCloudinaryUploadConfig();
  if (!config) {
    throw new AppError("CONFLICT", "Caricamento non configurato.", 409);
  }
  const weekKey = parseWeekKey(input.weekKey);
  const now = input.now ?? new Date();
  return prisma.$transaction(async (transaction) => {
    await assertGoalClipRateLimit(transaction, input.actorId, now);
    await ensureRound(weekKey, transaction);
    const active = await countActiveClips(weekKey, transaction);
    if (active >= GOAL_CLIP_MAX_PER_WEEK) {
      throw new AppError("CONFLICT", "Massimo 4 clip per settimana.", 409);
    }
    const timestamp = Math.floor(now.getTime() / 1000);
    const folder = goalClipFolder(weekKey);
    const publicId = `${folder}/${randomUUID()}`;
    const signature = signCloudinaryParams({ timestamp, public_id: publicId }, config.apiSecret);
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "CREATE",
        entityType: "GoalClip",
        entityId: publicId,
        metadata: { weekKey, step: "sign" },
      },
      transaction,
    );
    return {
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      timestamp,
      signature,
      publicId,
      folder,
      uploadUrl: cloudinaryVideoUploadUrl(config.cloudName),
    };
  });
}

export async function registerGoalClip(input: {
  actorId: string;
  weekKey: string;
  publicId: string;
  version: number;
  signature: string;
  bytes: number;
  durationSeconds: number;
  format: string;
  secureUrl: string;
  title?: string | null;
  description?: string | null;
  matchId?: string | null;
  teamId?: string | null;
  now?: Date;
}) {
  const config = requireCloudinaryUploadConfig();
  if (!config) {
    throw new AppError("CONFLICT", "Caricamento non configurato.", 409);
  }
  const weekKey = parseWeekKey(input.weekKey);
  if (!publicIdInFolder(weekKey, input.publicId)) {
    throw new AppError("BAD_REQUEST", "Cartella Cloudinary non valida.", 400);
  }
  if (
    !verifyCloudinaryResponseSignature({
      publicId: input.publicId,
      version: input.version,
      signature: input.signature,
      apiSecret: config.apiSecret,
    })
  ) {
    throw new AppError("BAD_REQUEST", "Firma Cloudinary non valida.", 400);
  }
  const format = normalizeClipFormat(input.format);
  const constraint = clipConstraintError({
    bytes: input.bytes,
    durationSeconds: input.durationSeconds,
    format,
  });
  if (constraint) {
    throw new AppError("BAD_REQUEST", constraint, 400);
  }
  if (!input.secureUrl.startsWith("https://res.cloudinary.com/")) {
    throw new AppError("BAD_REQUEST", "URL Cloudinary non valida.", 400);
  }
  const now = input.now ?? new Date();
  try {
    return await prisma.$transaction(async (transaction) => {
      await assertGoalClipRateLimit(transaction, input.actorId, now);
      await ensureRound(weekKey, transaction);
      const active = await countActiveClips(weekKey, transaction);
      if (active >= GOAL_CLIP_MAX_PER_WEEK) {
        throw new AppError("CONFLICT", "Massimo 4 clip per settimana.", 409);
      }
      const clip = await transaction.goalClip.create({
        data: {
          weekKey,
          publicId: input.publicId,
          version: input.version,
          secureUrl: input.secureUrl,
          posterUrl: cloudinaryPosterUrl(config.cloudName, input.publicId),
          bytes: input.bytes,
          durationSeconds: input.durationSeconds,
          format,
          title: input.title?.trim() || null,
          description: input.description?.trim() || null,
          matchId: input.matchId || null,
          teamId: input.teamId || null,
          status: "PENDING",
          uploadedById: input.actorId,
        },
        select: { id: true, weekKey: true, status: true },
      });
      await writeAuditLog(
        {
          actorId: input.actorId,
          action: "CREATE",
          entityType: "GoalClip",
          entityId: clip.id,
          metadata: { weekKey, publicId: input.publicId },
        },
        transaction,
      );
      return clip;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("CONFLICT", "Clip già registrata.", 409);
    }
    throw error;
  }
}

export async function approveGoalClip(input: {
  actorId: string;
  clipId: string;
  consentAttested: boolean;
  now?: Date;
}) {
  if (!input.consentAttested) {
    throw new AppError("BAD_REQUEST", "Serve la spunta sulla liberatoria.", 400);
  }
  const now = input.now ?? new Date();
  return prisma.$transaction(async (transaction) => {
    await assertGoalClipRateLimit(transaction, input.actorId, now);
    const clip = await transaction.goalClip.findUnique({
      where: { id: input.clipId },
      select: { id: true, status: true, weekKey: true },
    });
    if (!clip || clip.status === "REMOVED") {
      throw new AppError("NOT_FOUND", "Clip non trovata.", 404);
    }
    if (clip.status === "APPROVED") {
      return { id: clip.id, status: clip.status };
    }
    await transaction.goalClip.update({
      where: { id: clip.id },
      data: {
        status: "APPROVED",
        consentAttestedAt: now,
        approvedById: input.actorId,
      },
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "PUBLISH",
        entityType: "GoalClip",
        entityId: clip.id,
        metadata: { weekKey: clip.weekKey, consentAttested: true },
      },
      transaction,
    );
    return { id: clip.id, status: "APPROVED" as const };
  });
}

export async function removeGoalClip(input: { actorId: string; clipId: string; now?: Date }) {
  const now = input.now ?? new Date();
  const clip = await prisma.goalClip.findUnique({
    where: { id: input.clipId },
    select: { id: true, status: true, weekKey: true, publicId: true },
  });
  if (!clip) {
    throw new AppError("NOT_FOUND", "Clip non trovata.", 404);
  }
  const round = await prisma.goalClipRound.findUnique({
    where: { weekKey: clip.weekKey },
    select: { winnerClipId: true, status: true },
  });
  if (round?.winnerClipId === clip.id) {
    throw new AppError("CONFLICT", "Non puoi rimuovere la clip vincitrice.", 409);
  }
  await prisma.$transaction(async (transaction) => {
    await assertGoalClipRateLimit(transaction, input.actorId, now);
    if (clip.status !== "REMOVED") {
      await transaction.goalClip.update({
        where: { id: clip.id },
        data: { status: "REMOVED" },
      });
    }
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "DELETE",
        entityType: "GoalClip",
        entityId: clip.id,
        metadata: { weekKey: clip.weekKey, publicId: clip.publicId },
      },
      transaction,
    );
  });
  const destroyed = await destroyGoalClipAsset(clip.publicId);
  return { id: clip.id, status: "REMOVED" as const, destroyed };
}

export async function setGoalClipVoting(input: {
  actorId: string;
  weekKey: string;
  open: boolean;
  now?: Date;
}) {
  const weekKey = parseWeekKey(input.weekKey);
  const now = input.now ?? new Date();
  await prisma.$transaction(async (transaction) => {
    await assertGoalClipRateLimit(transaction, input.actorId, now);
  });
  await ensureRound(weekKey);
  if (input.open) {
    return reopenGoalClipRound({ actorId: input.actorId, weekKey, now });
  }
  return closeGoalClipRound({ weekKey, now, actorId: input.actorId });
}

async function reopenGoalClipRound(input: { actorId: string; weekKey: string; now: Date }) {
  const round = await prisma.goalClipRound.findUnique({
    where: { weekKey: input.weekKey },
    select: { id: true, status: true, closesAt: true, winnerClipId: true },
  });
  if (!round) {
    throw new AppError("NOT_FOUND", "Turno clip non trovato.", 404);
  }
  if (round.status === "OPEN") {
    return { weekKey: input.weekKey, status: "OPEN" as const };
  }
  if (input.now >= round.closesAt) {
    throw new AppError("CONFLICT", "La finestra di voto è scaduta.", 409);
  }
  const remaining = await prisma.goalClip.count({
    where: { weekKey: input.weekKey, status: "APPROVED" },
  });
  if (remaining < 2) {
    throw new AppError("CONFLICT", "Non si può riaprire: restano poche clip.", 409);
  }
  await prisma.goalClipRound.update({
    where: { weekKey: input.weekKey },
    data: { status: "OPEN", winnerClipId: null, closedAt: null },
  });
  await writeAuditLog({
    actorId: input.actorId,
    action: "UPDATE",
    entityType: "GoalClipRound",
    entityId: round.id,
    metadata: { weekKey: input.weekKey, voting: "open" },
  });
  return { weekKey: input.weekKey, status: "OPEN" as const };
}

export async function closeGoalClipRound(input: { weekKey: string; now: Date; actorId?: string | null }) {
  const round = await prisma.goalClipRound.findUnique({
    where: { weekKey: input.weekKey },
    select: { id: true, status: true, winnerClipId: true },
  });
  if (!round) return { weekKey: input.weekKey, closed: false as const, winnerClipId: null };

  if (round.status === "OPEN") {
    const clips = await prisma.goalClip.findMany({
      where: { weekKey: input.weekKey, status: "APPROVED" },
      select: { id: true, createdAt: true, _count: { select: { votes: true } } },
    });
    const winner = pickGoalClipWinner(
      clips.map((clip) => ({ id: clip.id, createdAt: clip.createdAt, votes: clip._count.votes })),
    );
    const updated = await prisma.goalClipRound.updateMany({
      where: { weekKey: input.weekKey, status: "OPEN" },
      data: { status: "CLOSED", winnerClipId: winner?.id ?? null, closedAt: input.now },
    });
    if (updated.count > 0) {
      await writeAuditLog({
        actorId: input.actorId ?? undefined,
        action: "UPDATE",
        entityType: "GoalClipRound",
        entityId: round.id,
        metadata: { weekKey: input.weekKey, voting: "close", winnerClipId: winner?.id ?? null },
      });
    }
  }

  const closed = await prisma.goalClipRound.findUnique({
    where: { weekKey: input.weekKey },
    select: { winnerClipId: true, status: true },
  });
  if (closed?.status === "CLOSED") {
    await destroyLosingClips(input.weekKey, closed.winnerClipId);
  }
  return {
    weekKey: input.weekKey,
    closed: true as const,
    winnerClipId: closed?.winnerClipId ?? null,
  };
}

async function destroyLosingClips(weekKey: string, winnerClipId: string | null) {
  const losers = await prisma.goalClip.findMany({
    where: {
      weekKey,
      status: { not: "REMOVED" },
      ...(winnerClipId ? { id: { not: winnerClipId } } : {}),
    },
    select: { id: true, publicId: true },
  });
  for (const clip of losers) {
    const destroyed = await destroyGoalClipAsset(clip.publicId);
    await prisma.goalClip.updateMany({
      where: { id: clip.id, status: { not: "REMOVED" } },
      data: { status: "REMOVED" },
    });
    await writeAuditLog({
      action: "DELETE",
      entityType: "GoalClip",
      entityId: clip.id,
      metadata: { weekKey, publicId: clip.publicId, reason: "non-winner", destroyed },
    });
  }
}

async function destroyGoalClipAsset(publicId: string) {
  const config = requireCloudinaryUploadConfig();
  if (!config) return false;
  const result = await destroyCloudinaryVideo({ ...config, publicId });
  return result.ok;
}

export async function closeDueGoalClipRounds(now = new Date()) {
  const due = await prisma.goalClipRound.findMany({
    where: { status: "OPEN", closesAt: { lte: now } },
    select: { weekKey: true },
    take: 20,
  });
  let closed = 0;
  for (const round of due) {
    const result = await closeGoalClipRound({ weekKey: round.weekKey, now });
    if (result.closed) closed += 1;
  }
  const leftovers = await prisma.goalClipRound.findMany({
    where: { status: "CLOSED" },
    select: { weekKey: true, winnerClipId: true },
    take: 20,
  });
  let destroyed = 0;
  for (const round of leftovers) {
    const remaining = await prisma.goalClip.count({
      where: {
        weekKey: round.weekKey,
        status: { not: "REMOVED" },
        ...(round.winnerClipId ? { id: { not: round.winnerClipId } } : {}),
      },
    });
    if (remaining === 0) continue;
    await destroyLosingClips(round.weekKey, round.winnerClipId);
    destroyed += remaining;
  }
  return { closed, destroyed };
}

export type GoalClipFanView = {
  weekKey: string;
  weekLabel: string;
  status: "OPEN" | "CLOSED" | "UPCOMING";
  opensAt: string;
  closesAt: string;
  winnerClipId: string | null;
  votedClipId: string | null;
  emailVerified: boolean;
  totalVotes: number;
  clips: Array<{
    id: string;
    title: string | null;
    description: string | null;
    secureUrl: string;
    posterUrl: string | null;
    votes: number;
    percent: number;
    isWinner: boolean;
  }>;
};

export async function getGoalClipsFanView(input: {
  userId: string;
  emailVerified: boolean;
  weekKey?: string;
  now?: Date;
}): Promise<GoalClipFanView | null> {
  if (!goalClipsFanEnabled()) return null;
  const now = input.now ?? new Date();
  const weekKey = input.weekKey ?? previousRomeWeekKey(now);
  const { opensAt, closesAt } = goalClipVoteWindow(weekKey);
  const round = await prisma.goalClipRound.findUnique({
    where: { weekKey },
    select: { status: true, winnerClipId: true, opensAt: true, closesAt: true },
  });
  const clips = await prisma.goalClip.findMany({
    where: { weekKey, status: "APPROVED" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      secureUrl: true,
      posterUrl: true,
    },
  });
  if (clips.length === 0) return null;

  const votes = await prisma.goalClipVote.findMany({
    where: { weekKey },
    select: { userId: true, clipId: true },
  });
  const counts = new Map<string, number>();
  for (const vote of votes) {
    counts.set(vote.clipId, (counts.get(vote.clipId) ?? 0) + 1);
  }
  const totalVotes = votes.length;
  const closed = round?.status === "CLOSED";
  const within = now >= (round?.opensAt ?? opensAt) && now < (round?.closesAt ?? closesAt);
  const status = closed ? "CLOSED" : within ? "OPEN" : "UPCOMING";
  const winnerClipId = round?.winnerClipId ?? null;

  return {
    weekKey,
    weekLabel: formatRomeWeekRange(weekKey),
    status,
    opensAt: (round?.opensAt ?? opensAt).toISOString(),
    closesAt: (round?.closesAt ?? closesAt).toISOString(),
    winnerClipId,
    votedClipId: votes.find((vote) => vote.userId === input.userId)?.clipId ?? null,
    emailVerified: input.emailVerified,
    totalVotes,
    clips: clips.map((clip) => {
      const voteCount = counts.get(clip.id) ?? 0;
      return {
        id: clip.id,
        title: clip.title,
        description: clip.description,
        secureUrl: clip.secureUrl,
        posterUrl: clip.posterUrl,
        votes: voteCount,
        percent: totalVotes === 0 ? 0 : Math.round((voteCount / totalVotes) * 100),
        isWinner: winnerClipId === clip.id,
      };
    }),
  };
}
