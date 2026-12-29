import { getKindredDatabase } from '@/database/client';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/domain/reminders/types';

interface SettingsRow {
  days_before: number;
  advance_enabled: number;
  day_of_enabled: number;
  notification_hour: number;
}

export async function loadReminderSettings(): Promise<ReminderSettings> {
  const db = await getKindredDatabase();
  const row = await db.getFirstAsync<SettingsRow>(
    'SELECT days_before, advance_enabled, day_of_enabled, notification_hour FROM reminder_settings WHERE id = 1',
  );
  if (!row) return DEFAULT_REMINDER_SETTINGS;
  return {
    daysBefore: row.days_before,
    advanceEnabled: row.advance_enabled === 1,
    dayOfEnabled: row.day_of_enabled === 1,
    notificationHour: row.notification_hour,
  };
}

export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  const db = await getKindredDatabase();
  await db.runAsync(
    `UPDATE reminder_settings
     SET days_before = ?, advance_enabled = ?, day_of_enabled = ?, notification_hour = ?
     WHERE id = 1`,
    settings.daysBefore,
    settings.advanceEnabled ? 1 : 0,
    settings.dayOfEnabled ? 1 : 0,
    settings.notificationHour,
  );
}
