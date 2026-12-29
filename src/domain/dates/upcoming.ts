import type { ContactPerson, PartialDate } from '@/domain/contacts/types';

export interface UpcomingContactDate {
  key: string;
  person: ContactPerson;
  label: string;
  date: PartialDate;
  occurrence: Date;
  daysUntil: number;
  type: 'birthday' | 'anniversary' | 'custom';
  source: 'system_contact';
}

export type LeapDayPolicy = 'february_28' | 'march_1';

export interface DateCalculationOptions {
  leapDayPolicy?: LeapDayPolicy;
}

function atStartOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function occurrenceInYear(date: PartialDate, year: number, leapDayPolicy: LeapDayPolicy): Date {
  if (date.month === 2 && date.day === 29 && !isLeapYear(year)) {
    return leapDayPolicy === 'february_28' ? new Date(year, 1, 28) : new Date(year, 2, 1);
  }
  return new Date(year, date.month - 1, date.day);
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function nextOccurrence(
  date: PartialDate,
  now = new Date(),
  options: DateCalculationOptions = {},
): Date {
  const today = atStartOfDay(now);
  const policy = options.leapDayPolicy ?? 'february_28';
  const thisYear = occurrenceInYear(date, today.getFullYear(), policy);
  return thisYear >= today ? thisYear : occurrenceInYear(date, today.getFullYear() + 1, policy);
}

export function calendarDaysBetween(from: Date, to: Date): number {
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function isToday(date: Date, now = new Date()): boolean {
  return calendarDaysBetween(atStartOfDay(now), atStartOfDay(date)) === 0;
}

export function isTomorrow(date: Date, now = new Date()): boolean {
  return calendarDaysBetween(atStartOfDay(now), atStartOfDay(date)) === 1;
}

export function upcomingWithinDays(
  events: UpcomingContactDate[],
  days: number,
): UpcomingContactDate[] {
  if (days < 0) return [];
  return events.filter((event) => event.daysUntil >= 0 && event.daysUntil <= days);
}

function ordinal(value: number): string {
  const remainder100 = value % 100;
  if (remainder100 >= 11 && remainder100 <= 13) return `${value}th`;

  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

function capitalizeLabel(label: string): string {
  return label.length === 0 ? label : label[0].toLocaleUpperCase() + label.slice(1);
}

export function formatEventLabel(label: string, date: PartialDate, occurrence: Date): string {
  const capitalized = capitalizeLabel(label);
  const isCountedOccasion =
    capitalized.toLocaleLowerCase() === 'birthday' ||
    capitalized.toLocaleLowerCase().includes('anniversary');
  const count = date.year === undefined ? undefined : occurrence.getFullYear() - date.year;

  return isCountedOccasion && count !== undefined && count > 0
    ? `${ordinal(count)} ${capitalized}`
    : capitalized;
}

function dateType(label: string): UpcomingContactDate['type'] {
  const normalized = label.toLocaleLowerCase();
  if (normalized === 'birthday') return 'birthday';
  if (normalized.includes('anniversary')) return 'anniversary';
  return 'custom';
}

export function buildUpcomingDates(
  people: ContactPerson[],
  now = new Date(),
  options: DateCalculationOptions = {},
): UpcomingContactDate[] {
  const today = atStartOfDay(now);
  return people
    .flatMap((person) => {
      const dates = [
        ...(person.birthday
          ? [
              {
                key: `${person.contactId}:birthday`,
                label: 'Birthday',
                date: person.birthday,
                type: 'birthday' as const,
              },
            ]
          : []),
        ...person.importantDates.map((item) => ({
          key: `${person.contactId}:${item.id}`,
          label: item.label || 'Important date',
          date: item.date,
          type: dateType(item.label || 'Important date'),
        })),
      ];
      return dates.map((item) => {
        const occurrence = nextOccurrence(item.date, today, options);
        return {
          ...item,
          label: formatEventLabel(item.label, item.date, occurrence),
          person,
          source: 'system_contact' as const,
          occurrence,
          daysUntil: calendarDaysBetween(today, occurrence),
        };
      });
    })
    .sort((left, right) =>
      left.occurrence.getTime() === right.occurrence.getTime()
        ? left.person.displayName.localeCompare(right.person.displayName)
        : left.occurrence.getTime() - right.occurrence.getTime(),
    );
}
