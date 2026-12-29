import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { loadCachedContacts } from '@/database/contacts-cache-repository';
import { hasCompletedOnboarding } from '@/database/onboarding-repository';
import {
  loadAllReminderOverrides,
  loadHiddenContactIds,
} from '@/database/person-preferences-repository';
import { loadReminderSettings } from '@/database/reminder-settings-repository';
import { loadAllScheduledMessages } from '@/database/scheduled-message-repository';
import { buildUpcomingDates } from '@/domain/dates/upcoming';
import { syncUpcomingDatesWidget } from '@/services/widgets/widget-sync';
import {
  buildScheduledMessageNotifications,
  getNotificationPermissionStatus,
  synchronizeNotifications,
  synchronizeScheduledMessageNotifications,
} from '@/services/notifications/notification-scheduler';

export const REMINDER_REFRESH_TASK = 'kindred-refresh-reminders';

/**
 * Tops up scheduled reminders and the Home Screen widget from what Kindred already has on the
 * device (the cached contacts and saved preferences), without opening the app or touching
 * Contacts. iOS only keeps 64 scheduled notifications, so people with many dates rely on this to
 * keep reminders flowing. Returns false when there was nothing to do.
 */
export async function refreshRemindersFromStoredData(now = new Date()): Promise<boolean> {
  const [cached, settings, overrides, hiddenIds, onboarded, permission, scheduledMessages] =
    await Promise.all([
      loadCachedContacts(),
      loadReminderSettings(),
      loadAllReminderOverrides(),
      loadHiddenContactIds(),
      hasCompletedOnboarding(),
      getNotificationPermissionStatus(),
      loadAllScheduledMessages(),
    ]);
  if (!cached || !onboarded) return false;
  const visible = cached.people.filter((person) => !hiddenIds[person.contactId]);
  await syncUpcomingDatesWidget(visible, now);
  if (permission !== 'granted') return false;
  const reservedSlots = buildScheduledMessageNotifications(scheduledMessages, now).length;
  await synchronizeNotifications(
    buildUpcomingDates(visible, now),
    settings,
    now,
    overrides,
    reservedSlots,
  );
  await synchronizeScheduledMessageNotifications(scheduledMessages, now);
  return true;
}

// Task definitions must run at module scope so the task exists when iOS launches the app in
// the background; this module is imported from the root layout.
TaskManager.defineTask(REMINDER_REFRESH_TASK, async () => {
  try {
    await refreshRemindersFromStoredData();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Asks iOS to run the refresh periodically. Safe to call on every launch. */
export async function registerReminderRefresh(): Promise<void> {
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) {
    return;
  }
  if (await TaskManager.isTaskRegisteredAsync(REMINDER_REFRESH_TASK)) return;
  // iOS treats this as a minimum and usually runs the task overnight.
  await BackgroundTask.registerTaskAsync(REMINDER_REFRESH_TASK, { minimumInterval: 12 * 60 });
}
