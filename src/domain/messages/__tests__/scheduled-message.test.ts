import type { UpcomingContactDate } from '@/domain/dates/upcoming';

import {
  buildMessagesAppUrl,
  defaultScheduledDateFor,
  formatScheduledDateTime,
  isEligibleForIMessageSendLater,
  isScheduledMessageDue,
  sanitizeSmsRecipient,
  sortScheduledMessages,
  type ScheduledMessage,
} from '../scheduled-message';

const now = new Date(2026, 11, 15, 10, 0, 0);

describe('scheduled messages domain', () => {
  it('checks the 14-day Apple Messages Send Later window', () => {
    const inOneWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const inFourteenDays = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const inFifteenDays = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
    const inPast = new Date(now.getTime() - 60 * 1000);

    expect(isEligibleForIMessageSendLater(inOneWeek, now)).toBe(true);
    expect(isEligibleForIMessageSendLater(inFourteenDays, now)).toBe(true);
    expect(isEligibleForIMessageSendLater(inFifteenDays, now)).toBe(false);
    expect(isEligibleForIMessageSendLater(inPast, now)).toBe(false);
  });

  it('builds platform-appropriate sms URLs with encoded message bodies', () => {
    expect(sanitizeSmsRecipient('+1 (555) 234-5678')).toBe('+15552345678');
    expect(sanitizeSmsRecipient('(555) 234-5678')).toBe('5552345678');

    expect(buildMessagesAppUrl('+1 (555) 234-5678', 'Happy birthday, Sarah! 🎉', 'ios')).toBe(
      'sms:+15552345678&body=Happy%20birthday%2C%20Sarah!%20%F0%9F%8E%89',
    );
    expect(buildMessagesAppUrl('555-234-5678', 'See you soon & safe travels!', 'android')).toBe(
      'sms:5552345678?body=See%20you%20soon%20%26%20safe%20travels!',
    );
    expect(buildMessagesAppUrl(undefined, 'Hey there', 'ios')).toBe('sms:&body=Hey%20there');
  });

  it('defaults to the next upcoming event date, or 1 week out when none exist', () => {
    const event: UpcomingContactDate = {
      key: 'sarah:birthday',
      person: {
        contactId: 'sarah',
        displayName: 'Sarah Chen',
        givenName: 'Sarah',
        birthday: { month: 12, day: 22 },
        importantDates: [],
      },
      label: 'Birthday',
      date: { month: 12, day: 22 },
      occurrence: new Date(2026, 11, 22),
      daysUntil: 7,
      type: 'birthday',
      source: 'system_contact',
    };

    expect(defaultScheduledDateFor([event], 9, now)).toEqual(new Date(2026, 11, 22, 9, 0, 0, 0));
    expect(defaultScheduledDateFor([], 9, now)).toEqual(new Date(2026, 11, 22, 9, 0, 0, 0));
  });

  it('detects due scheduled messages only while status is scheduled', () => {
    const pastIso = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
    const futureIso = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

    expect(isScheduledMessageDue({ status: 'scheduled', scheduledFor: pastIso }, now)).toBe(true);
    expect(isScheduledMessageDue({ status: 'scheduled', scheduledFor: futureIso }, now)).toBe(
      false,
    );
    expect(isScheduledMessageDue({ status: 'sent', scheduledFor: pastIso }, now)).toBe(false);
    expect(isScheduledMessageDue({ status: 'handed_off', scheduledFor: pastIso }, now)).toBe(false);
  });

  it('formats Today, Tomorrow, and future scheduled dates cleanly', () => {
    expect(formatScheduledDateTime(new Date(2026, 11, 15, 14, 30), now)).toMatch(/^Today at /);
    expect(formatScheduledDateTime(new Date(2026, 11, 16, 9, 0), now)).toMatch(/^Tomorrow at /);
    expect(formatScheduledDateTime(new Date(2026, 11, 22, 9, 0), now)).toContain('at ');
  });

  it('sorts scheduled before handed_off before sent, chronologically within each group', () => {
    const base: Omit<ScheduledMessage, 'id' | 'status' | 'scheduledFor'> = {
      contactId: 'sarah',
      contactName: 'Sarah',
      body: 'Hi',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    const sorted = sortScheduledMessages([
      {
        ...base,
        id: 'sent-1',
        status: 'sent',
        scheduledFor: new Date(2026, 11, 16, 9).toISOString(),
      },
      {
        ...base,
        id: 'sched-late',
        status: 'scheduled',
        scheduledFor: new Date(2026, 11, 25, 9).toISOString(),
      },
      {
        ...base,
        id: 'handed-1',
        status: 'handed_off',
        scheduledFor: new Date(2026, 11, 17, 9).toISOString(),
      },
      {
        ...base,
        id: 'sched-early',
        status: 'scheduled',
        scheduledFor: new Date(2026, 11, 18, 9).toISOString(),
      },
    ]);
    expect(sorted.map((item) => item.id)).toEqual([
      'sched-early',
      'sched-late',
      'handed-1',
      'sent-1',
    ]);
  });
});
