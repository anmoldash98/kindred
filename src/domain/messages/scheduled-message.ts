import type { UpcomingContactDate } from '@/domain/dates/upcoming';

export type ScheduledMessageStatus = 'scheduled' | 'handed_off' | 'sent';

export interface ScheduledMessage {
  id: string;
  contactId: string;
  contactName: string;
  phoneNumber?: string;
  body: string;
  scheduledFor: string;
  status: ScheduledMessageStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledMessageInput {
  id?: string;
  contactId: string;
  contactName: string;
  phoneNumber?: string;
  body: string;
  scheduledFor: Date;
  status?: ScheduledMessageStatus;
}

/** Apple Messages native "Send Later" supports scheduling up to 14 days in advance. */
export const IMESSAGE_SEND_LATER_MAX_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;
const IMESSAGE_SEND_LATER_MAX_MS = IMESSAGE_SEND_LATER_MAX_DAYS * DAY_MS;

export function isEligibleForIMessageSendLater(
  scheduledFor: Date,
  now: Date = new Date(),
): boolean {
  const diffMs = scheduledFor.getTime() - now.getTime();
  return diffMs > 0 && diffMs <= IMESSAGE_SEND_LATER_MAX_MS;
}

export function isScheduledMessageDue(
  message: Pick<ScheduledMessage, 'status' | 'scheduledFor'>,
  now: Date = new Date(),
): boolean {
  if (message.status !== 'scheduled') return false;
  return new Date(message.scheduledFor).getTime() <= now.getTime();
}

export function isScheduledMessageUpcoming(
  message: Pick<ScheduledMessage, 'status' | 'scheduledFor'>,
  now: Date = new Date(),
): boolean {
  if (message.status !== 'scheduled') return false;
  return new Date(message.scheduledFor).getTime() > now.getTime();
}

export function sanitizeSmsRecipient(phoneNumber?: string): string {
  if (!phoneNumber) return '';
  const trimmed = phoneNumber.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return hasPlus && digits.length > 0 ? `+${digits}` : digits;
}

/**
 * Builds an `sms:` URL that opens the native Messages app with recipient and body pre-filled.
 * iOS uses `&body=` while Android uses `?body=`.
 */
export function buildMessagesAppUrl(
  phoneNumber: string | undefined,
  body: string,
  platform: string = 'ios',
): string {
  const recipient = sanitizeSmsRecipient(phoneNumber);
  const separator = platform === 'ios' ? '&' : '?';
  return `sms:${recipient}${separator}body=${encodeURIComponent(body)}`;
}

export function addDaysAtHour(now: Date, days: number, hour: number): Date {
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + days,
    hour,
    0,
    0,
    0,
  );
  if (candidate <= now) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate;
}

export function defaultScheduledDateFor(
  events: UpcomingContactDate[],
  notificationHour: number,
  now: Date = new Date(),
): Date {
  const upcoming = events.find((event) => {
    const candidate = new Date(
      event.occurrence.getFullYear(),
      event.occurrence.getMonth(),
      event.occurrence.getDate(),
      notificationHour,
      0,
      0,
      0,
    );
    return candidate > now;
  });

  if (upcoming) {
    return new Date(
      upcoming.occurrence.getFullYear(),
      upcoming.occurrence.getMonth(),
      upcoming.occurrence.getDate(),
      notificationHour,
      0,
      0,
      0,
    );
  }

  return addDaysAtHour(now, 7, notificationHour);
}

export function formatScheduledDateTime(date: Date, now: Date = new Date()): string {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.round((startOfTarget.getTime() - startOfToday.getTime()) / DAY_MS);

  const timePart = date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (dayDiff === 0) return `Today at ${timePart}`;
  if (dayDiff === 1) return `Tomorrow at ${timePart}`;

  const datePart = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return `${datePart} at ${timePart}`;
}

const STATUS_SORT_RANK: Record<ScheduledMessageStatus, number> = {
  scheduled: 0,
  handed_off: 1,
  sent: 2,
};

export function sortScheduledMessages(messages: ScheduledMessage[]): ScheduledMessage[] {
  return [...messages].sort((left, right) => {
    const rankDiff = STATUS_SORT_RANK[left.status] - STATUS_SORT_RANK[right.status];
    if (rankDiff !== 0) return rankDiff;
    return new Date(left.scheduledFor).getTime() - new Date(right.scheduledFor).getTime();
  });
}
