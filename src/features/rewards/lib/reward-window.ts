export function isRewardOutsideWindow(
  reward: { startsAt: Date | string | null; endsAt: Date | string | null },
  now = new Date(),
) {
  const startsAt = reward.startsAt ? new Date(reward.startsAt) : null;
  const endsAt = reward.endsAt ? new Date(reward.endsAt) : null;
  return Boolean((startsAt && now < startsAt) || (endsAt && now > endsAt));
}
