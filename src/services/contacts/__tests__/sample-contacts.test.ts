import { buildUpcomingDates } from '@/domain/dates/upcoming';

import {
  addSampleDate,
  deleteSampleDate,
  loadSamplePeople,
  loadSamplePerson,
  pickSamplePerson,
  setSampleBirthday,
} from '../sample-contacts';

describe('sample contacts', () => {
  it('includes someone today and someone tomorrow', () => {
    const events = buildUpcomingDates(loadSamplePeople(), new Date());
    expect(events.some((event) => event.daysUntil === 0)).toBe(true);
    expect(events.some((event) => event.daysUntil === 1)).toBe(true);
  });

  it('picks a person without dates and keeps edits in memory', () => {
    const picked = pickSamplePerson();
    expect(picked).toBeDefined();
    expect(picked?.birthday).toBeUndefined();

    const contactId = picked!.contactId;
    setSampleBirthday(contactId, { month: 3, day: 14 });
    const dateId = addSampleDate(contactId, 'anniversary', { month: 6, day: 2, year: 2018 });

    const updated = loadSamplePerson(contactId);
    expect(updated?.birthday).toEqual({ month: 3, day: 14 });
    expect(updated?.importantDates.map((date) => date.id)).toContain(dateId);

    deleteSampleDate(contactId, dateId);
    expect(loadSamplePerson(contactId)?.importantDates).toHaveLength(0);
  });
});
