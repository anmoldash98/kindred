import type { UpcomingContactDate } from '@/domain/dates/upcoming';
import type { ScheduledMessage } from '@/domain/messages/scheduled-message';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders/types';

import {
  buildScheduledMessageNotifications,
  extractScheduledMessageNotificationData,
  SCHEDULED_MESSAGE_MARKER,
  synchronizeNotifications,
  synchronizeScheduledMessageNotifications,
} from '../notification-scheduler';

// A fake of the iOS notification center: it remembers what is scheduled, like the real thing.
interface FakeRequest {
  identifier: string;
  content: { data?: Record<string, unknown> };
  trigger: { date: Date };
}
const mockCenter: FakeRequest[] = [];
let mockNextId = 0;

jest.mock('expo-notifications', () => ({
  ...jest.requireActual('expo-notifications'),
  setNotificationHandler: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(async () => {
    await Promise.resolve();
    return [...mockCenter];
  }),
  cancelScheduledNotificationAsync: jest.fn(async (identifier: string) => {
    const index = mockCenter.findIndex((item) => item.identifier === identifier);
    if (index >= 0) mockCenter.splice(index, 1);
  }),
  scheduleNotificationAsync: jest.fn(
    async (request: { content: FakeRequest['content']; trigger: { date: Date } }) => {
      mockNextId += 1;
      mockCenter.push({ identifier: `id-${mockNextId}`, ...request });
      return `id-${mockNextId}`;
    },
  ),
}));

function eventFor(index: number, daysUntil: number): UpcomingContactDate {
  return {
    key: `person-${index}:birthday`,
    person: {
      contactId: `person-${index}`,
      displayName: `Person ${index}`,
      givenName: `Person${index}`,
      birthday: { month: 8, day: 12 },
      importantDates: [],
    },
    label: 'Birthday',
    date: { month: 8, day: 12 },
    occurrence: new Date(2026, 7, 1 + daysUntil),
    daysUntil,
    type: 'birthday',
    source: 'system_contact',
  };
}

const now = new Date(2026, 7, 1, 7);

describe('synchronizeNotifications', () => {
  beforeEach(() => {
    mockCenter.length = 0;
    mockNextId = 0;
  });

  it('moves already-scheduled reminders to the new hour', async () => {
    const events = [eventFor(1, 5)];
    await synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now);
    expect(mockCenter.map((item) => item.trigger.date.getHours())).toEqual([9, 9]);

    await synchronizeNotifications(
      events,
      { ...DEFAULT_REMINDER_SETTINGS, notificationHour: 8 },
      now,
    );
    expect(mockCenter).toHaveLength(2);
    expect(mockCenter.map((item) => item.trigger.date.getHours())).toEqual([8, 8]);
  });

  it('does not reschedule anything when nothing changed', async () => {
    const events = [eventFor(1, 5)];
    await synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now);
    const before = mockCenter.map((item) => item.identifier);
    await synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now);
    expect(mockCenter.map((item) => item.identifier)).toEqual(before);
  });

  it('never leaves duplicates when two syncs overlap', async () => {
    const events = [eventFor(1, 5), eventFor(2, 6)];
    await Promise.all([
      synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now),
      synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now),
      synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now),
    ]);
    expect(mockCenter).toHaveLength(4);
  });

  it('stays within the iOS limit and tops the window up as time passes', async () => {
    const events = Array.from({ length: 100 }, (_, index) => eventFor(index, index + 2));
    await synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now);
    expect(mockCenter.length).toBeLessThanOrEqual(64);
    const reminders = (list: FakeRequest[]) =>
      list.filter(
        (item) => String(item.content.data?.kindredKey).startsWith('refresh-nudge') === false,
      );
    expect(reminders(mockCenter)).toHaveLength(60);
    expect(mockCenter.length).toBe(61);
    const firstWindowEnd = Math.max(
      ...reminders(mockCenter).map((item) => item.trigger.date.getTime()),
    );

    // A background refresh 30 days later: notifications that already fired are gone.
    const later = new Date(2026, 7, 31, 7);
    const remaining = mockCenter.filter((item) => item.trigger.date > later);
    mockCenter.length = 0;
    mockCenter.push(...remaining);
    const laterEvents = events.map((item) => ({ ...item, daysUntil: item.daysUntil - 30 }));
    await synchronizeNotifications(laterEvents, DEFAULT_REMINDER_SETTINGS, later);

    expect(mockCenter.length).toBeLessThanOrEqual(64);
    const laterEnd = Math.max(...reminders(mockCenter).map((item) => item.trigger.date.getTime()));
    expect(laterEnd).toBeGreaterThan(firstWindowEnd);
    expect(
      mockCenter.filter((item) =>
        String(item.content.data?.kindredKey).startsWith('refresh-nudge'),
      ),
    ).toHaveLength(1);
  });

  it('schedules, updates, and cancels scheduled-message notifications without exceeding 64 total', async () => {
    const events = Array.from({ length: 100 }, (_, index) => eventFor(index, index + 2));
    const messages: ScheduledMessage[] = Array.from({ length: 8 }, (_, index) => ({
      id: `msg-${index}`,
      contactId: `person-${index}`,
      contactName: `Person ${index}`,
      body: `Happy birthday Person ${index}!`,
      scheduledFor: new Date(2026, 7, 5 + index, 9).toISOString(),
      status: 'scheduled',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    }));

    const reservedSlots = buildScheduledMessageNotifications(messages, now).length;
    await synchronizeNotifications(events, DEFAULT_REMINDER_SETTINGS, now, {}, reservedSlots);
    await synchronizeScheduledMessageNotifications(messages, now);

    expect(mockCenter.length).toBeLessThanOrEqual(64);
    const messageRequests = mockCenter.filter(
      (item) => item.content.data?.kindredMarker === SCHEDULED_MESSAGE_MARKER,
    );
    expect(messageRequests).toHaveLength(8);
    expect(extractScheduledMessageNotificationData(messageRequests[0].content.data)).toEqual({
      scheduledMessageId: 'msg-0',
      contactId: 'person-0',
    });

    // Marking one sent cancels only that notification without touching birthday reminders.
    const updated = messages.map((item, index) =>
      index === 0 ? { ...item, status: 'sent' as const } : item,
    );
    await synchronizeScheduledMessageNotifications(updated, now);
    const afterSent = mockCenter.filter(
      (item) => item.content.data?.kindredMarker === SCHEDULED_MESSAGE_MARKER,
    );
    expect(afterSent).toHaveLength(7);
  });
});
