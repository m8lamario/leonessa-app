import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export const WEEKLY_PLAYER_BADGE_SLUG = "weekly-player";
export const MVP_MATCH_BADGE_SLUG = "mvp-match";

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function ensureFanBadge(
  slug: typeof WEEKLY_PLAYER_BADGE_SLUG | typeof MVP_MATCH_BADGE_SLUG,
  client: DbClient = prisma,
) {
  const defaults =
    slug === WEEKLY_PLAYER_BADGE_SLUG
      ? {
          name: "Giocatore della settimana",
          description: "Hai vinto il voto dei tifosi per una settimana della Leonessa Cup.",
        }
      : {
          name: "MVP della partita",
          description: "I tifosi ti hanno eletto MVP di una partita della Leonessa Cup.",
        };
  return client.badge.upsert({
    where: { slug },
    update: { deletedAt: null, active: true },
    create: {
      slug,
      name: defaults.name,
      description: defaults.description,
      active: true,
    },
    select: { id: true, slug: true },
  });
}

export async function awardFanBadgeIfUser(
  input: {
    userId: string | null | undefined;
    slug: typeof WEEKLY_PLAYER_BADGE_SLUG | typeof MVP_MATCH_BADGE_SLUG;
  },
  client: DbClient = prisma,
) {
  if (!input.userId) return { awarded: false as const };
  const badge = await ensureFanBadge(input.slug, client);
  await client.userBadge.upsert({
    where: { userId_badgeId: { userId: input.userId, badgeId: badge.id } },
    update: {},
    create: { userId: input.userId, badgeId: badge.id },
  });
  return { awarded: true as const, badgeId: badge.id };
}
