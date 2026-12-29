import type { ContactPerson } from '@/domain/contacts/types';

import {
  buildUpcomingDates,
  calendarDaysBetween,
  formatEventLabel,
  isToday,
  isTomorrow,
  nextOccurrence,
  upcomingWithinDays,
} from '../upcoming';

const person: ContactPerson = {
  contactId: '1',
  displayName: 'Sarah Chen',
  birthday: { month: 1, day: 1 },
  importantDates: [],
};

describe('upcoming dates', () => {
  it('rolls annual dates into the next year', () => {
    expect(nextOccurrence({ month: 1, day: 1 }, new Date(2026, 11, 31))).toEqual(
      new Date(2027, 0, 1),
    );
  });

  it('uses February 28 for leap-day dates in non-leap years', () => {
    expect(nextOccurrence({ month: 2, day: 29 }, new Date(2026, 0, 1))).toEqual(
      new Date(2026, 1, 28),
    );
  });

  it('supports a configurable March 1 leap-day policy', () => {
    expect(
      nextOccurrence({ month: 2, day: 29 }, new Date(2026, 0, 1), {
        leapDayPolicy: 'march_1',
      }),
    ).toEqual(new Date(2026, 2, 1));
  });

  it('uses February 29 during leap years', () => {
    expect(nextOccurrence({ month: 2, day: 29 }, new Date(2028, 0, 1))).toEqual(
      new Date(2028, 1, 29),
    );
  });

  it('calculates calendar days and sorts upcoming events', () => {
    const events = buildUpcomingDates([person], new Date(2026, 11, 31, 23, 30));
    expect(events[0]).toMatchObject({ label: 'Birthday', daysUntil: 1 });
  });

  it('capitalizes imported labels', () => {
    expect(formatEventLabel('anniversary', { month: 5, day: 22 }, new Date(2026, 4, 22))).toBe(
      'Anniversary',
    );
  });

  it('shows ordinal birthdays and anniversaries when a year is known', () => {
    expect(
      formatEventLabel('Birthday', { month: 8, day: 12, year: 1992 }, new Date(2026, 7, 12)),
    ).toBe('34th Birthday');
    expect(
      formatEventLabel('anniversary', { month: 5, day: 22, year: 2018 }, new Date(2026, 4, 22)),
    ).toBe('8th Anniversary');
  });

  it('handles ordinal suffix exceptions', () => {
    expect(
      formatEventLabel('Birthday', { month: 1, day: 1, year: 2015 }, new Date(2026, 0, 1)),
    ).toBe('11th Birthday');
    expect(
      formatEventLabel('Birthday', { month: 1, day: 1, year: 2003 }, new Date(2026, 0, 1)),
    ).toBe('23rd Birthday');
  });

  it('calculates calendar days across DST without using elapsed milliseconds', () => {
    expect(calendarDaysBetween(new Date(2026, 2, 7, 23), new Date(2026, 2, 9, 1))).toBe(2);
  });

  it('detects today and tomorrow at calendar boundaries', () => {
    const now = new Date(2026, 11, 31, 23, 55);
    expect(isToday(new Date(2026, 11, 31, 0, 1), now)).toBe(true);
    expect(isTomorrow(new Date(2027, 0, 1, 0, 1), now)).toBe(true);
  });

  it('filters an inclusive upcoming range and retains event source and type', () => {
    const events = buildUpcomingDates(
      [
        person,
        {
          contactId: '2',
          displayName: 'Mike Johnson',
          importantDates: [{ id: 'anniversary', label: 'anniversary', date: { month: 1, day: 3 } }],
        },
      ],
      new Date(2026, 11, 31),
    );
    expect(upcomingWithinDays(events, 1)).toHaveLength(1);
    expect(events[1]).toMatchObject({ type: 'anniversary', source: 'system_contact' });
  });
});
