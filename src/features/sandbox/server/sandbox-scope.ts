import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

export const SANDBOX_SLUG = "leonessa-cup-sandbox";
export const SANDBOX_USER_EMAIL_PREFIX = "sandbox-";
export const SANDBOX_USER_EMAIL_SUFFIX = "@leonessacup.test";
export const SANDBOX_ACTIVITY_TITLE_PREFIX = "[leonessa-sandbox] ";

type DbClient = Prisma.TransactionClient | typeof prisma;

export function isSandboxUserEmail(email: string): boolean {
  return email.startsWith(SANDBOX_USER_EMAIL_PREFIX) && email.endsWith(SANDBOX_USER_EMAIL_SUFFIX);
}

export function sandboxUserEmailWhere(): Prisma.UserWhereInput {
  return {
    AND: [
      { email: { startsWith: SANDBOX_USER_EMAIL_PREFIX } },
      { email: { endsWith: SANDBOX_USER_EMAIL_SUFFIX } },
    ],
  };
}

export function sandboxPlayerWhere(): Prisma.TeamMemberWhereInput {
  return { team: { competition: { slug: SANDBOX_SLUG } } };
}

export function sandboxMatchWhere(): Prisma.MatchWhereInput {
  return { competition: { slug: SANDBOX_SLUG } };
}

export function sandboxNewsWhere(): Prisma.NewsArticleWhereInput {
  return {
    slug: { startsWith: "sandbox-" },
    competition: { slug: SANDBOX_SLUG },
  };
}

export function sandboxActivityTitleWhere(): Prisma.FantasyActivityWhereInput {
  return { title: { startsWith: SANDBOX_ACTIVITY_TITLE_PREFIX } };
}

export async function requireSandboxCompetition(client: DbClient = prisma) {
  const competition = await client.competition.findUnique({
    where: { slug: SANDBOX_SLUG },
    select: { id: true, name: true, slug: true },
  });
  if (!competition) {
    throw new AppError(
      "NOT_FOUND",
      "Sandbox competition not found. Run `npm run sandbox:seed` first.",
      404,
    );
  }
  return competition;
}

export async function assertSandboxUser(userId: string, client: DbClient = prisma) {
  const user = await client.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user || !isSandboxUserEmail(user.email)) {
    throw new AppError("FORBIDDEN", "Utente non appartenente al dataset Sandbox.", 403);
  }
  return user;
}

export async function assertSandboxMatch(matchId: string, client: DbClient = prisma) {
  const match = await client.match.findFirst({
    where: { id: matchId, competition: { slug: SANDBOX_SLUG }, deletedAt: null },
    select: { id: true, competitionId: true },
  });
  if (!match) {
    throw new AppError("NOT_FOUND", "Partita Sandbox non trovata.", 404);
  }
  return match;
}

export async function assertSandboxPlayer(playerId: string, client: DbClient = prisma) {
  const player = await client.teamMember.findFirst({
    where: { id: playerId, team: { competition: { slug: SANDBOX_SLUG } } },
    select: { id: true },
  });
  if (!player) {
    throw new AppError("NOT_FOUND", "Giocatore Sandbox non trovato.", 404);
  }
  return player;
}

export async function assertSandboxFantasyTeam(teamId: string, client: DbClient = prisma) {
  const team = await client.fantasyTeam.findFirst({
    where: { id: teamId, user: sandboxUserEmailWhere() },
    select: { id: true },
  });
  if (!team) {
    throw new AppError("NOT_FOUND", "Fantasy Team Sandbox non trovato.", 404);
  }
  return team;
}

export async function assertSandboxMatchEvent(eventId: string, client: DbClient = prisma) {
  const event = await client.matchEvent.findFirst({
    where: { id: eventId, match: { competition: { slug: SANDBOX_SLUG } } },
    select: { id: true, matchId: true },
  });
  if (!event) {
    throw new AppError("NOT_FOUND", "Evento Sandbox non trovato.", 404);
  }
  return event;
}

/**
 * Reuse the global FantasyMatchday row for `round` without touching timestamps.
 * A missing round is created with null startedAt/completedAt/valueUpdatedAt so
 * a pre-existing production sentinel is never updated from sandbox paths.
 */
export async function attachSandboxMatchday(
  tx: Prisma.TransactionClient,
  round: number,
): Promise<string> {
  const existing = await tx.fantasyMatchday.findUnique({
    where: { round },
    select: { id: true },
  });
  if (existing) return existing.id;
  const created = await tx.fantasyMatchday.create({
    data: { round },
  });
  return created.id;
}

export async function recordSandboxActivity(input: {
  type: string;
  title: string;
  description?: string;
}) {
  await prisma.fantasyActivity.create({
    data: {
      type: input.type,
      title: `${SANDBOX_ACTIVITY_TITLE_PREFIX}${input.title}`,
      description: input.description,
    },
  });
}
