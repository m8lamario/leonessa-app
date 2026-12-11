import { prisma } from "@/lib/prisma";
import { REWARD_VALUES } from "@/features/rewards/reward-values";

export type DefaultRewardConfig = {
  key: string;
  title: string;
  description: string;
  category: string;
  rewardXp: number;
  rewardLp: number;
  enabled: boolean;
  maxPerUser: number | null;
  cooldownSeconds: number | null;
};

export const DEFAULT_REWARD_CONFIGS: Record<string, DefaultRewardConfig> = {
  dailyLogin: {
    key: "dailyLogin",
    title: "Accesso giornaliero",
    description: "LP assegnati per il login giornaliero",
    category: "engagement",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.dailyLogin,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: 86400,
  },
  "streak.threeDays": {
    key: "streak.threeDays",
    title: "Streak 3 giorni",
    description: "LP assegnati al raggiungimento di 3 giorni consecutivi",
    category: "engagement",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.streak.threeDays,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "streak.sevenDays": {
    key: "streak.sevenDays",
    title: "Streak 7 giorni",
    description: "LP assegnati al raggiungimento di 7 giorni consecutivi",
    category: "engagement",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.streak.sevenDays,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "streak.fourteenDays": {
    key: "streak.fourteenDays",
    title: "Streak 14 giorni",
    description: "LP assegnati al raggiungimento di 14 giorni consecutivi",
    category: "engagement",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.streak.fourteenDays,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "streak.thirtyDays": {
    key: "streak.thirtyDays",
    title: "Streak 30 giorni",
    description: "LP assegnati al raggiungimento di 30 giorni consecutivi",
    category: "engagement",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.streak.thirtyDays,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "referral.inviter": {
    key: "referral.inviter",
    title: "Referral - Inviter",
    description: "LP assegnati a chi invita un nuovo amico verificato",
    category: "referral",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.referral.inviter,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "referral.invitee": {
    key: "referral.invitee",
    title: "Referral - Invitee",
    description: "LP assegnati all'amico invitato che completa la registrazione",
    category: "referral",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.referral.invitee,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "events.attendance": {
    key: "events.attendance",
    title: "Presenza evento",
    description: "LP per check-in presenza a una partita o evento Leonessa",
    category: "events",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.events.attendance,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "events.specialAttendance": {
    key: "events.specialAttendance",
    title: "Presenza evento speciale",
    description: "LP per check-in a un evento speciale della community",
    category: "events",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.events.specialAttendance,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "events.finalAttendance": {
    key: "events.finalAttendance",
    title: "Presenza finale",
    description: "LP per check-in alla finale Leonessa Cup",
    category: "events",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.events.finalAttendance,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "fanta.teamCreation": {
    key: "fanta.teamCreation",
    title: "Creazione squadra Fanta",
    description: "LP assegnati alla creazione della prima squadra Fanta Leonessa",
    category: "fanta",
    rewardXp: 0,
    rewardLp: 50,
    enabled: true,
    maxPerUser: 1,
    cooldownSeconds: null,
  },
  "email.verification": {
    key: "email.verification",
    title: "Verifica email",
    description: "LP assegnati per la verifica dell'indirizzo email",
    category: "onboarding",
    rewardXp: 0,
    rewardLp: 25,
    enabled: true,
    maxPerUser: 1,
    cooldownSeconds: null,
  },
  "prediction.correct": {
    key: "prediction.correct",
    title: "Pronostico corretto",
    description: "LP assegnati se il pronostico sul match è corretto",
    category: "prediction",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.prediction.correct,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "prediction.incorrect": {
    key: "prediction.incorrect",
    title: "Pronostico errato",
    description: "LP scalati se il pronostico sul match è errato",
    category: "prediction",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.prediction.incorrect,
    enabled: true,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "daily.checkin": {
    key: "daily.checkin",
    title: "Check-in giornaliero",
    description: "LP assegnati al check-in esplicito del giorno (Europe/Rome)",
    category: "daily",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.daily.checkinLp,
    enabled: false,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "daily.prediction": {
    key: "daily.prediction",
    title: "Pronostico del giorno",
    description: "XP assegnati al primo pronostico del giorno (Europe/Rome)",
    category: "daily",
    rewardXp: REWARD_VALUES.daily.predictionXp,
    rewardLp: 0,
    enabled: false,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "weekly.vote": {
    key: "weekly.vote",
    title: "Voto giocatore della settimana",
    description: "LP assegnati al voto del giocatore della settimana (Europe/Rome)",
    category: "weekly",
    rewardXp: 0,
    rewardLp: REWARD_VALUES.weekly.voteLp,
    enabled: false,
    maxPerUser: null,
    cooldownSeconds: null,
  },
  "badge.unlocked": {
    key: "badge.unlocked",
    title: "Badge sbloccato",
    description: "XP/LP assegnati quando un badge viene sbloccato. Disattivato finché non viene configurato.",
    category: "badge",
    rewardXp: 0,
    rewardLp: 0,
    enabled: false,
    maxPerUser: null,
    cooldownSeconds: null,
  },
};

export type ResolvedRewardConfig = {
  id: string | null;
  key: string;
  title: string;
  description: string | null;
  category: string;
  rewardXp: number;
  rewardLp: number;
  enabled: boolean;
  maxPerUser: number | null;
  cooldownSeconds: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  conditions: unknown;
  createdAt: Date;
  updatedAt: Date;
};

function fromDefault(cfg: DefaultRewardConfig): ResolvedRewardConfig {
  return {
    id: `default-${cfg.key}`,
    key: cfg.key,
    title: cfg.title,
    description: cfg.description,
    category: cfg.category,
    rewardXp: cfg.rewardXp,
    rewardLp: cfg.rewardLp,
    enabled: cfg.enabled,
    maxPerUser: cfg.maxPerUser,
    cooldownSeconds: cfg.cooldownSeconds,
    startsAt: null,
    endsAt: null,
    conditions: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

export async function getRewardConfig(key: string): Promise<ResolvedRewardConfig> {
  const dbConfig = await prisma.economyRewardConfig.findUnique({
    where: { key },
  });

  if (dbConfig) {
    return {
      id: dbConfig.id,
      key: dbConfig.key,
      title: dbConfig.title,
      description: dbConfig.description,
      category: dbConfig.category,
      rewardXp: dbConfig.rewardXp,
      rewardLp: dbConfig.rewardLp,
      enabled: dbConfig.enabled,
      maxPerUser: dbConfig.maxPerUser,
      cooldownSeconds: dbConfig.cooldownSeconds,
      startsAt: dbConfig.startsAt,
      endsAt: dbConfig.endsAt,
      conditions: dbConfig.conditions,
      createdAt: dbConfig.createdAt,
      updatedAt: dbConfig.updatedAt,
    };
  }

  const fallback = DEFAULT_REWARD_CONFIGS[key];
  if (fallback) {
    return fromDefault(fallback);
  }

  return {
    id: null,
    key,
    title: key,
    description: null,
    category: "custom",
    rewardXp: 0,
    rewardLp: 0,
    enabled: false,
    maxPerUser: null,
    cooldownSeconds: null,
    startsAt: null,
    endsAt: null,
    conditions: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

export async function getAllRewardConfigs(): Promise<ResolvedRewardConfig[]> {
  const dbConfigs = await prisma.economyRewardConfig.findMany({
    orderBy: { key: "asc" },
  });
  const dbMap = new Map(dbConfigs.map((config) => [config.key, config]));

  const result: ResolvedRewardConfig[] = [];
  const handledKeys = new Set<string>();

  for (const [key, defaultCfg] of Object.entries(DEFAULT_REWARD_CONFIGS)) {
    handledKeys.add(key);
    const existing = dbMap.get(key);
    if (existing) {
      result.push({
        id: existing.id,
        key: existing.key,
        title: existing.title,
        description: existing.description,
        category: existing.category,
        rewardXp: existing.rewardXp,
        rewardLp: existing.rewardLp,
        enabled: existing.enabled,
        maxPerUser: existing.maxPerUser,
        cooldownSeconds: existing.cooldownSeconds,
        startsAt: existing.startsAt,
        endsAt: existing.endsAt,
        conditions: existing.conditions,
        createdAt: existing.createdAt,
        updatedAt: existing.updatedAt,
      });
    } else {
      result.push(fromDefault(defaultCfg));
    }
  }

  for (const cfg of dbConfigs) {
    if (!handledKeys.has(cfg.key)) {
      result.push({
        id: cfg.id,
        key: cfg.key,
        title: cfg.title,
        description: cfg.description,
        category: cfg.category,
        rewardXp: cfg.rewardXp,
        rewardLp: cfg.rewardLp,
        enabled: cfg.enabled,
        maxPerUser: cfg.maxPerUser,
        cooldownSeconds: cfg.cooldownSeconds,
        startsAt: cfg.startsAt,
        endsAt: cfg.endsAt,
        conditions: cfg.conditions,
        createdAt: cfg.createdAt,
        updatedAt: cfg.updatedAt,
      });
    }
  }

  return result;
}

export async function updateRewardConfig(
  actorId: string | null,
  input: {
    key: string;
    title?: string;
    description?: string;
    category?: string;
    rewardXp?: number;
    rewardLp: number;
    enabled: boolean;
    maxPerUser?: number | null;
    cooldownSeconds?: number | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
    reason?: string;
  },
) {
  if (!Number.isInteger(input.rewardLp) || input.rewardLp < 0) {
    throw new RangeError("Il valore LP deve essere un intero maggiore o uguale a 0.");
  }
  const rewardXp = input.rewardXp ?? 0;
  if (!Number.isInteger(rewardXp) || rewardXp < 0) {
    throw new RangeError("Il valore XP deve essere un intero maggiore o uguale a 0.");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.economyRewardConfig.findUnique({
      where: { key: input.key },
    });

    const fallback = DEFAULT_REWARD_CONFIGS[input.key];
    const oldValue = existing ? existing.rewardLp : (fallback?.rewardLp ?? 0);
    const oldXp = existing ? existing.rewardXp : (fallback?.rewardXp ?? 0);
    const oldEnabled = existing ? existing.enabled : (fallback?.enabled ?? true);
    const title = input.title ?? existing?.title ?? fallback?.title ?? input.key;
    const description = input.description ?? existing?.description ?? fallback?.description ?? null;
    const category = input.category ?? existing?.category ?? fallback?.category ?? "general";
    const maxPerUser =
      input.maxPerUser !== undefined ? input.maxPerUser : (existing?.maxPerUser ?? fallback?.maxPerUser ?? null);
    const cooldownSeconds =
      input.cooldownSeconds !== undefined
        ? input.cooldownSeconds
        : (existing?.cooldownSeconds ?? fallback?.cooldownSeconds ?? null);
    const startsAt = input.startsAt !== undefined ? input.startsAt : (existing?.startsAt ?? null);
    const endsAt = input.endsAt !== undefined ? input.endsAt : (existing?.endsAt ?? null);

    const config = await tx.economyRewardConfig.upsert({
      where: { key: input.key },
      create: {
        key: input.key,
        title,
        description,
        category,
        rewardXp,
        rewardLp: input.rewardLp,
        enabled: input.enabled,
        maxPerUser,
        cooldownSeconds,
        startsAt,
        endsAt,
      },
      update: {
        title,
        description,
        category,
        rewardXp,
        rewardLp: input.rewardLp,
        enabled: input.enabled,
        maxPerUser,
        cooldownSeconds,
        startsAt,
        endsAt,
      },
    });

    await tx.economyConfigHistory.create({
      data: {
        configId: config.id,
        actorId,
        oldValue,
        newValue: input.rewardLp,
        oldXp,
        newXp: rewardXp,
        oldEnabled,
        newEnabled: input.enabled,
        reason: input.reason ?? "Aggiornamento da Control Center",
      },
    });

    if (actorId) {
      await tx.auditLog.create({
        data: {
          actorId,
          action: "ECONOMY_CONFIG_UPDATE",
          entityType: "EconomyRewardConfig",
          entityId: config.id,
          metadata: {
            key: config.key,
            oldValue,
            newValue: input.rewardLp,
            oldXp,
            newXp: rewardXp,
            oldEnabled,
            newEnabled: input.enabled,
            reason: input.reason,
          },
        },
      });
    }

    return config;
  });
}

export async function createRewardConfig(
  actorId: string | null,
  input: {
    key: string;
    title: string;
    description?: string;
    category?: string;
    rewardXp?: number;
    rewardLp: number;
    enabled?: boolean;
    maxPerUser?: number | null;
    cooldownSeconds?: number | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
    reason?: string;
  },
) {
  const key = input.key.trim().toLowerCase().replace(/\s+/g, ".");
  if (!/^[a-z0-9]+([._-][a-z0-9]+)*$/.test(key)) {
    throw new RangeError("La chiave deve usare solo lettere, numeri, punto, trattino o underscore.");
  }

  const existing = await prisma.economyRewardConfig.findUnique({ where: { key } });
  if (existing || DEFAULT_REWARD_CONFIGS[key]) {
    throw new RangeError("Esiste già una fonte con questa chiave.");
  }

  return updateRewardConfig(actorId, {
    key,
    title: input.title,
    description: input.description,
    category: input.category ?? "custom",
    rewardXp: input.rewardXp ?? 0,
    rewardLp: input.rewardLp,
    enabled: input.enabled ?? true,
    maxPerUser: input.maxPerUser ?? null,
    cooldownSeconds: input.cooldownSeconds ?? null,
    startsAt: input.startsAt ?? null,
    endsAt: input.endsAt ?? null,
    reason: input.reason ?? "Nuova fonte da Control Center",
  });
}
