import { hasImportantDate, normalizeContact } from '../normalize-contact';

describe('normalizeContact', () => {
  it('keeps a birthday without inventing a year', () => {
    const person = normalizeContact({
      id: 'sarah',
      fullName: 'Sarah Chen',
      birthday: { month: 10, day: 14 },
    });

    expect(person.birthday).toEqual({ month: 10, day: 14 });
    expect(person.birthday).not.toHaveProperty('year');
  });

  it('normalizes names, thumbnails, and labeled dates', () => {
    expect(
      normalizeContact({
        id: 'mike',
        givenName: ' Mike ',
        familyName: 'Johnson',
        thumbnail: 'file:///mike.jpg',
        dates: [
          { id: 'anniversary', label: ' anniversary ', date: { month: 5, day: 22, year: 2018 } },
        ],
      }),
    ).toEqual({
      contactId: 'mike',
      displayName: 'Mike Johnson',
      givenName: 'Mike',
      familyName: 'Johnson',
      thumbnailUri: 'file:///mike.jpg',
      importantDates: [
        { id: 'anniversary', label: 'anniversary', date: { month: 5, day: 22, year: 2018 } },
      ],
    });
  });

  it('drops malformed dates and supplies stable fallback values', () => {
    const person = normalizeContact({
      id: 'unknown',
      birthday: { month: 13, day: 1 },
      dates: [{ date: { month: 2, day: 30 } }, { date: { month: 12, day: 1 } }],
    });

    expect(person.displayName).toBe('Unnamed contact');
    expect(person.birthday).toBeUndefined();
    expect(person.importantDates).toEqual([{ id: 'unknown:date:1', date: { month: 12, day: 1 } }]);
    expect(hasImportantDate(person)).toBe(true);
  });

  it('does not show an identical birthday twice', () => {
    const person = normalizeContact({
      id: 'duplicate',
      birthday: { month: 3, day: 4 },
      dates: [{ id: 'bday', label: 'Birthday', date: { month: 3, day: 4 } }],
    });

    expect(person.importantDates).toEqual([]);
  });
});
