import type { ContactPerson } from '@/domain/contacts/types';
import { buildUpcomingDates } from '@/domain/dates/upcoming';

export type WidgetEventType = 'birthday' | 'anniversary' | 'custom';

export interface WidgetItem {
  id: string;
  name: string;
  initials: string;
  /** e.g. "34th Birthday" */
  label: string;
  /** e.g. "Today", "Tomorrow", "5 days" */
  countdown: string;
  /** e.g. "Aug 12" */
  dateText: string;
  daysUntil: number;
  type: WidgetEventType;
}

/** Everything the widget needs. It is precomputed because widgets cannot run app code. */
export interface UpcomingWidgetProps {
  items: WidgetItem[];
}

export interface WidgetTimelineEntry {
  date: Date;
  props: UpcomingWidgetProps;
}

const DEFAULT_DAYS = 60;
const DEFAULT_MAX_ITEMS = 7;

export function widgetInitials(displayName: string): string {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toLocaleUpperCase())
    .join('');
}

export function widgetCountdown(daysUntil: number): string {
  if (daysUntil <= 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  return `${daysUntil} days`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function itemsForDay(people: ContactPerson[], day: Date, maxItems: number): WidgetItem[] {
  return buildUpcomingDates(people, day)
    .slice(0, maxItems)
    .map((event) => ({
      id: event.key,
      name: event.person.displayName,
      initials: widgetInitials(event.person.displayName),
      label: event.label,
      countdown: widgetCountdown(event.daysUntil),
      dateText: event.occurrence.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      daysUntil: event.daysUntil,
      type: event.type,
    }));
}

/**
 * One entry per day, each already worded for that day ("Tomorrow" becomes "Today" at midnight),
 * so the widget stays correct for weeks even if the app is never opened.
 */
export function buildWidgetTimeline(
  people: ContactPerson[],
  now: Date = new Date(),
  days: number = DEFAULT_DAYS,
  maxItems: number = DEFAULT_MAX_ITEMS,
): WidgetTimelineEntry[] {
  const today = startOfDay(now);
  return Array.from({ length: days }, (_, offset) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    return {
      date: offset === 0 ? now : new Date(day.getTime() + 60_000),
      props: { items: itemsForDay(people, day, maxItems) },
    };
  });
}
