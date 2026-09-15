import { redirect } from "next/navigation";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapabilityForPage } from "@/features/auth/server/guards";
import {
  getAllRedemptions,
  getAllRewardConfigs,
  getEconomyLevels,
  getEconomyOverview,
  getEconomyTransactions,
  getFantaRewardRules,
  getRewardsCatalog,
} from "@/features/rewards/server";
import { prisma } from "@/lib/prisma";
import { EconomyControlCenter } from "@/features/economy";

export const dynamic = "force-dynamic";

export default async function EconomyControlCenterPage() {
  const user = await requireCapabilityForPage(CAPABILITY.economyOverview);
  if (!user) redirect("/login");

  const [overview, configs, history, rewards, redemptions, levels, fantaRules, transactions] =
    await Promise.all([
      getEconomyOverview(),
      getAllRewardConfigs(),
      prisma.economyConfigHistory.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          actor: { select: { name: true, surname: true, email: true } },
          config: { select: { key: true, title: true } },
        },
      }),
      getRewardsCatalog({ includeInactive: true }),
      getAllRedemptions({ limit: 50 }),
      getEconomyLevels(),
      getFantaRewardRules(),
      getEconomyTransactions({ limit: 80 }),
    ]);

  return (
    <EconomyControlCenter
      initialData={{
        overview: {
          ...overview,
          recentTransactions: overview.recentTransactions.map((row) => ({
            ...row,
            createdAt: row.createdAt.toISOString(),
          })),
        },
        configs: configs.map((row) => ({
          id: row.id,
          key: row.key,
          title: row.title,
          description: row.description,
          category: row.category,
          rewardXp: row.rewardXp,
          rewardLp: row.rewardLp,
          enabled: row.enabled,
          maxPerUser: row.maxPerUser,
          cooldownSeconds: row.cooldownSeconds,
        })),
        history: history.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        rewards: rewards.map((row) => ({
          ...row,
          startsAt: row.startsAt?.toISOString() ?? null,
          endsAt: row.endsAt?.toISOString() ?? null,
        })),
        redemptions: redemptions.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        levels: levels.map((row) => ({
          id: row.id,
          level: row.level,
          xpRequired: row.xpRequired,
          name: row.name,
          badgeId: row.badgeId,
          active: row.active,
          sortOrder: row.sortOrder,
          badge: row.badge,
        })),
        fantaRules: fantaRules.map((row) => ({
          id: row.id,
          key: row.key,
          title: row.title,
          description: row.description,
          scope: row.scope,
          placement: row.placement,
          topN: row.topN,
          rewardXp: row.rewardXp,
          rewardLp: row.rewardLp,
          enabled: row.enabled,
        })),
        transactions: transactions.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        })),
      }}
    />
  );
}
