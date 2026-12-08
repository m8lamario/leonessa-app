import "server-only";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { assertSandboxEnabled } from "@/lib/sandbox";
import {
  evaluateOwnerAchievementsSafely,
  grantAchievement,
} from "@/features/fanta/server/social-service";
import { processMatch } from "@/features/fanta/server/scoring-sync";
import { ACHIEVEMENTS } from "@/features/fanta/achievements";
import { AppError } from "@/utils/errors";
import {
  SANDBOX_SLUG,
  assertSandboxUser,
  recordSandboxActivity,
  requireSandboxCompetition,
  sandboxActivityTitleWhere,
  sandboxNewsWhere,
  sandboxUserEmailWhere,
} from "./sandbox-scope";

export function seededRandom(seed: number) {
  let t = seed;
  return () => {
    t = (t * 1103515245 + 12345) & 0x7fffffff;
    return t / 0x7fffffff;
  };
}

export async function simulateMatchday() {
  assertSandboxEnabled();
  const competition = await requireSandboxCompetition();

  const teams = await prisma.team.findMany({
    where: { competitionId: competition.id, deletedAt: null },
  });
  if (teams.length < 2) {
    throw new AppError("BAD_REQUEST", "Not enough sandbox teams.", 400);
  }

  const random = seededRandom(Date.now() % 99991);
  const rounds = Math.min(2, teams.length - 1);
  let goals = 0;
  const assists = 0;
  let yellows = 0;
  const createdMatchIds: string[] = [];

  for (let i = 0; i < rounds; i++) {
    const home = teams[i];
    const away = teams[i + 1] ?? teams[0];
    if (home.id === away.id) continue;

    const homeScore = Math.floor(random() * 4);
    const awayScore = Math.floor(random() * 3);
    const match = await prisma.match.create({
      data: {
        competitionId: competition.id,
        homeTeamId: home.id,
        awayTeamId: away.id,
        startAt: new Date(),
        status: "FINISHED",
        homeScore,
        awayScore,
      },
    });
    createdMatchIds.push(match.id);

    const players = await prisma.teamMember.findMany({
      where: { teamId: { in: [home.id, away.id] }, role: "PLAYER", leftAt: null },
      select: { id: true },
    });
    if (players.length === 0) continue;

    const eventCount = homeScore + awayScore + (homeScore + awayScore === 0 ? 1 : 0);
    for (let e = 0; e < eventCount; e++) {
      const player = players[Math.floor(random() * players.length)];
      let type: "GOAL" | "YELLOW_CARD" = "GOAL";
      if (e === eventCount - 1 && homeScore + awayScore === 0) {
        type = "YELLOW_CARD";
        yellows += 1;
      } else {
        goals += 1;
      }
      await prisma.matchEvent.create({
        data: { matchId: match.id, type, minute: 15 + e * 12, playerId: player.id },
      });
    }
  }

  await scoreSandboxMatches(createdMatchIds);

  await recordSandboxActivity({
    type: "big_points",
    title: `Giornata simulata completata: ${rounds} partite, ${goals} gol, ${yellows} ammonizioni`,
  });

  logger.info({ rounds, goals, assists, yellows }, "[SIMULATION] Matchday generated");
  return { rounds, goals, assists, yellows };
}

/** Persist newly simulated matches through the shared production scoring engine. */
async function scoreSandboxMatches(matchIds: string[]) {
  for (const matchId of matchIds) {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: { events: true },
    });
    if (!match || match.status !== "FINISHED") continue;

    try {
      const result = await prisma.$transaction(
        (transaction) => processMatch(transaction, match, { dataset: "sandbox" }),
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
      await Promise.all(
        result.affectedUserIds.map((userId) => evaluateOwnerAchievementsSafely(userId)),
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        continue;
      }
      throw error;
    }
  }
}

export async function simulateMarket() {
  assertSandboxEnabled();
  const random = seededRandom(Date.now() % 88883);
  const players = await prisma.teamMember.findMany({
    where: {
      role: "PLAYER",
      leftAt: null,
      team: { competition: { slug: SANDBOX_SLUG } },
      fantasyValue: { gt: 5, lt: 150 },
    },
    take: 40,
    select: { id: true, fantasyValue: true },
  });

  let updated = 0;
  for (const player of players) {
    const delta = random() > 0.5 ? 1 + Math.floor(random() * 4) : -(1 + Math.floor(random() * 3));
    const newValue = Math.max(5, Math.min(150, player.fantasyValue + delta));
    if (newValue === player.fantasyValue) continue;
    await prisma.teamMember.update({ where: { id: player.id }, data: { fantasyValue: newValue } });
    await prisma.fantasyPlayerValueHistory.create({
      data: {
        playerId: player.id,
        oldValue: player.fantasyValue,
        newValue,
        reason: "Simulazione mercato",
      },
    });
    updated += 1;
  }

  await recordSandboxActivity({
    type: "player_bought",
    title: `Mercato simulato: ${updated} giocatori hanno cambiato valore`,
  });

  logger.info({ updated }, "[SIMULATION] Market generated");
  return { updated };
}

export async function simulateNotification(userId?: string) {
  assertSandboxEnabled();
  const types = ["SYSTEM", "COMPETITION", "MATCH", "STAFF", "GAMIFICATION"] as const;
  const type = types[Math.floor(Math.random() * types.length)] as
    "SYSTEM" | "COMPETITION" | "MATCH" | "STAFF" | "GAMIFICATION";

  if (userId) {
    await assertSandboxUser(userId);
  }

  const recipients = userId
    ? [{ id: userId }]
    : await prisma.user.findMany({
        where: sandboxUserEmailWhere(),
        select: { id: true },
      });

  let created = 0;
  for (const user of recipients) {
    await prisma.notification.create({
      data: {
        userId: user.id,
        type,
        title: "Notifica Sandbox",
        body: `Questa è una notifica simulata di tipo ${type}.`,
        sentAt: new Date(),
      },
    });
    created += 1;
  }

  logger.info({ type, created }, "[SIMULATION] Notification generated");
  return { type, created };
}

export async function simulateAchievement(userId?: string) {
  assertSandboxEnabled();
  const code = Object.values(ACHIEVEMENTS)[
    Math.floor(Math.random() * Object.values(ACHIEVEMENTS).length)
  ].code as keyof typeof ACHIEVEMENTS;

  if (userId) {
    await assertSandboxUser(userId);
  }

  const recipientId =
    userId ??
    (
      await prisma.user.findFirst({
        where: sandboxUserEmailWhere(),
        select: { id: true },
      })
    )?.id;

  if (!recipientId) {
    throw new AppError("NOT_FOUND", "No sandbox user to grant achievement to.", 404);
  }

  await grantAchievement(recipientId, ACHIEVEMENTS[code].code);
  await recordSandboxActivity({
    type: "achievement",
    title: `Achievement sbloccato: ${ACHIEVEMENTS[code].title}`,
  });

  logger.info({ code, recipientId }, "[SIMULATION] Achievement generated");
  return { code, recipientId };
}

export async function simulateEvent() {
  assertSandboxEnabled();
  const competition = await requireSandboxCompetition();

  await prisma.newsArticle.create({
    data: {
      competitionId: competition.id,
      title: "Aggiornamento Sandbox",
      slug: `sandbox-update-${Date.now()}`,
      excerpt: "Comunicato generato dalla sandbox.",
      content: "Contenuto simulato per verificare dashboard e feed.",
      type: "ANNOUNCEMENT" as const,
      status: "PUBLISHED" as const,
      publishedAt: new Date(),
    },
  });
  await prisma.event.create({
    data: {
      competitionId: competition.id,
      title: `Evento Sandbox ${Date.now()}`,
      startAt: new Date(),
    },
  });

  logger.info({}, "[SIMULATION] Event generated");
  return { created: 1 };
}

export async function resetSandbox() {
  assertSandboxEnabled();
  const sandboxUsers = await prisma.user.findMany({
    where: sandboxUserEmailWhere(),
    select: { id: true },
  });
  const userIds = sandboxUsers.map((user) => user.id);
  const fantasyTeams = await prisma.fantasyTeam.findMany({
    where: { userId: { in: userIds } },
    select: { id: true },
  });
  const fantasyTeamIds = fantasyTeams.map((team) => team.id);
  const players = await prisma.teamMember.findMany({
    where: { team: { competition: { slug: SANDBOX_SLUG } } },
    select: { id: true, userId: true },
  });
  const playerIds = players.map((player) => player.id);
  const playerUserIds = new Set(players.map((player) => player.userId));
  const matches = await prisma.match.findMany({
    where: { competition: { slug: SANDBOX_SLUG } },
    select: { id: true },
  });
  const matchIds = matches.map((match) => match.id);
  const referrals = await prisma.referral.findMany({
    where: {
      OR: [{ referrerId: { in: userIds } }, { referredUserId: { in: userIds } }],
    },
    select: { id: true, referrerId: true, referredUserId: true },
  });
  const sandboxUserIdSet = new Set(userIds);
  const sandboxOnlyReferrals = referrals.filter(
    (referral) =>
      sandboxUserIdSet.has(referral.referrerId) && sandboxUserIdSet.has(referral.referredUserId),
  );
  const mixedReferrals = referrals.filter(
    (referral) =>
      !sandboxUserIdSet.has(referral.referrerId) || !sandboxUserIdSet.has(referral.referredUserId),
  );
  const mixedReferralUserIds = new Set<string>();
  for (const referral of mixedReferrals) {
    if (sandboxUserIdSet.has(referral.referrerId)) mixedReferralUserIds.add(referral.referrerId);
    if (sandboxUserIdSet.has(referral.referredUserId)) {
      mixedReferralUserIds.add(referral.referredUserId);
    }
  }
  const sandboxOnlyReferralIds = sandboxOnlyReferrals.map((referral) => referral.id);

  await prisma.pointTransaction.deleteMany({
    where: { userId: { in: userIds } },
  });
  await prisma.referral.deleteMany({ where: { id: { in: sandboxOnlyReferralIds } } });
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.fantasyAchievement.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.fantasyScore.deleteMany({ where: { fantasyTeamId: { in: fantasyTeamIds } } });
  await prisma.fantasySubstitution.deleteMany({ where: { fantasyTeamId: { in: fantasyTeamIds } } });
  await prisma.fantasyTeamTransfer.deleteMany({ where: { fantasyTeamId: { in: fantasyTeamIds } } });
  await prisma.fantasyTeamPlayer.deleteMany({ where: { fantasyTeamId: { in: fantasyTeamIds } } });
  await prisma.fantasyTeam.deleteMany({ where: { id: { in: fantasyTeamIds } } });
  await prisma.fantasyPlayerValueHistory.deleteMany({ where: { playerId: { in: playerIds } } });
  await prisma.fantasyPlayerStat.deleteMany({ where: { playerId: { in: playerIds } } });
  await prisma.fantasyProcessedMatch.deleteMany({ where: { matchId: { in: matchIds } } });
  await prisma.matchEvent.deleteMany({ where: { matchId: { in: matchIds } } });
  await prisma.match.deleteMany({ where: { id: { in: matchIds } } });
  await prisma.fantasyActivity.deleteMany({ where: sandboxActivityTitleWhere() });
  await prisma.newsArticle.deleteMany({ where: sandboxNewsWhere() });
  await prisma.event.deleteMany({ where: { competition: { slug: SANDBOX_SLUG } } });
  // Keep sandbox player records and teams: real users may reference them in test scenarios.
  // Mixed referrals stay so Restrict on User does not abort the reset.
  const deletableUserIds = userIds.filter(
    (id) => !playerUserIds.has(id) && !mixedReferralUserIds.has(id),
  );
  await prisma.user.deleteMany({ where: { id: { in: deletableUserIds } } });

  logger.info({}, "[SIMULATION] Sandbox reset");
  return { reset: true };
}
