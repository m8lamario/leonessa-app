import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const VENUE = "DEV-FAN";
const EMAIL_SUFFIX = "@leonessa.local";
const CUP_SLUG = "leonessa-cup";

const NAMES = [
  ["Greta", "Longhi"],
  ["Nina", "Ferri"],
  ["Livia", "Rota"],
  ["Chiara", "Bosio"],
  ["Marta", "Lanzi"],
  ["Elisa", "Togni"],
  ["Sara", "Pedretti"],
  ["Giulia", "Maifredi"],
  ["Alice", "Cominelli"],
  ["Sofia", "Gheza"],
  ["Irene", "Salvi"],
  ["Noemi", "Cadei"],
  ["Vittoria", "Mombelli"],
  ["Francesca", "Zanotti"],
  ["Beatrice", "Loda"],
  ["Agnese", "Gatti"],
  ["Emma", "Pezzoni"],
  ["Bianca", "Ducoli"],
  ["Olivia", "Bertoletti"],
  ["Matilde", "Codenotti"],
];

const ROLES = ["PORTIERE", "DIFENSORE", "DIFENSORE", "ATTACCANTE", "ATTACCANTE"];

function applyEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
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

function assertLocalDev() {
  const node = (process.env.NODE_ENV ?? "").trim().toLowerCase();
  if (node === "production") {
    throw new Error("Rifiuto: NODE_ENV=production.");
  }
  const url = process.env.DATABASE_URL ?? "";
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    throw new Error("Rifiuto: DATABASE_URL non valido.");
  }
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error("Rifiuto: DATABASE_URL deve essere localhost o 127.0.0.1.");
  }
}

const ROME_TIME_ZONE = "Europe/Rome";

function romeDateParts(date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ROME_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
  };
}

function romeLocalToUtc(year, month, day, hour = 0, minute = 0) {
  for (const offsetHours of [1, 2]) {
    const utc = new Date(Date.UTC(year, month - 1, day, hour - offsetHours, minute, 0, 0));
    const local = romeDateParts(utc);
    if (
      local.year === year &&
      local.month === month &&
      local.day === day &&
      local.hour === hour &&
      local.minute === minute
    ) {
      return utc;
    }
  }
  return new Date(Date.UTC(year, month - 1, day, hour - 2, minute, 0, 0));
}

function addCalendarDays(year, month, day, delta) {
  const utc = new Date(Date.UTC(year, month - 1, day + delta));
  return { year: utc.getUTCFullYear(), month: utc.getUTCMonth() + 1, day: utc.getUTCDate() };
}

function romeWeekdayMonday0(date) {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: ROME_TIME_ZONE,
    weekday: "short",
  }).format(date);
  const map = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  return map[weekday] ?? 0;
}

function isoWeekKeyFromMonday(year, month, day) {
  const thursday = addCalendarDays(year, month, day, 3);
  const isoYear = thursday.year;
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(Date.UTC(isoYear, 0, 4 - jan4Day + 1));
  const monday = Date.UTC(year, month - 1, day);
  const week = Math.round((monday - mondayWeek1.getTime()) / 604_800_000) + 1;
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

function mondayYmdOfRomeWeek(date) {
  const parts = romeDateParts(date);
  const mondayOffset = romeWeekdayMonday0(date);
  return addCalendarDays(parts.year, parts.month, parts.day, -mondayOffset);
}

function romeWeekKey(now) {
  const monday = mondayYmdOfRomeWeek(now);
  return isoWeekKeyFromMonday(monday.year, monday.month, monday.day);
}

function romeWeekBounds(weekKey) {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) throw new TypeError("weekKey deve essere YYYY-Www.");
  const isoYear = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(Date.UTC(isoYear, 0, 4 - jan4Day + 1));
  const monday = new Date(mondayWeek1.getTime() + (week - 1) * 604_800_000);
  const year = monday.getUTCFullYear();
  const month = monday.getUTCMonth() + 1;
  const day = monday.getUTCDate();
  const start = romeLocalToUtc(year, month, day, 0, 0);
  const next = addCalendarDays(year, month, day, 7);
  const end = romeLocalToUtc(next.year, next.month, next.day, 0, 0);
  return { start, end };
}

function previousRomeWeekKey(now) {
  const { start } = romeWeekBounds(romeWeekKey(now));
  return romeWeekKey(new Date(start.getTime() - 1));
}

function initialsOf(name, surname) {
  return `${name.slice(0, 1)}${surname.slice(0, 1)}`.toUpperCase();
}

const prisma = new PrismaClient();

function candidatePayload(member, index, extra = {}) {
  return {
    playerId: member.id,
    rank: index + 1,
    goals: extra.goals ?? (index === 0 ? 2 : 1),
    assists: extra.assists ?? (index === 1 ? 1 : 0),
    yellowCards: extra.yellowCards ?? 0,
    redCards: 0,
    eventPoints: extra.eventPoints ?? (index === 0 ? 200 : 100),
    jerseyNumber: member.jerseyNumber,
    fantasyRole: member.fantasyRole,
    schoolShortName: member.school.shortName,
    schoolPrimaryColor: member.school.primaryColor,
    initials: initialsOf(member.user.name, member.user.surname),
    teamName: member.team.name,
    source: "EVENTS",
  };
}

async function seedVotes(fanWeekId, shortlist, voters, counts) {
  let voterIndex = 0;
  for (let candidateIndex = 0; candidateIndex < shortlist.length; candidateIndex += 1) {
    for (let n = 0; n < (counts[candidateIndex] ?? 0); n += 1) {
      const voter = voters[voterIndex];
      voterIndex += 1;
      if (!voter) return;
      await prisma.fanWeekVote.create({
        data: {
          fanWeekId,
          userId: voter.userId,
          playerId: shortlist[candidateIndex].id,
        },
      });
    }
  }
}

async function main() {
  applyEnvFile(join(ROOT, ".env.local"));
  applyEnvFile(join(ROOT, ".env"));
  assertLocalDev();

  const reveal = process.argv.includes("--reveal");
  const now = new Date();
  const currentKey = romeWeekKey(now);
  const previousKey = previousRomeWeekKey(now);
  const closedKey = previousRomeWeekKey(romeWeekBounds(previousKey).start);
  const awaitingKey = previousRomeWeekKey(romeWeekBounds(closedKey).start);
  const previousBounds = romeWeekBounds(previousKey);
  const closedBounds = romeWeekBounds(closedKey);
  const awaitingBounds = romeWeekBounds(awaitingKey);
  const currentBounds = romeWeekBounds(currentKey);

  const competition = await prisma.competition.upsert({
    where: { slug: CUP_SLUG },
    update: { deletedAt: null },
    create: {
      name: "Leonessa Cup",
      slug: CUP_SLUG,
      season: "2026",
      status: "ACTIVE",
      startDate: new Date("2026-09-01T00:00:00.000Z"),
      endDate: new Date("2027-06-30T00:00:00.000Z"),
    },
  });

  const schools = await prisma.school.findMany({
    where: { deletedAt: null },
    orderBy: { shortName: "asc" },
    take: 4,
  });
  if (schools.length < 4) {
    throw new Error("Servono 4 scuole (lanciare prima `npm run prisma:seed`).");
  }

  const teams = [];
  for (const school of schools) {
    const team = await prisma.team.upsert({
      where: {
        competitionId_name: {
          competitionId: competition.id,
          name: `Fan ${school.shortName}`,
        },
      },
      update: { deletedAt: null },
      create: {
        competitionId: competition.id,
        schoolId: school.id,
        name: `Fan ${school.shortName}`,
      },
    });
    teams.push(team);
  }

  const members = [];
  for (let index = 0; index < NAMES.length; index += 1) {
    const [name, surname] = NAMES[index];
    const school = schools[index % schools.length];
    const team = teams[index % teams.length];
    const email = `dev-fan-${String(index + 1).padStart(2, "0")}${EMAIL_SUFFIX}`;
    const jerseyNumber = (index % 5) + 1 + Math.floor(index / 5) * 10;
    const user = await prisma.user.upsert({
      where: { email },
      update: {
        name,
        surname,
        schoolId: school.id,
        emailVerified: now,
        deletedAt: null,
      },
      create: {
        email,
        name,
        surname,
        schoolId: school.id,
        emailVerified: now,
      },
    });
    const member = await prisma.teamMember.upsert({
      where: { teamId_userId: { teamId: team.id, userId: user.id } },
      update: {
        role: "PLAYER",
        leftAt: null,
        fantasyRole: ROLES[index % ROLES.length],
        jerseyNumber,
      },
      create: {
        teamId: team.id,
        userId: user.id,
        role: "PLAYER",
        fantasyRole: ROLES[index % ROLES.length],
        jerseyNumber,
      },
    });
    members.push({ ...member, user, school, team });
  }

  await prisma.match.deleteMany({ where: { venue: VENUE } });
  await prisma.fanWeek.deleteMany({ where: { weekKey: { in: [previousKey, closedKey, awaitingKey] } } });
  const goalWeekKeys = [previousKey, closedKey, awaitingKey];
  await prisma.goalClipVote.deleteMany({ where: { weekKey: { in: goalWeekKeys } } });
  await prisma.goalClipRound.updateMany({
    where: { weekKey: { in: goalWeekKeys } },
    data: { winnerClipId: null },
  });
  await prisma.goalClip.deleteMany({ where: { weekKey: { in: goalWeekKeys } } });
  await prisma.goalClipRound.deleteMany({ where: { weekKey: { in: goalWeekKeys } } });

  const pick = (teamIndex, offset) =>
    members.filter((row) => row.team.id === teams[teamIndex].id)[offset % 5];

  async function createFinishedMatch(input) {
    const match = await prisma.match.create({
      data: {
        competitionId: competition.id,
        homeTeamId: input.homeTeamId,
        awayTeamId: input.awayTeamId,
        venue: VENUE,
        startAt: input.startAt,
        status: "FINISHED",
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        finishedAt: input.finishedAt,
        events: {
          create: input.events,
        },
      },
      select: { id: true },
    });
    return match;
  }

  const prevStart = new Date(previousBounds.start.getTime() + 18 * 60 * 60 * 1000);
  const prevMatch = await createFinishedMatch({
    homeTeamId: teams[0].id,
    awayTeamId: teams[1].id,
    startAt: prevStart,
    finishedAt: new Date(prevStart.getTime() + 2 * 60 * 60 * 1000),
    homeScore: 4,
    awayScore: 2,
    events: [
      { type: "GOAL", minute: 8, playerId: pick(0, 4).id },
      { type: "GOAL", minute: 12, playerId: pick(0, 4).id },
      { type: "ASSIST", minute: 12, playerId: pick(0, 3).id },
      { type: "GOAL", minute: 21, playerId: pick(1, 4).id },
      { type: "GOAL", minute: 33, playerId: pick(0, 2).id },
      { type: "YELLOW_CARD", minute: 40, playerId: pick(1, 1).id },
      { type: "GOAL", minute: 48, playerId: pick(1, 3).id },
      { type: "GOAL", minute: 55, playerId: pick(0, 3).id },
    ],
  });

  const closedStart = new Date(closedBounds.start.getTime() + 19 * 60 * 60 * 1000);
  await createFinishedMatch({
    homeTeamId: teams[2].id,
    awayTeamId: teams[3].id,
    startAt: closedStart,
    finishedAt: new Date(closedStart.getTime() + 2 * 60 * 60 * 1000),
    homeScore: 3,
    awayScore: 1,
    events: [
      { type: "GOAL", minute: 7, playerId: pick(2, 4).id },
      { type: "GOAL", minute: 18, playerId: pick(2, 4).id },
      { type: "ASSIST", minute: 18, playerId: pick(2, 3).id },
      { type: "GOAL", minute: 29, playerId: pick(3, 4).id },
      { type: "GOAL", minute: 44, playerId: pick(2, 2).id },
      { type: "YELLOW_CARD", minute: 51, playerId: pick(3, 1).id },
    ],
  });

  const awaitingStart = new Date(awaitingBounds.start.getTime() + 20 * 60 * 60 * 1000);
  await createFinishedMatch({
    homeTeamId: teams[1].id,
    awayTeamId: teams[3].id,
    startAt: awaitingStart,
    finishedAt: new Date(awaitingStart.getTime() + 2 * 60 * 60 * 1000),
    homeScore: 1,
    awayScore: 1,
    events: [
      { type: "GOAL", minute: 19 },
      { type: "GOAL", minute: 61 },
    ],
  });

  const justFinishedAt = new Date(now.getTime() - 5 * 60 * 1000);
  const justStarted = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const liveMatch = await createFinishedMatch({
    homeTeamId: teams[0].id,
    awayTeamId: teams[2].id,
    startAt: justStarted,
    finishedAt: justFinishedAt,
    homeScore: 3,
    awayScore: 1,
    events: [
      { type: "GOAL", minute: 6, playerId: pick(0, 4).id },
      { type: "ASSIST", minute: 6, playerId: pick(0, 3).id },
      { type: "GOAL", minute: 22, playerId: pick(2, 4).id },
      { type: "GOAL", minute: 41, playerId: pick(0, 2).id },
      { type: "YELLOW_CARD", minute: 50, playerId: pick(2, 1).id },
    ],
  });

  const future = await prisma.match.create({
    data: {
      competitionId: competition.id,
      homeTeamId: teams[1].id,
      awayTeamId: teams[3].id,
      venue: VENUE,
      startAt: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
      status: "SCHEDULED",
    },
    select: { id: true },
  });

  const openShortlist = [pick(0, 4), pick(0, 3), pick(1, 4), pick(0, 2), pick(1, 3)];
  const closedShortlist = [pick(2, 4), pick(2, 3), pick(3, 4), pick(2, 2), pick(3, 3)];
  const voters = members.slice(5, 13);

  const openWeek = await prisma.fanWeek.create({
    data: {
      weekKey: previousKey,
      status: reveal ? "CLOSED" : "OPEN",
      opensAt: previousBounds.end,
      closesAt: currentBounds.end,
      closedAt: reveal ? now : null,
      winnerPlayerId: reveal ? openShortlist[0].id : null,
      candidates: {
        create: openShortlist.map((member, index) => candidatePayload(member, index)),
      },
    },
    select: { id: true },
  });
  await seedVotes(openWeek.id, openShortlist, voters, [3, 2, 1, 1, 0]);

  const closedWeek = await prisma.fanWeek.create({
    data: {
      weekKey: closedKey,
      status: "CLOSED",
      opensAt: closedBounds.end,
      closesAt: previousBounds.end,
      closedAt: now,
      winnerPlayerId: closedShortlist[0].id,
      candidates: {
        create: closedShortlist.map((member, index) =>
          candidatePayload(member, index, { goals: index === 0 ? 2 : 1, assists: index === 1 ? 1 : 0 }),
        ),
      },
    },
    select: { id: true },
  });
  await seedVotes(closedWeek.id, closedShortlist, members.slice(13, 20), [3, 2, 1, 0, 0]);

  await prisma.fanWeek.create({
    data: {
      weekKey: awaitingKey,
      status: "AWAITING_ADMIN",
      opensAt: awaitingBounds.end,
      closesAt: closedBounds.end,
    },
  });

  const mvpCandidates = [pick(0, 4), pick(0, 3), pick(2, 4)];
  await prisma.matchMvpPoll.create({
    data: {
      matchId: liveMatch.id,
      status: "OPEN",
      opensAt: justFinishedAt,
      closesAt: new Date(justFinishedAt.getTime() + 15 * 60 * 1000),
      candidates: {
        create: mvpCandidates.map((member) => ({
          playerId: member.id,
          eventPoints: member.id === pick(0, 4).id ? 100 : 50,
          goals: member.id === pick(0, 4).id ? 1 : 0,
          yellowCards: 0,
          redCards: 0,
          jerseyNumber: member.jerseyNumber,
          fantasyRole: member.fantasyRole,
          schoolShortName: member.school.shortName,
          schoolPrimaryColor: member.school.primaryColor,
          initials: initialsOf(member.user.name, member.user.surname),
          teamName: member.team.name,
          source: "EVENTS",
        })),
      },
    },
  });

  await prisma.matchSupportVote.createMany({
    data: [
      { userId: members[6].userId, matchId: future.id, choice: "HOME" },
      { userId: members[7].userId, matchId: future.id, choice: "HOME" },
      { userId: members[8].userId, matchId: future.id, choice: "AWAY" },
    ],
  });

  for (const slug of [
    { slug: "weekly-player", name: "Giocatore della settimana", description: "Voto dei tifosi." },
    { slug: "mvp-match", name: "MVP della partita", description: "MVP eletto dai tifosi." },
  ]) {
    await prisma.badge.upsert({
      where: { slug: slug.slug },
      update: { deletedAt: null, active: true },
      create: slug,
    });
  }
  const voteWindow = { opensAt: previousBounds.end, closesAt: currentBounds.end };
  await prisma.goalClipRound.create({
    data: {
      weekKey: previousKey,
      status: reveal ? "CLOSED" : "OPEN",
      opensAt: voteWindow.opensAt,
      closesAt: voteWindow.closesAt,
      closedAt: reveal ? now : null,
    },
  });
  const demoClips = [
    {
      publicId: `leonessa/goals/${previousKey}/dev-demo-1`,
      secureUrl: "https://res.cloudinary.com/demo/video/upload/dog.mp4",
      posterUrl: "https://res.cloudinary.com/demo/video/upload/so_0/dog.jpg",
      title: "Tiro all'incrocio",
    },
    {
      publicId: `leonessa/goals/${previousKey}/dev-demo-2`,
      secureUrl: "https://res.cloudinary.com/demo/video/upload/elephants.mp4",
      posterUrl: "https://res.cloudinary.com/demo/video/upload/so_0/elephants.jpg",
      title: "Rete da fuori area",
    },
    {
      publicId: `leonessa/goals/${previousKey}/dev-demo-3`,
      secureUrl: "https://res.cloudinary.com/demo/video/upload/docs/walking_talking.mp4",
      posterUrl: "https://res.cloudinary.com/demo/video/upload/so_0/docs/walking_talking.jpg",
      title: "Tap-in vincente",
    },
  ];
  const createdClips = [];
  for (const demo of demoClips) {
    const clip = await prisma.goalClip.create({
      data: {
        weekKey: previousKey,
        publicId: demo.publicId,
        version: 1,
        secureUrl: demo.secureUrl,
        posterUrl: demo.posterUrl,
        bytes: 1_200_000,
        durationSeconds: 12,
        format: "mp4",
        title: demo.title,
        status: "APPROVED",
        consentAttestedAt: now,
        uploadedById: members[0].userId,
        approvedById: members[0].userId,
      },
      select: { id: true },
    });
    createdClips.push(clip);
  }
  if (reveal && createdClips[0]) {
    await prisma.goalClipRound.update({
      where: { weekKey: previousKey },
      data: { winnerClipId: createdClips[0].id },
    });
  }

  const weeklyBadge = await prisma.badge.findUnique({ where: { slug: "weekly-player" } });
  if (weeklyBadge) {
    await prisma.userBadge.upsert({
      where: { userId_badgeId: { userId: closedShortlist[0].userId, badgeId: weeklyBadge.id } },
      update: {},
      create: { userId: closedShortlist[0].userId, badgeId: weeklyBadge.id },
    });
  }

  console.log(
    JSON.stringify(
      {
        reveal,
        openWeek: previousKey,
        openStatus: reveal ? "CLOSED" : "OPEN",
        closedWeek: closedKey,
        awaitingWeek: awaitingKey,
        currentWeek: currentKey,
        mvpMatchId: liveMatch.id,
        supportMatchId: future.id,
        closedWeekMatchId: prevMatch.id,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
