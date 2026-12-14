import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

import {
  assertLocalDatabaseUrl,
  assertNotProduction,
  assertPasswordLength,
} from "./dev-accounts-guards.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PASSWORD_FILE = join(ROOT, ".secrets", "dev-accounts-password");
const GENERATED_PASSWORD_BYTES = 24;
const BCRYPT_COST = 12;
const INITIAL_FANTA_BUDGET = 500;
const FANTASY_TEAM_NAME = "Fanta Dev Player";
const FANTASY_POINTS = 42;
const FANTASY_MATCHDAY_ROUND = 20260901;
const REVOKED_AT = new Date("2026-01-01T00:00:00.000Z");
const EMAIL_VERIFIED_AT = new Date("2026-01-01T00:00:00.000Z");
const PREREQUISITE_MESSAGE = "Lanciare prima `npm run prisma:seed`.";

const ACCOUNT_EMAILS = [
  "dev-user@leonessa.test",
  "dev-player@leonessa.test",
  "dev-staff@leonessa.test",
  "dev-school-rep@leonessa.test",
  "dev-organizer@leonessa.test",
  "dev-admin@leonessa.test",
  "dev-multi@leonessa.test",
  "dev-revoked@leonessa.test",
  "dev-unverified@leonessa.test",
];

const MATCH_ESL_IDS = [
  "dev-castelli-copernico",
  "dev-copernico-castelli",
  "dev-staff-scheduled",
  "dev-staff-live",
];

const FANTASY_ROSTER = [
  {
    email: "fanta-player-01@leonessacup.test",
    status: "STARTER",
    isCaptain: true,
    benchOrder: null,
  },
  {
    email: "fanta-player-06@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-07@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-08@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-09@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-21@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-22@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-23@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-31@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-32@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  {
    email: "fanta-player-33@leonessacup.test",
    status: "STARTER",
    isCaptain: false,
    benchOrder: null,
  },
  { email: "fanta-player-10@leonessacup.test", status: "BENCH", isCaptain: false, benchOrder: 0 },
];

function parseEnvFile(filePath) {
  const result = {};
  if (!existsSync(filePath)) return result;
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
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
    result[key] = value;
  }
  return result;
}

function applyEnvFile(filePath) {
  const parsed = parseEnvFile(filePath);
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function loadEnvFiles() {
  applyEnvFile(join(ROOT, ".env.local"));
  applyEnvFile(join(ROOT, ".env"));
}

function assertDotenvDatabaseUrl() {
  const envPath = join(ROOT, ".env");
  if (!existsSync(envPath)) return;
  const parsed = parseEnvFile(envPath);
  if (!Object.prototype.hasOwnProperty.call(parsed, "DATABASE_URL")) return;
  assertLocalDatabaseUrl(parsed.DATABASE_URL ?? "", process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST);
}

function generatePassword() {
  const value = randomBytes(GENERATED_PASSWORD_BYTES).toString("base64url");
  if (value.length < 24) {
    throw new Error("Rifiuto: generazione della password di sviluppo fallita.");
  }
  return value;
}

function resolvePassword() {
  const fromEnv = process.env.DEV_ACCOUNTS_PASSWORD?.trim() ?? "";
  if (fromEnv) {
    assertPasswordLength(fromEnv);
    return fromEnv;
  }

  if (existsSync(PASSWORD_FILE)) {
    const fromFile = readFileSync(PASSWORD_FILE, "utf8").trim();
    assertPasswordLength(fromFile);
    return fromFile;
  }

  const generated = generatePassword();
  mkdirSync(dirname(PASSWORD_FILE), { recursive: true, mode: 0o700 });
  writeFileSync(PASSWORD_FILE, `${generated}\n`, { encoding: "utf8", mode: 0o600 });
  chmodSync(PASSWORD_FILE, 0o600);
  console.log("File password degli account di sviluppo creato.");
  return generated;
}

function redact(text, password) {
  let out = String(text).replace(/postgres(ql)?:\/\/[^\s'"]+/gi, "postgresql://[redacted]");
  out = out.replace(/\$2[aby]\$\d{2}\$[A-Za-z0-9./]{53}/g, "[redacted-hash]");
  if (password && password.length >= 12) {
    out = out.split(password).join("[redacted]");
  }
  return out;
}

function scopeKey(value) {
  return value ?? null;
}

async function upsertUserRole(prisma, userId, spec) {
  const where = {
    userId,
    role: spec.role,
    schoolId: scopeKey(spec.schoolId),
    competitionId: scopeKey(spec.competitionId),
    teamMemberId: scopeKey(spec.teamMemberId),
    partnerId: scopeKey(spec.partnerId),
  };
  const existing = await prisma.userRole.findFirst({ where });
  const data = {
    isPrimary: spec.isPrimary,
    revokedAt: spec.revokedAt ?? null,
  };
  if (existing) {
    return prisma.userRole.update({
      where: { id: existing.id },
      data,
    });
  }
  return prisma.userRole.create({
    data: {
      userId,
      role: spec.role,
      schoolId: scopeKey(spec.schoolId),
      competitionId: scopeKey(spec.competitionId),
      teamMemberId: scopeKey(spec.teamMemberId),
      partnerId: scopeKey(spec.partnerId),
      ...data,
    },
  });
}

async function ensureSinglePrimary(prisma, userId, primaryRoleId) {
  await prisma.userRole.updateMany({
    where: { userId, NOT: { id: primaryRoleId } },
    data: { isPrimary: false },
  });
  await prisma.userRole.update({
    where: { id: primaryRoleId },
    data: { isPrimary: true },
  });
}

async function requireSeededContext(prisma) {
  const [castelli, copernico, competition] = await Promise.all([
    prisma.school.findUnique({ where: { shortName: "CASTELLI" } }),
    prisma.school.findUnique({ where: { shortName: "COPERNICO" } }),
    prisma.competition.findUnique({ where: { slug: "leonessa-cup" } }),
  ]);

  if (!castelli || !copernico || !competition) {
    throw new Error(PREREQUISITE_MESSAGE);
  }

  const [castelliTeam, copernicoTeam] = await Promise.all([
    prisma.team.findFirst({
      where: { competitionId: competition.id, schoolId: castelli.id, deletedAt: null },
    }),
    prisma.team.findFirst({
      where: { competitionId: competition.id, schoolId: copernico.id, deletedAt: null },
    }),
  ]);

  if (!castelliTeam || !copernicoTeam) {
    throw new Error(PREREQUISITE_MESSAGE);
  }

  return { castelli, copernico, competition, castelliTeam, copernicoTeam };
}

async function upsertAccount(prisma, passwordHash, spec) {
  return prisma.user.upsert({
    where: { email: spec.email },
    update: {
      passwordHash,
      name: spec.name,
      surname: spec.surname,
      schoolId: spec.schoolId,
      deletedAt: null,
      emailVerified: spec.verified ? EMAIL_VERIFIED_AT : null,
    },
    create: {
      email: spec.email,
      passwordHash,
      name: spec.name,
      surname: spec.surname,
      schoolId: spec.schoolId,
      deletedAt: null,
      emailVerified: spec.verified ? EMAIL_VERIFIED_AT : null,
    },
  });
}

async function upsertTeamMember(prisma, teamId, userId) {
  return prisma.teamMember.upsert({
    where: { teamId_userId: { teamId, userId } },
    update: {
      role: "PLAYER",
      leftAt: null,
      jerseyNumber: null,
      fantasyRole: "CENTROCAMPISTA",
      fantasyValue: 5,
      isVerifiedPlayer: true,
    },
    create: {
      teamId,
      userId,
      role: "PLAYER",
      leftAt: null,
      jerseyNumber: null,
      fantasyRole: "CENTROCAMPISTA",
      fantasyValue: 5,
      isVerifiedPlayer: true,
    },
  });
}

async function requireFantaMember(prisma, email) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) {
    throw new Error(PREREQUISITE_MESSAGE);
  }
  const member = await prisma.teamMember.findFirst({
    where: {
      userId: user.id,
      leftAt: null,
      role: "PLAYER",
      team: { competition: { slug: "leonessa-cup" } },
    },
    select: { id: true, fantasyRole: true, fantasyValue: true },
  });
  if (!member) {
    throw new Error(PREREQUISITE_MESSAGE);
  }
  return member;
}

function formatAccountLine(email, roles) {
  const parts = roles.map((role) => {
    if (role.scope) return `${role.role} · ${role.scope}`;
    return role.role;
  });
  return `  ${email}  ${parts.join("; ")}`;
}

async function main() {
  loadEnvFiles();
  assertDotenvDatabaseUrl();
  assertNotProduction(process.env.NODE_ENV, process.env.VERCEL_ENV);
  assertLocalDatabaseUrl(process.env.DATABASE_URL ?? "", process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST);
  const password = resolvePassword();

  const prisma = new PrismaClient();
  try {
    const ctx = await requireSeededContext(prisma);
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    const accounts = {
      user: await upsertAccount(prisma, passwordHash, {
        email: "dev-user@leonessa.test",
        name: "Dev",
        surname: "User",
        schoolId: ctx.castelli.id,
        verified: true,
      }),
      player: await upsertAccount(prisma, passwordHash, {
        email: "dev-player@leonessa.test",
        name: "Dev",
        surname: "Player",
        schoolId: ctx.castelli.id,
        verified: true,
      }),
      staff: await upsertAccount(prisma, passwordHash, {
        email: "dev-staff@leonessa.test",
        name: "Dev",
        surname: "Staff",
        schoolId: ctx.castelli.id,
        verified: true,
      }),
      schoolRep: await upsertAccount(prisma, passwordHash, {
        email: "dev-school-rep@leonessa.test",
        name: "Dev",
        surname: "SchoolRep",
        schoolId: ctx.castelli.id,
        verified: true,
      }),
      organizer: await upsertAccount(prisma, passwordHash, {
        email: "dev-organizer@leonessa.test",
        name: "Dev",
        surname: "Organizer",
        schoolId: ctx.copernico.id,
        verified: true,
      }),
      admin: await upsertAccount(prisma, passwordHash, {
        email: "dev-admin@leonessa.test",
        name: "Dev",
        surname: "Admin",
        schoolId: ctx.copernico.id,
        verified: true,
      }),
      multi: await upsertAccount(prisma, passwordHash, {
        email: "dev-multi@leonessa.test",
        name: "Dev",
        surname: "Multi",
        schoolId: ctx.copernico.id,
        verified: true,
      }),
      revoked: await upsertAccount(prisma, passwordHash, {
        email: "dev-revoked@leonessa.test",
        name: "Dev",
        surname: "Revoked",
        schoolId: ctx.castelli.id,
        verified: true,
      }),
      unverified: await upsertAccount(prisma, passwordHash, {
        email: "dev-unverified@leonessa.test",
        name: "Dev",
        surname: "Unverified",
        schoolId: ctx.castelli.id,
        verified: false,
      }),
    };

    const playerMember = await upsertTeamMember(prisma, ctx.castelliTeam.id, accounts.player.id);
    const multiMember = await upsertTeamMember(prisma, ctx.copernicoTeam.id, accounts.multi.id);

    const roleSpecs = [
      {
        user: accounts.user,
        roles: [{ role: "USER", isPrimary: true }],
        summary: [{ role: "USER", scope: null }],
      },
      {
        user: accounts.player,
        roles: [
          {
            role: "PLAYER",
            isPrimary: true,
            teamMemberId: playerMember.id,
            schoolId: ctx.castelli.id,
            competitionId: ctx.competition.id,
          },
        ],
        summary: [{ role: "PLAYER", scope: "CASTELLI" }],
      },
      {
        user: accounts.staff,
        roles: [{ role: "STAFF", isPrimary: true, competitionId: ctx.competition.id }],
        summary: [{ role: "STAFF", scope: ctx.competition.name }],
      },
      {
        user: accounts.schoolRep,
        roles: [
          {
            role: "SCHOOL_REP",
            isPrimary: true,
            schoolId: ctx.castelli.id,
            competitionId: ctx.competition.id,
          },
        ],
        summary: [{ role: "SCHOOL_REP", scope: "CASTELLI" }],
      },
      {
        user: accounts.organizer,
        roles: [{ role: "ORGANIZER", isPrimary: true, competitionId: ctx.competition.id }],
        summary: [{ role: "ORGANIZER", scope: ctx.competition.name }],
      },
      {
        user: accounts.admin,
        roles: [{ role: "ADMIN", isPrimary: true }],
        summary: [{ role: "ADMIN", scope: null }],
      },
      {
        user: accounts.multi,
        roles: [
          {
            role: "PLAYER",
            isPrimary: true,
            teamMemberId: multiMember.id,
            schoolId: ctx.copernico.id,
            competitionId: ctx.competition.id,
          },
          { role: "STAFF", isPrimary: false, competitionId: ctx.competition.id },
        ],
        summary: [
          { role: "PLAYER", scope: "COPERNICO" },
          { role: "STAFF", scope: ctx.competition.name },
        ],
      },
      {
        user: accounts.revoked,
        roles: [
          { role: "USER", isPrimary: true },
          {
            role: "SCHOOL_REP",
            isPrimary: false,
            schoolId: ctx.castelli.id,
            revokedAt: REVOKED_AT,
          },
        ],
        summary: [{ role: "USER", scope: null }],
      },
      {
        user: accounts.unverified,
        roles: [{ role: "USER", isPrimary: true }],
        summary: [{ role: "USER", scope: null }],
      },
    ];

    for (const spec of roleSpecs) {
      let primaryRoleId = null;
      for (const role of spec.roles) {
        const row = await upsertUserRole(prisma, spec.user.id, role);
        if (role.isPrimary) primaryRoleId = row.id;
      }
      if (!primaryRoleId) {
        throw new Error("Ogni account di sviluppo deve avere un ruolo primario.");
      }
      await ensureSinglePrimary(prisma, spec.user.id, primaryRoleId);
    }

    await prisma.match.upsert({
      where: { eslId: "dev-castelli-copernico" },
      update: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.castelliTeam.id,
        awayTeamId: ctx.copernicoTeam.id,
        startAt: new Date("2026-09-15T16:00:00.000Z"),
        status: "FINISHED",
        homeScore: 2,
        awayScore: 1,
        rankingProcessed: false,
        deletedAt: null,
      },
      create: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.castelliTeam.id,
        awayTeamId: ctx.copernicoTeam.id,
        startAt: new Date("2026-09-15T16:00:00.000Z"),
        status: "FINISHED",
        homeScore: 2,
        awayScore: 1,
        eslId: "dev-castelli-copernico",
        rankingProcessed: false,
      },
    });

    const scheduledStart = new Date(Date.now() + 20 * 60 * 1000);
    const liveStart = new Date(Date.now() - 10 * 60 * 1000);
    await prisma.match.upsert({
      where: { eslId: "dev-staff-scheduled" },
      update: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.castelliTeam.id,
        awayTeamId: ctx.copernicoTeam.id,
        startAt: scheduledStart,
        status: "SCHEDULED",
        homeScore: 0,
        awayScore: 0,
        rankingProcessed: false,
        deletedAt: null,
      },
      create: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.castelliTeam.id,
        awayTeamId: ctx.copernicoTeam.id,
        startAt: scheduledStart,
        status: "SCHEDULED",
        homeScore: 0,
        awayScore: 0,
        eslId: "dev-staff-scheduled",
        rankingProcessed: false,
      },
    });
    await prisma.match.upsert({
      where: { eslId: "dev-staff-live" },
      update: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.copernicoTeam.id,
        awayTeamId: ctx.castelliTeam.id,
        startAt: liveStart,
        status: "LIVE",
        homeScore: 0,
        awayScore: 0,
        rankingProcessed: false,
        deletedAt: null,
      },
      create: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.copernicoTeam.id,
        awayTeamId: ctx.castelliTeam.id,
        startAt: liveStart,
        status: "LIVE",
        homeScore: 0,
        awayScore: 0,
        eslId: "dev-staff-live",
        rankingProcessed: false,
      },
    });

    await prisma.match.upsert({
      where: { eslId: "dev-copernico-castelli" },
      update: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.copernicoTeam.id,
        awayTeamId: ctx.castelliTeam.id,
        startAt: new Date("2026-10-01T16:00:00.000Z"),
        status: "SCHEDULED",
        homeScore: 0,
        awayScore: 0,
        rankingProcessed: false,
        deletedAt: null,
      },
      create: {
        competitionId: ctx.competition.id,
        homeTeamId: ctx.copernicoTeam.id,
        awayTeamId: ctx.castelliTeam.id,
        startAt: new Date("2026-10-01T16:00:00.000Z"),
        status: "SCHEDULED",
        homeScore: 0,
        awayScore: 0,
        eslId: "dev-copernico-castelli",
        rankingProcessed: false,
      },
    });

    const rosterMembers = [];
    for (const slot of FANTASY_ROSTER) {
      const member = await requireFantaMember(prisma, slot.email);
      rosterMembers.push({ ...slot, member });
    }
    const purchaseTotal = rosterMembers.reduce((sum, slot) => sum + slot.member.fantasyValue, 0);
    const budgetLp = INITIAL_FANTA_BUDGET - purchaseTotal;

    const fantasyTeam = await prisma.fantasyTeam.upsert({
      where: { userId: accounts.player.id },
      update: {
        name: FANTASY_TEAM_NAME,
        budgetLp,
        totalPoints: FANTASY_POINTS,
      },
      create: {
        userId: accounts.player.id,
        name: FANTASY_TEAM_NAME,
        budgetLp,
        totalPoints: FANTASY_POINTS,
      },
    });

    for (const slot of rosterMembers) {
      await prisma.fantasyTeamPlayer.upsert({
        where: {
          fantasyTeamId_playerId: {
            fantasyTeamId: fantasyTeam.id,
            playerId: slot.member.id,
          },
        },
        update: {
          role: slot.member.fantasyRole,
          status: slot.status,
          benchOrder: slot.benchOrder,
          purchaseCost: slot.member.fantasyValue,
          isCaptain: slot.isCaptain,
        },
        create: {
          fantasyTeamId: fantasyTeam.id,
          playerId: slot.member.id,
          role: slot.member.fantasyRole,
          status: slot.status,
          benchOrder: slot.benchOrder,
          purchaseCost: slot.member.fantasyValue,
          isCaptain: slot.isCaptain,
        },
      });
    }

    const matchday = await prisma.fantasyMatchday.upsert({
      where: { round: FANTASY_MATCHDAY_ROUND },
      update: {
        startedAt: new Date("2026-09-01T18:00:00.000Z"),
        completedAt: new Date("2026-09-01T20:00:00.000Z"),
      },
      create: {
        round: FANTASY_MATCHDAY_ROUND,
        startedAt: new Date("2026-09-01T18:00:00.000Z"),
        completedAt: new Date("2026-09-01T20:00:00.000Z"),
      },
    });

    await prisma.fantasyScore.upsert({
      where: {
        fantasyTeamId_matchdayId: {
          fantasyTeamId: fantasyTeam.id,
          matchdayId: matchday.id,
        },
      },
      update: { points: FANTASY_POINTS },
      create: {
        fantasyTeamId: fantasyTeam.id,
        matchdayId: matchday.id,
        points: FANTASY_POINTS,
      },
    });

    const playerTransactions = [
      {
        idempotencyKey: "dev-accounts:dev-player:lp:1",
        amount: 40,
        type: "LP",
        sourceType: "MATCH",
        reason: "Partita CASTELLI–COPERNICO",
      },
      {
        idempotencyKey: "dev-accounts:dev-player:lp:2",
        amount: 10,
        type: "LP",
        sourceType: "DAILY_LOGIN",
        reason: "Accesso giornaliero",
      },
      {
        idempotencyKey: "dev-accounts:dev-player:xp:1",
        amount: 60,
        type: "XP",
        sourceType: "MATCH",
        reason: "Partita CASTELLI–COPERNICO",
      },
      {
        idempotencyKey: "dev-accounts:dev-player:xp:2",
        amount: 25,
        type: "XP",
        sourceType: "MISSION",
        reason: "Missione completata",
      },
    ];

    for (const tx of playerTransactions) {
      await prisma.pointTransaction.upsert({
        where: { idempotencyKey: tx.idempotencyKey },
        update: {
          userId: accounts.player.id,
          amount: tx.amount,
          type: tx.type,
          sourceType: tx.sourceType,
          reason: tx.reason,
        },
        create: {
          userId: accounts.player.id,
          amount: tx.amount,
          type: tx.type,
          sourceType: tx.sourceType,
          reason: tx.reason,
          idempotencyKey: tx.idempotencyKey,
        },
      });
    }

    const playerRows = await prisma.pointTransaction.findMany({
      where: { userId: accounts.player.id },
      select: { amount: true, type: true },
    });
    const lpRows = playerRows.filter((row) => row.type === "LP");
    const xpRows = playerRows.filter((row) => row.type === "XP");
    const lpBalance = lpRows.reduce((sum, row) => sum + row.amount, 0);
    const lifetimeEarned = lpRows
      .filter((row) => row.amount > 0)
      .reduce((sum, row) => sum + row.amount, 0);
    const xp = xpRows.reduce((sum, row) => sum + row.amount, 0);

    await prisma.userLPBalance.upsert({
      where: { userId: accounts.player.id },
      update: { balance: lpBalance, lifetimeEarned },
      create: { userId: accounts.player.id, balance: lpBalance, lifetimeEarned },
    });
    await prisma.userXPBalance.upsert({
      where: { userId: accounts.player.id },
      update: { xp },
      create: { userId: accounts.player.id, xp },
    });

    const [userCount, roleCount, matchCount, txCount] = await Promise.all([
      prisma.user.count({ where: { email: { in: ACCOUNT_EMAILS } } }),
      prisma.userRole.count({ where: { user: { email: { in: ACCOUNT_EMAILS } } } }),
      prisma.match.count({ where: { eslId: { in: MATCH_ESL_IDS } } }),
      prisma.pointTransaction.count({
        where: { idempotencyKey: { startsWith: "dev-accounts:" } },
      }),
    ]);

    console.log("Account di sviluppo pronti.");
    for (const spec of roleSpecs) {
      console.log(formatAccountLine(spec.user.email, spec.summary));
    }
    console.log(
      `Conteggi: utenti ${userCount}, ruoli ${roleCount}, partite ${matchCount}, transazioni ${txCount}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const message = redact(error instanceof Error ? error.message : String(error));
  console.error("Seed account di sviluppo fallito.", message);
  process.exitCode = 1;
});
