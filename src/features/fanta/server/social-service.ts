import "server-only";

import { officialMatchEventsWhere } from "@/features/matches/lib/official-events";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { findLatestFantasyMatchday } from "@/features/lcs/server/matchday-resolve";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { ACHIEVEMENTS, type AchievementCode } from "../achievements";

export const ACTIVITY_TYPES = {
  rankingUp: "ranking_up",
  playerBought: "player_bought",
  bigPoints: "big_points",
  captainChange: "captain_change",
  bestBuy: "best_buy",
  achievement: "achievement",
} as const;

export type ActivityDto = {
  id: string;
  type: string;
  title: string;
  description: string | null;
  createdAt: string;
  icon: string;
};

export type AchievementDto = {
  code: string;
  icon: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt: string | null;
};

export type TopPerformerDto = {
  name: string;
  points: number;
};

export type MvpDto = {
  name: string;
  school: string;
  points: number;
};

export type RivalDto = {
  userId: string;
  teamName: string;
  userName: string;
  points: number;
  delta: number;
};

export type HallOfFameDto = {
  bestMatchday: { teamName: string; points: number } | null;
  topGoals: { playerName: string; goals: number } | null;
  biggestGrowth: { playerName: string; growth: number } | null;
  topWins: { userName: string; points: number } | null;
};

export type WeeklyDuelDto = {
  opponent: string;
  myPoints: number;
  rivalPoints: number;
} | null;

export type SocialDashboardDto = {
  activity: ActivityDto[];
  topPerformers: TopPerformerDto[];
  mvp: MvpDto | null;
  rival: RivalDto | null;
  achievements: AchievementDto[];
  weeklyDuel: WeeklyDuelDto;
  hallOfFame: HallOfFameDto;
  topScorers: Array<{ name: string; goals: number }>;
  bestBuyers: Array<{ name: string; value: number }>;
};

const ACTIVITY_ICONS: Record<string, string> = {
  ranking_up: "flame",
  player_bought: "trending-up",
  big_points: "goal",
  captain_change: "crown",
  best_buy: "gem",
  achievement: "award",
};

function iconFor(type: string) {
  return ACTIVITY_ICONS[type] ?? "megaphone";
}

function fullName(name: string | null, surname: string | null) {
  return [name, surname].filter(Boolean).join(" ") || "Giocatore";
}

export async function getSocialDashboard(userId: string): Promise<SocialDashboardDto> {
  const myTeam = await prisma.fantasyTeam.findUnique({
    where: { userId },
    include: {
      user: { select: { name: true, surname: true } },
      scores: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  const latestMatchday = await findLatestFantasyMatchday();

  const [activityRows, topScores, achievements] = await Promise.all([
    prisma.fantasyActivity.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.fantasyScore.findMany({
      orderBy: { points: "desc" },
      take: 3,
      include: { fantasyTeam: { select: { name: true } } },
    }),
    getAchievements(userId),
  ]);

  const mvp = latestMatchday ? await findMvp(latestMatchday) : null;
  const rival = myTeam ? await findRival(myTeam.id, myTeam.userId) : null;
  const weeklyDuel = myTeam && rival ? await findWeeklyDuel(myTeam.id, rival.userId) : null;
  const [hallOfFame, topScorers, bestBuyers] = await Promise.all([
    buildHallOfFame(),
    buildTopScorers(),
    buildBestBuyers(),
  ]);

  return {
    activity: activityRows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      description: row.description,
      createdAt: row.createdAt.toISOString(),
      icon: iconFor(row.type),
    })),
    topPerformers: topScores.map((row) => ({
      name: row.fantasyTeam.name,
      points: row.points,
    })),
    mvp,
    rival,
    achievements,
    weeklyDuel,
    hallOfFame,
    topScorers,
    bestBuyers,
  };
}

async function findMvp(matchday: { id: string }): Promise<MvpDto | null> {
  const topScore = await prisma.fantasyScore.findFirst({
    where: { matchdayId: matchday.id },
    orderBy: { points: "desc" },
    include: { fantasyTeam: { select: { players: { select: { playerId: true } } } } },
  });
  if (!topScore) return null;

  const playerIds = topScore.fantasyTeam.players.map((player) => player.playerId);
  const events = await prisma.matchEvent.findMany({
    where: { playerId: { in: playerIds }, ...officialMatchEventsWhere() },
    select: { playerId: true, type: true },
  });
  const pointsByPlayer = new Map<string, number>();
  for (const event of events) {
    if (!event.playerId) continue;
    const delta = EVENT_POINTS[event.type] ?? 0;
    pointsByPlayer.set(event.playerId, (pointsByPlayer.get(event.playerId) ?? 0) + delta);
  }

  let bestPlayerId = "";
  let best = -Infinity;
  for (const [playerId, points] of pointsByPlayer) {
    if (points > best) {
      best = points;
      bestPlayerId = playerId;
    }
  }
  if (!bestPlayerId) return null;

  const player = await prisma.teamMember.findFirst({
    where: { id: bestPlayerId },
    select: {
      firstName: true,
      lastName: true,
      jerseyNumber: true,
      user: { select: { name: true, surname: true } },
      team: { select: { school: { select: { shortName: true, name: true } } } },
      ...LCS_IDENTITY_SELECT,
    },
  });
  if (!player) return null;

  return {
    name: teamMemberDisplayName(player),
    school: player.team.school.shortName,
    points: best,
  };
}

async function findRival(myTeamId: string, myUserId: string): Promise<RivalDto | null> {
  const teams = await prisma.fantasyTeam.findMany({
    orderBy: [{ totalPoints: "desc" }, { createdAt: "asc" }],
    include: { user: { select: { name: true, surname: true } } },
  });
  const myIndex = teams.findIndex((team) => team.id === myTeamId);
  if (myIndex < 0) return null;

  let rivalIndex = -1;
  if (myIndex > 0 && teams[myIndex - 1].userId !== myUserId) {
    rivalIndex = myIndex - 1;
  } else if (myIndex < teams.length - 1 && teams[myIndex + 1].userId !== myUserId) {
    rivalIndex = myIndex + 1;
  }
  if (rivalIndex < 0) return null;

  const rival = teams[rivalIndex];
  return {
    userId: rival.userId,
    teamName: rival.name,
    userName: fullName(rival.user.name, rival.user.surname),
    points: rival.totalPoints,
    delta: teams[myIndex].totalPoints - rival.totalPoints,
  };
}

async function findWeeklyDuel(myTeamId: string, rivalUserId: string): Promise<WeeklyDuelDto> {
  const matchday = await findLatestFantasyMatchday();
  if (!matchday) return null;

  const rivalTeam = await prisma.fantasyTeam.findUnique({ where: { userId: rivalUserId } });
  if (!rivalTeam) return null;

  const [myScore, rivalScore] = await Promise.all([
    prisma.fantasyScore.findUnique({
      where: { fantasyTeamId_matchdayId: { fantasyTeamId: myTeamId, matchdayId: matchday.id } },
    }),
    prisma.fantasyScore.findUnique({
      where: {
        fantasyTeamId_matchdayId: { fantasyTeamId: rivalTeam.id, matchdayId: matchday.id },
      },
    }),
  ]);

  return {
    opponent: rivalTeam.name,
    myPoints: myScore?.points ?? 0,
    rivalPoints: rivalScore?.points ?? 0,
  };
}

async function getAchievements(userId: string): Promise<AchievementDto[]> {
  const unlockedRows = await prisma.fantasyAchievement.findMany({
    where: { userId },
    select: { code: true, unlockedAt: true },
  });
  const unlocked = new Map(unlockedRows.map((row) => [row.code, row.unlockedAt]));

  return Object.values(ACHIEVEMENTS).map((achievement) => ({
    code: achievement.code,
    icon: achievement.icon,
    title: achievement.title,
    description: achievement.description,
    unlocked: unlocked.has(achievement.code),
    unlockedAt: unlocked.get(achievement.code)?.toISOString() ?? null,
  }));
}

async function evaluateOwnerAchievements(userId: string) {
  const team = await prisma.fantasyTeam.findUnique({
    where: { userId },
    select: { id: true, totalPoints: true },
  });
  if (!team) return;

  const higherTeams = await prisma.fantasyTeam.count({
    where: { totalPoints: { gt: team.totalPoints } },
  });
  if (higherTeams === 0) await grantAchievement(userId, "KING");
  if (higherTeams < 3) await grantAchievement(userId, "COMPETITIVE");
  if (higherTeams < 10) await grantAchievement(userId, "TOP10");

  const ownedPlayers = await prisma.fantasyTeamPlayer.findMany({
    where: { fantasyTeamId: team.id },
    select: { playerId: true },
  });
  if (ownedPlayers.length === 0) return;

  const playerIds = ownedPlayers.map((player) => player.playerId);
  const goals = await prisma.fantasyPlayerStat.count({
    where: { playerId: { in: playerIds }, goals: { gt: 0 } },
  });
  if (goals > 0) await grantAchievement(userId, "TALENT_SCOUT");

  const growth = await prisma.fantasyPlayerValueHistory.findFirst({
    where: { playerId: { in: playerIds } },
    orderBy: { newValue: "desc" },
  });
  if (growth && growth.newValue - growth.oldValue >= 20) await grantAchievement(userId, "TRADER");
}

async function recordMatchdayHighlights() {
  const latestMatchday = await findLatestFantasyMatchday();
  const mvp = latestMatchday ? await findMvp(latestMatchday) : null;
  if (mvp) await recordIfMissing("MATCHDAY_MVP", `MVP della giornata: ${mvp.name}`);
  const bestBuyers = await buildBestBuyers();
  if (bestBuyers[0]) {
    await recordIfMissing(
      "PLAYER_MOST_SELECTED",
      `Giocatore più acquistato: ${bestBuyers[0].name}`,
    );
  }
}

async function runAchievementSideEffect(label: string, work: () => Promise<void>) {
  try {
    await work();
  } catch (error) {
    logger.error(
      { label, err: error instanceof Error ? error.message : "unknown" },
      "Fantasy achievement side effect failed",
    );
  }
}

export async function evaluateOwnerAchievementsSafely(userId: string) {
  await runAchievementSideEffect("owner-achievements", () => evaluateOwnerAchievements(userId));
}

export async function recordMatchdayHighlightsSafely() {
  await runAchievementSideEffect("matchday-highlights", () => recordMatchdayHighlights());
}

export async function evaluateScoringAchievementsSafely(userIds: string[]) {
  const unique = [...new Set(userIds)];
  await Promise.all(unique.map((userId) => evaluateOwnerAchievementsSafely(userId)));
  await recordMatchdayHighlightsSafely();
}

export async function grantAchievement(userId: string, code: AchievementCode) {
  await prisma.fantasyAchievement.upsert({
    where: { userId_code: { userId, code } },
    create: { userId, code },
    update: {},
  });
}

export async function recordActivity(input: { type: string; title: string; description?: string }) {
  await prisma.fantasyActivity.create({
    data: { type: input.type, title: input.title, description: input.description },
  });
}

async function recordIfMissing(type: string, title: string) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const exists = await prisma.fantasyActivity.findFirst({
    where: { type, title, createdAt: { gte: since } },
    select: { id: true },
  });
  if (!exists) await recordActivity({ type, title });
}

async function buildHallOfFame(): Promise<HallOfFameDto> {
  const [bestMatchday, topGoals, valueHistory] = await Promise.all([
    prisma.fantasyScore.findFirst({
      orderBy: { points: "desc" },
      include: { fantasyTeam: { select: { name: true } } },
    }),
    prisma.fantasyPlayerStat.findFirst({
      orderBy: { goals: "desc" },
      include: {
      player: {
        select: {
          firstName: true,
          lastName: true,
          jerseyNumber: true,
          user: { select: { name: true, surname: true } },
          ...LCS_IDENTITY_SELECT,
        },
      },
    },
    }),
    prisma.fantasyPlayerValueHistory.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
      include: {
      player: {
        select: {
          firstName: true,
          lastName: true,
          jerseyNumber: true,
          user: { select: { name: true, surname: true } },
          ...LCS_IDENTITY_SELECT,
        },
      },
    },
    }),
  ]);

  const growthMap = new Map<string, { name: string; min: number; max: number }>();
  for (const history of valueHistory) {
    const name = teamMemberDisplayName(history.player);
    const current = growthMap.get(history.playerId) ?? {
      name,
      min: history.oldValue,
      max: history.newValue,
    };
    current.min = Math.min(current.min, history.oldValue);
    current.max = Math.max(current.max, history.newValue);
    growthMap.set(history.playerId, current);
  }
  let biggestGrowth: HallOfFameDto["biggestGrowth"] = null;
  for (const [, value] of growthMap) {
    const growth = value.max - value.min;
    if (!biggestGrowth || growth > biggestGrowth.growth) {
      biggestGrowth = { playerName: value.name, growth };
    }
  }

  const topWins = await prisma.fantasyTeam.findFirst({
    orderBy: { totalPoints: "desc" },
    include: { user: { select: { name: true, surname: true } } },
  });

  return {
    bestMatchday: bestMatchday
      ? { teamName: bestMatchday.fantasyTeam.name, points: bestMatchday.points }
      : null,
    topGoals: topGoals
      ? {
          playerName: teamMemberDisplayName(topGoals.player),
          goals: topGoals.goals,
        }
      : null,
    biggestGrowth: biggestGrowth,
    topWins: topWins
      ? { userName: fullName(topWins.user.name, topWins.user.surname), points: topWins.totalPoints }
      : null,
  };
}

async function buildTopScorers() {
  const rows = await prisma.fantasyPlayerStat.findMany({
    orderBy: { goals: "desc" },
    take: 3,
    include: {
      player: {
        select: {
          firstName: true,
          lastName: true,
          jerseyNumber: true,
          user: { select: { name: true, surname: true } },
          ...LCS_IDENTITY_SELECT,
        },
      },
    },
  });
  return rows.map((row) => ({
    name: teamMemberDisplayName(row.player),
    goals: row.goals,
  }));
}

async function buildBestBuyers() {
  const players = await prisma.teamMember.findMany({
    where: { role: "PLAYER", leftAt: null },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      jerseyNumber: true,
      user: { select: { name: true, surname: true } },
    },
  });
  const result = await Promise.all(
    players.map(async (player) => ({
      name: teamMemberDisplayName(player),
      count: await prisma.fantasyTeamPlayer.count({ where: { playerId: player.id } }),
    })),
  );
  return result
    .map((row) => ({ name: row.name, value: row.count }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
}

const EVENT_POINTS: Record<string, number> = {
  GOAL: 100,
  ASSIST: 50,
  YELLOW_CARD: -20,
  RED_CARD: -50,
  OWN_GOAL: -70,
};
