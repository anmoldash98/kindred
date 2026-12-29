import type { UpcomingContactDate } from '@/domain/dates/upcoming';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders/types';

import {
  buildDesiredNotifications,
  buildNotificationPlan,
  reconcileNotifications,
} from '../notification-scheduler';

const event: UpcomingContactDate = {
  key: 'sarah:birthday',
  person: {
    contactId: 'sarah',
    displayName: 'Sarah Chen',
    givenName: 'Sarah',
    birthday: { month: 8, day: 12, year: 1992 },
    importantDates: [],
  },
  label: '34th Birthday',
  date: { month: 8, day: 12, year: 1992 },
  occurrence: new Date(2026, 7, 12),
  daysUntil: 4,
  type: 'birthday',
  source: 'system_contact',
};

describe('notification schedule', () => {
  it('creates the configured lead-time and day-of reminders', () => {
    const schedule = buildDesiredNotifications(
      [event],
      DEFAULT_REMINDER_SETTINGS,
      new Date(2026, 7, 8, 8),
    );

    expect(schedule.map((item) => item.scheduledFor)).toEqual([
      new Date(2026, 7, 10, 9),
      new Date(2026, 7, 12, 9),
    ]);
  });

  it('supports independently disabling either reminder', () => {
    const schedule = buildDesiredNotifications(
      [event],
      { ...DEFAULT_REMINDER_SETTINGS, advanceEnabled: false },
      new Date(2026, 7, 8, 8),
    );
    expect(schedule).toHaveLength(1);
    expect(schedule[0].offset).toBe(0);
  });

  it('does not schedule reminders in the past', () => {
    expect(
      buildDesiredNotifications([event], DEFAULT_REMINDER_SETTINGS, new Date(2026, 7, 12, 10)),
    ).toEqual([]);
  });

  it('does not duplicate notifications whose keys already exist', () => {
    const desired = buildDesiredNotifications(
      [event],
      DEFAULT_REMINDER_SETTINGS,
      new Date(2026, 7, 8, 8),
    );
    const result = reconcileNotifications(desired, [
      { identifier: 'existing-advance', key: desired[0].key },
      { identifier: 'existing-day-of', key: desired[1].key },
    ]);
    expect(result).toEqual({ staleIdentifiers: [], missing: [] });
  });

  it('cancels stale reminders after preference changes', () => {
    const original = buildDesiredNotifications(
      [event],
      DEFAULT_REMINDER_SETTINGS,
      new Date(2026, 7, 8, 8),
    );
    const changed = buildDesiredNotifications(
      [event],
      { ...DEFAULT_REMINDER_SETTINGS, daysBefore: 1 },
      new Date(2026, 7, 8, 8),
    );
    const result = reconcileNotifications(changed, [
      { identifier: 'old-advance', key: original[0].key },
      { identifier: 'day-of', key: original[1].key },
    ]);
    expect(result.staleIdentifiers).toEqual(['old-advance']);
    expect(result.missing).toHaveLength(1);
    expect(result.missing[0].offset).toBe(1);
  });

  it('replaces reminders when a contact date changes', () => {
    const original = buildDesiredNotifications(
      [event],
      DEFAULT_REMINDER_SETTINGS,
      new Date(2026, 7, 8, 8),
    );
    const changedEvent = { ...event, occurrence: new Date(2026, 7, 20), daysUntil: 12 };
    const changed = buildDesiredNotifications(
      [changedEvent],
      DEFAULT_REMINDER_SETTINGS,
      new Date(2026, 7, 8, 8),
    );
    const result = reconcileNotifications(
      changed,
      original.map((item, index) => ({ identifier: `old-${index}`, key: item.key })),
    );
    expect(result.staleIdentifiers).toEqual(['old-0', 'old-1']);
    expect(result.missing).toHaveLength(2);
  });

  it('applies a per-person override without changing global defaults', () => {
    const desired = buildDesiredNotifications(
      [event],
      DEFAULT_REMINDER_SETTINGS,
      new Date(2026, 7, 8, 8),
      {
        sarah: {
          ...DEFAULT_REMINDER_SETTINGS,
          daysBefore: 3,
          dayOfEnabled: false,
          notificationHour: 14,
        },
      },
    );
    expect(desired).toHaveLength(1);
    expect(desired[0]).toMatchObject({ offset: 3, scheduledFor: new Date(2026, 7, 9, 14) });
  });

  it('caps scheduled notifications to the 60 soonest for iOS limits', () => {
    const manyEvents: UpcomingContactDate[] = Array.from({ length: 45 }, (_, index) => {
      const occurrence = new Date(2026, 7, 10 + index);
      return {
        ...event,
        key: `person-${index}:birthday`,
        person: { ...event.person, contactId: `person-${index}` },
        occurrence,
        daysUntil: index + 2,
      };
    });
    const desired = buildDesiredNotifications(
      manyEvents,
      DEFAULT_REMINDER_SETTINGS,
      new Date(2026, 7, 1, 8),
    );
    expect(desired).toHaveLength(60);
    for (let index = 1; index < desired.length; index += 1) {
      expect(desired[index].scheduledFor.getTime()).toBeGreaterThanOrEqual(
        desired[index - 1].scheduledFor.getTime(),
      );
    }
  });

  it('reschedules existing reminders when the notification hour changes', () => {
    const now = new Date(2026, 7, 8, 8);
    const at9 = buildDesiredNotifications([event], DEFAULT_REMINDER_SETTINGS, now);
    const at8 = buildDesiredNotifications(
      [event],
      { ...DEFAULT_REMINDER_SETTINGS, notificationHour: 8 },
      new Date(2026, 7, 8, 7),
    );
    expect(at8.map((item) => item.scheduledFor)).toEqual([
      new Date(2026, 7, 10, 8),
      new Date(2026, 7, 12, 8),
    ]);

    const result = reconcileNotifications(
      at8,
      at9.map((item, index) => ({ identifier: `nine-${index}`, key: item.key })),
    );
    expect(result.staleIdentifiers).toEqual(['nine-0', 'nine-1']);
    expect(result.missing).toHaveLength(2);
  });

  it('refreshes a reminder when the contact is renamed', () => {
    const now = new Date(2026, 7, 8, 8);
    const before = buildDesiredNotifications([event], DEFAULT_REMINDER_SETTINGS, now);
    const renamed = {
      ...event,
      person: { ...event.person, givenName: 'Sara', displayName: 'Sara Chen' },
    };
    const after = buildDesiredNotifications([renamed], DEFAULT_REMINDER_SETTINGS, now);
    const result = reconcileNotifications(
      after,
      before.map((item, index) => ({ identifier: `old-${index}`, key: item.key })),
    );
    expect(result.staleIdentifiers).toEqual(['old-0', 'old-1']);
    expect(after[0].title).toContain('Sara');
  });

  describe('refresh nudge', () => {
    const manyEvents: UpcomingContactDate[] = Array.from({ length: 90 }, (_, index) => ({
      ...event,
      key: `person-${index}:birthday`,
      person: { ...event.person, contactId: `person-${index}` },
      occurrence: new Date(2026, 7, 10 + index),
      daysUntil: index + 2,
    }));

    it('is not scheduled when every reminder fits', () => {
      const plan = buildNotificationPlan(
        [event],
        DEFAULT_REMINDER_SETTINGS,
        new Date(2026, 7, 8, 8),
      );
      expect(plan.refreshNudge).toBeUndefined();
    });

    it('is scheduled shortly before the reminder window runs out', () => {
      const plan = buildNotificationPlan(
        manyEvents,
        DEFAULT_REMINDER_SETTINGS,
        new Date(2026, 7, 1, 8),
      );
      expect(plan.reminders).toHaveLength(60);
      const nudge = plan.refreshNudge;
      expect(nudge).toBeDefined();
      const windowEnd = plan.reminders[plan.reminders.length - 1].scheduledFor;
      expect(nudge!.scheduledFor.getTime()).toBeGreaterThan(Date.now() - 1e12);
      expect(nudge!.scheduledFor.getTime()).toBeLessThan(windowEnd.getTime());
      expect(nudge!.scheduledFor.getTime()).toBeGreaterThan(
        plan.reminders[0].scheduledFor.getTime(),
      );
    });

    it('moves forward after a top-up so the key changes with the window', () => {
      const early = buildNotificationPlan(
        manyEvents,
        DEFAULT_REMINDER_SETTINGS,
        new Date(2026, 7, 1, 8),
      );
      const later = buildNotificationPlan(
        manyEvents,
        DEFAULT_REMINDER_SETTINGS,
        new Date(2026, 8, 1, 8),
      );
      expect(later.refreshNudge!.key).not.toEqual(early.refreshNudge!.key);
      expect(later.refreshNudge!.scheduledFor.getTime()).toBeGreaterThan(
        early.refreshNudge!.scheduledFor.getTime(),
      );
    });
  });
});
