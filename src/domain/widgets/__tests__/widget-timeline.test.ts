import type { ContactPerson } from '@/domain/contacts/types';

import { buildWidgetTimeline, widgetCountdown, widgetInitials } from '../widget-timeline';

const person = (
  id: string,
  name: string,
  month: number,
  day: number,
  year?: number,
): ContactPerson => ({
  contactId: id,
  displayName: name,
  givenName: name.split(' ')[0],
  birthday: { month, day, ...(year ? { year } : {}) },
  importantDates: [],
});

describe('widget timeline', () => {
  const now = new Date(2026, 7, 10, 14, 30);
  const people = [
    person('a', 'Sarah Chen', 8, 12, 1992),
    person('b', 'Daniel Okafor', 8, 10),
    person('c', 'Lucas', 9, 1),
  ];

  it('orders the next dates soonest first with friendly countdowns', () => {
    const [today] = buildWidgetTimeline(people, now);
    expect(today.date).toEqual(now);
    expect(today.props.items.map((item) => [item.name, item.countdown])).toEqual([
      ['Daniel Okafor', 'Today'],
      ['Sarah Chen', '2 days'],
      ['Lucas', '22 days'],
    ]);
    expect(today.props.items[1].label).toBe('34th Birthday');
  });

  it('words each later day for that day, so the widget is right without the app', () => {
    const entries = buildWidgetTimeline(people, now);
    expect(entries[1].date).toEqual(new Date(2026, 7, 11, 0, 1));
    expect(entries[1].props.items[0]).toMatchObject({ name: 'Sarah Chen', countdown: 'Tomorrow' });
    expect(entries[2].props.items[0]).toMatchObject({ name: 'Sarah Chen', countdown: 'Today' });
    expect(entries[3].props.items[0]).toMatchObject({ name: 'Lucas', countdown: '19 days' });
  });

  it('covers 60 days and caps the rows per entry', () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      person(`p${i}`, `Person ${i}`, 8, 11 + (i % 10)),
    );
    const entries = buildWidgetTimeline(many, now);
    expect(entries).toHaveLength(60);
    expect(entries[0].props.items).toHaveLength(7);
  });

  it('is empty when nobody has a date', () => {
    expect(buildWidgetTimeline([], now)[0].props.items).toEqual([]);
  });

  it('formats initials and countdowns', () => {
    expect(widgetInitials('Maya Chen')).toBe('MC');
    expect(widgetInitials('grandma rose smith')).toBe('GR');
    expect(widgetInitials('Cher')).toBe('C');
    expect(widgetCountdown(0)).toBe('Today');
    expect(widgetCountdown(1)).toBe('Tomorrow');
    expect(widgetCountdown(9)).toBe('9 days');
  });
});
