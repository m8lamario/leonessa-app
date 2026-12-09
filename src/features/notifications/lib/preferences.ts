export type NotificationPreferenceValues = {
  pushKickoff: boolean;
  pushGoals: boolean;
  pushResults: boolean;
  pushMarket: boolean;
  pushDeadlines: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferenceValues = {
  pushKickoff: true,
  pushGoals: true,
  pushResults: true,
  pushMarket: true,
  pushDeadlines: true,
};
