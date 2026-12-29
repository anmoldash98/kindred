import {
  AndroidImportance,
  IosAuthorizationStatus,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type NotificationPermissionsStatus,
} from 'expo-notifications';
import { Platform } from 'react-native';

import type { UpcomingContactDate } from '@/domain/dates/upcoming';
import type { ScheduledMessage } from '@/domain/messages/scheduled-message';
import type { ReminderSettings } from '@/domain/reminders/types';

const KINDRED_MARKER = 'kindred-reminder';
export const SCHEDULED_MESSAGE_MARKER = 'kindred-scheduled-message';
const HORIZON_DAYS = 365;
// iOS strictly caps scheduled local notifications at 64 per app. Kindred uses up to 60 for
// real reminders and keeps the rest of the budget for one "open Kindred" refresh nudge and
// user-scheduled message reminders.
const MAX_SCHEDULED_NOTIFICATIONS = 60;
const BASE_SPARE_NOTIFICATION_SLOTS = 3;
export const MAX_SCHEDULED_MESSAGE_NOTIFICATIONS = 12;
// How many reminders before the end of the scheduled window the refresh nudge should fire.
const REFRESH_NUDGE_LEAD_REMINDERS = 8;
const HOUR_MS = 60 * 60 * 1000;

export type NotificationPermissionStatus = 'granted' | 'denied' | 'undetermined';

export interface ScheduledContent {
  key: string;
  scheduledFor: Date;
  title: string;
  body: string;
}

export interface DesiredNotification extends ScheduledContent {
  event: UpcomingContactDate;
  offset: number;
}

export interface DesiredScheduledMessageNotification extends ScheduledContent {
  message: ScheduledMessage;
}

export interface ScheduledMessageNotificationPayload {
  scheduledMessageId: string;
  contactId: string;
}

export interface NotificationPlan {
  reminders: DesiredNotification[];
  /**
   * Set only when there are more reminders than iOS lets us schedule. It fires shortly before
   * the scheduled window runs out so the user is nudged to reopen Kindred and top it up.
   */
  refreshNudge?: ScheduledContent;
}

export interface ExistingKindredNotification {
  identifier: string;
  key?: string;
}

let notificationHandlerConfigured = false;

function ensureNotificationHandler(): void {
  if (notificationHandlerConfigured) return;
  notificationHandlerConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

// The status check is a read that should answer almost instantly. On the iPhone Duo simulator
// it has been seen never to resolve, which held the app on its splash screen indefinitely.
const PERMISSION_STATUS_TIMEOUT_MS = 3000;

/**
 * Reads the notification permission without prompting. If iOS does not answer in time, it
 * reports `undetermined` so startup can continue; the next check (e.g. on focus) retries.
 */
export async function getNotificationPermissionStatus(
  timeoutMs: number = PERMISSION_STATUS_TIMEOUT_MS,
): Promise<NotificationPermissionStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });
  try {
    const response = await Promise.race([getPermissionsAsync(), timeout]);
    return response === 'timeout' ? 'undetermined' : interpretNotificationPermission(response);
  } finally {
    clearTimeout(timer);
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermissionStatus> {
  ensureNotificationHandler();
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync('kindred-reminders', {
      name: 'Kindred reminders',
      importance: AndroidImportance.DEFAULT,
    });
  }
  const response = await requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true },
  });
  return interpretNotificationPermission(response);
}

export function interpretNotificationPermission(
  response: NotificationPermissionsStatus,
): NotificationPermissionStatus {
  const iosStatus = response.ios?.status;
  if (
    response.granted ||
    iosStatus === IosAuthorizationStatus.AUTHORIZED ||
    iosStatus === IosAuthorizationStatus.PROVISIONAL ||
    iosStatus === IosAuthorizationStatus.EPHEMERAL
  ) {
    return 'granted';
  }
  if (iosStatus === IosAuthorizationStatus.NOT_DETERMINED || response.status === 'undetermined') {
    return 'undetermined';
  }
  return response.canAskAgain ? 'undetermined' : 'denied';
}

function notificationCopy(
  event: UpcomingContactDate,
  offset: number,
): { title: string; body: string } {
  const name = event.person.givenName || event.person.displayName;
  if (offset === 0) {
    return {
      title: `It's ${name}'s ${event.label} 🎉`,
      body: 'A thoughtful message can mean a lot.',
    };
  }
  const unit = offset === 1 ? 'day' : 'days';
  return {
    title: `${name}'s ${event.label} is in ${offset} ${unit}`,
    body: 'Maybe start thinking about a message or gift.',
  };
}

function hashText(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/**
 * A key identifies exactly what a scheduled notification will do: which date it belongs to, the
 * precise moment it fires (so changing the reminder hour reschedules it), and what it says (so
 * renaming a contact refreshes it). Anything that matches an existing key is left untouched.
 */
function collectNotifications(
  events: UpcomingContactDate[],
  globalSettings: ReminderSettings,
  now: Date,
  overrides: Record<string, ReminderSettings>,
): DesiredNotification[] {
  return events
    .flatMap((event) => {
      const settings = overrides[event.person.contactId] ?? globalSettings;
      return [
        ...(settings.advanceEnabled ? [settings.daysBefore] : []),
        ...(settings.dayOfEnabled ? [0] : []),
      ].flatMap((offset): DesiredNotification[] => {
        const scheduledFor = new Date(
          event.occurrence.getFullYear(),
          event.occurrence.getMonth(),
          event.occurrence.getDate() - offset,
          settings.notificationHour,
        );
        if (scheduledFor <= now || event.daysUntil > HORIZON_DAYS) return [];
        const copy = notificationCopy(event, offset);
        return [
          {
            key: [
              event.key,
              event.occurrence.getFullYear(),
              offset,
              scheduledFor.getTime(),
              hashText(`${copy.title}\n${copy.body}`),
            ].join(':'),
            event,
            offset,
            scheduledFor,
            ...copy,
          },
        ];
      });
    })
    .sort((left, right) => left.scheduledFor.getTime() - right.scheduledFor.getTime());
}

export function buildNotificationPlan(
  events: UpcomingContactDate[],
  globalSettings: ReminderSettings,
  now: Date,
  overrides: Record<string, ReminderSettings> = {},
  reservedSlots = 0,
): NotificationPlan {
  const extraReserved = Math.max(
    0,
    Math.min(MAX_SCHEDULED_MESSAGE_NOTIFICATIONS, reservedSlots) - BASE_SPARE_NOTIFICATION_SLOTS,
  );
  const maxReminders = Math.max(20, MAX_SCHEDULED_NOTIFICATIONS - extraReserved);
  const all = collectNotifications(events, globalSettings, now, overrides);
  const reminders = all.slice(0, maxReminders);
  if (all.length <= maxReminders) return { reminders };

  const anchor = reminders[Math.max(0, reminders.length - REFRESH_NUDGE_LEAD_REMINDERS)];
  const scheduledFor = new Date(anchor.scheduledFor.getTime() + HOUR_MS);
  return {
    reminders,
    refreshNudge: {
      key: `refresh-nudge:${scheduledFor.getTime()}`,
      scheduledFor,
      title: 'Keep your reminders going',
      body: 'Open Kindred so your upcoming birthdays and dates keep reminding you.',
    },
  };
}

function previewMessageBody(body: string, maxLength = 110): string {
  const singleLine = body.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLength) return singleLine;
  return `${singleLine.slice(0, maxLength - 1).trimEnd()}…`;
}

export function buildScheduledMessageNotifications(
  messages: ScheduledMessage[],
  now: Date = new Date(),
): DesiredScheduledMessageNotification[] {
  return messages
    .filter((message) => message.status === 'scheduled')
    .map((message) => ({ message, scheduledFor: new Date(message.scheduledFor) }))
    .filter(({ scheduledFor }) => !Number.isNaN(scheduledFor.getTime()) && scheduledFor > now)
    .sort((left, right) => left.scheduledFor.getTime() - right.scheduledFor.getTime())
    .slice(0, MAX_SCHEDULED_MESSAGE_NOTIFICATIONS)
    .map(({ message, scheduledFor }) => {
      const firstName = message.contactName.trim().split(/\s+/)[0] || message.contactName;
      const title = `Time to text ${firstName} 💬`;
      const body = previewMessageBody(message.body) || 'Tap to open your drafted message.';
      return {
        key: [
          'scheduled-message',
          message.id,
          scheduledFor.getTime(),
          hashText(`${title}\n${body}`),
        ].join(':'),
        scheduledFor,
        title,
        body,
        message,
      };
    });
}

export function extractScheduledMessageNotificationData(
  data: unknown,
): ScheduledMessageNotificationPayload | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const record = data as Record<string, unknown>;
  if (record.kindredMarker !== SCHEDULED_MESSAGE_MARKER) return undefined;
  if (typeof record.scheduledMessageId !== 'string' || typeof record.contactId !== 'string') {
    return undefined;
  }
  return {
    scheduledMessageId: record.scheduledMessageId,
    contactId: record.contactId,
  };
}

export function buildDesiredNotifications(
  events: UpcomingContactDate[],
  globalSettings: ReminderSettings,
  now: Date,
  overrides: Record<string, ReminderSettings> = {},
): DesiredNotification[] {
  return buildNotificationPlan(events, globalSettings, now, overrides).reminders;
}

export function reconcileNotifications<T extends { key: string }>(
  desired: T[],
  existing: ExistingKindredNotification[],
): { staleIdentifiers: string[]; missing: T[] } {
  const desiredKeys = new Set(desired.map((item) => item.key));
  const existingKeys = new Set(
    existing.map((item) => item.key).filter((key): key is string => typeof key === 'string'),
  );
  return {
    staleIdentifiers: existing
      .filter((item) => !item.key || !desiredKeys.has(item.key))
      .map((item) => item.identifier),
    missing: desired.filter((item) => !existingKeys.has(item.key)),
  };
}

// Foreground syncs and background refreshes can overlap. Each one reads what is scheduled and
// then changes it, so running them concurrently would schedule duplicates. Run them one at a time.
let synchronizationQueue: Promise<unknown> = Promise.resolve();

export function synchronizeNotifications(
  events: UpcomingContactDate[],
  settings: ReminderSettings,
  now = new Date(),
  overrides: Record<string, ReminderSettings> = {},
  reservedSlots = 0,
): Promise<number> {
  const run = synchronizationQueue.then(() =>
    performSynchronization(events, settings, now, overrides, reservedSlots),
  );
  synchronizationQueue = run.catch(() => {});
  return run;
}

export function synchronizeScheduledMessageNotifications(
  messages: ScheduledMessage[],
  now = new Date(),
): Promise<number> {
  const run = synchronizationQueue.then(() =>
    performScheduledMessageSynchronization(messages, now),
  );
  synchronizationQueue = run.catch(() => {});
  return run;
}

async function performSynchronization(
  events: UpcomingContactDate[],
  settings: ReminderSettings,
  now: Date,
  overrides: Record<string, ReminderSettings>,
  reservedSlots: number,
): Promise<number> {
  ensureNotificationHandler();
  const plan = buildNotificationPlan(events, settings, now, overrides, reservedSlots);
  const desired: ScheduledContent[] = plan.refreshNudge
    ? [...plan.reminders, plan.refreshNudge]
    : plan.reminders;
  const scheduled = await getAllScheduledNotificationsAsync();
  const kindredScheduled = scheduled.filter(
    (item) => item.content.data?.kindredMarker === KINDRED_MARKER,
  );
  const reconciliation = reconcileNotifications(
    desired,
    kindredScheduled.map((item) => ({
      identifier: item.identifier,
      key:
        typeof item.content.data?.kindredKey === 'string'
          ? item.content.data.kindredKey
          : undefined,
    })),
  );

  await Promise.all(
    reconciliation.staleIdentifiers.map((identifier) =>
      cancelScheduledNotificationAsync(identifier),
    ),
  );

  await Promise.all(
    reconciliation.missing.map((item) =>
      scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: { kindredMarker: KINDRED_MARKER, kindredKey: item.key },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: item.scheduledFor,
          channelId: 'kindred-reminders',
        },
      }),
    ),
  );
  return plan.reminders.length;
}

async function performScheduledMessageSynchronization(
  messages: ScheduledMessage[],
  now: Date,
): Promise<number> {
  ensureNotificationHandler();
  const desired = buildScheduledMessageNotifications(messages, now);
  const scheduled = await getAllScheduledNotificationsAsync();
  const existing = scheduled.filter(
    (item) => item.content.data?.kindredMarker === SCHEDULED_MESSAGE_MARKER,
  );
  const reconciliation = reconcileNotifications(
    desired,
    existing.map((item) => ({
      identifier: item.identifier,
      key:
        typeof item.content.data?.kindredKey === 'string'
          ? item.content.data.kindredKey
          : undefined,
    })),
  );

  await Promise.all(
    reconciliation.staleIdentifiers.map((identifier) =>
      cancelScheduledNotificationAsync(identifier),
    ),
  );

  await Promise.all(
    reconciliation.missing.map((item) =>
      scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: {
            kindredMarker: SCHEDULED_MESSAGE_MARKER,
            kindredKey: item.key,
            scheduledMessageId: item.message.id,
            contactId: item.message.contactId,
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: item.scheduledFor,
          channelId: 'kindred-reminders',
        },
      }),
    ),
  );
  return desired.length;
}
