import "server-only";

import { env } from "@/env";

import { getRewardConfig } from "@/features/rewards/server";

import type { ReferralCompletionEvent } from "../lib/referral-domain";

export type ReferralProgramConfig = {
  completionEvent: ReferralCompletionEvent | null;
};

export function getReferralProgramConfig(): ReferralProgramConfig {
  return {
    completionEvent: env.REFERRAL_COMPLETION_EVENT ?? null,
  };
}

export function isReferralCompletionConfigured(config: ReferralProgramConfig = getReferralProgramConfig()) {
  return Boolean(config.completionEvent);
}

/** @deprecated Use isReferralCompletionConfigured plus Economy sources. */
export function isReferralProgramConfigured(config: ReferralProgramConfig = getReferralProgramConfig()) {
  return isReferralCompletionConfigured(config);
}

export async function getReferralEconomyRewards() {
  const [inviter, invitee] = await Promise.all([
    getRewardConfig("referral.inviter"),
    getRewardConfig("referral.invitee"),
  ]);

  const referrerRewardLp = inviter.enabled ? inviter.rewardLp : 0;
  const inviteeRewardLp = invitee.enabled ? invitee.rewardLp : 0;
  const referrerRewardXp = inviter.enabled ? inviter.rewardXp : 0;
  const inviteeRewardXp = invitee.enabled ? invitee.rewardXp : 0;
  const rewardsReady =
    (referrerRewardLp > 0 || referrerRewardXp > 0) && (inviteeRewardLp > 0 || inviteeRewardXp > 0);

  return {
    inviter,
    invitee,
    referrerRewardLp,
    inviteeRewardLp,
    referrerRewardXp,
    inviteeRewardXp,
    rewardsReady,
    configured: isReferralCompletionConfigured() && rewardsReady,
  };
}
