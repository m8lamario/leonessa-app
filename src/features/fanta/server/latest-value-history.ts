import "server-only";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

type LatestOldValueRow = {
  playerId: string;
  oldValue: number | bigint;
};

export async function getLatestValueHistoryOldValues(
  playerIds: string[],
): Promise<Map<string, number>> {
  if (playerIds.length === 0) {
    return new Map();
  }

  const rows = await prisma.$queryRaw<LatestOldValueRow[]>`
    SELECT p.id AS "playerId", h."oldValue"
    FROM "TeamMember" p
    JOIN LATERAL (
      SELECT "oldValue"
      FROM "FantasyPlayerValueHistory" h
      WHERE h."playerId" = p.id
      ORDER BY h."createdAt" DESC, h.id DESC
      LIMIT 1
    ) h ON true
    WHERE p.id IN (${Prisma.join(playerIds)})
  `;

  return new Map(rows.map((row) => [row.playerId, Number(row.oldValue)]));
}
