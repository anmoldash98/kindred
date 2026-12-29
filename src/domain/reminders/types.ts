export interface ReminderSettings {
  daysBefore: number;
  advanceEnabled: boolean;
  dayOfEnabled: boolean;
  notificationHour: number;
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  daysBefore: 2,
  advanceEnabled: true,
  dayOfEnabled: true,
  notificationHour: 9,
};
