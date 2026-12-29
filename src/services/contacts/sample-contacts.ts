import { normalizeContact } from '@/domain/contacts/normalize-contact';
import type { ContactPerson, PartialDate, SourceContact } from '@/domain/contacts/types';

/**
 * Development-only stand-in for Apple Contacts, switched on by starting Metro with
 * `EXPO_PUBLIC_SAMPLE_CONTACTS=1`. It exists for simulators where Contacts cannot be read
 * (on the iPhone Duo simulator every Contacts read hangs). Release builds never use it,
 * because `__DEV__` is false there.
 */
export const USE_SAMPLE_CONTACTS = __DEV__ && process.env.EXPO_PUBLIC_SAMPLE_CONTACTS === '1';

function dateInDays(days: number, year?: number): PartialDate {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return { month: date.getMonth() + 1, day: date.getDate(), ...(year ? { year } : {}) };
}

type SampleSeed = {
  givenName: string;
  familyName: string;
  phone: string;
  birthdayInDays?: number;
  birthYear?: number;
  dates?: { label: string; inDays: number; year?: number }[];
};

// Dates are relative to today so every section (Today, Tomorrow, this week, later) has people.
const SEEDS: SampleSeed[] = [
  { givenName: 'Maya', familyName: 'Chen', phone: '555-0101', birthdayInDays: 0, birthYear: 1994 },
  {
    givenName: 'Daniel',
    familyName: 'Okafor',
    phone: '555-0102',
    birthdayInDays: 1,
    birthYear: 1988,
  },
  {
    givenName: 'Priya',
    familyName: 'Raman',
    phone: '555-0103',
    dates: [{ label: 'anniversary', inDays: 3, year: 2019 }],
  },
  { givenName: 'Lucas', familyName: 'Moreau', phone: '555-0104', birthdayInDays: 5 },
  {
    givenName: 'Grandma',
    familyName: 'Rose',
    phone: '555-0105',
    birthdayInDays: 9,
    birthYear: 1946,
  },
  {
    givenName: 'Sofia',
    familyName: 'Alvarez',
    phone: '555-0106',
    birthdayInDays: 14,
    dates: [{ label: 'anniversary', inDays: 60, year: 2015 }],
  },
  {
    givenName: 'Kenji',
    familyName: 'Watanabe',
    phone: '555-0107',
    birthdayInDays: 21,
    birthYear: 1991,
  },
  {
    givenName: 'Amara',
    familyName: 'Nwosu',
    phone: '555-0108',
    dates: [{ label: 'Work anniversary', inDays: 30, year: 2020 }],
  },
  { givenName: 'Theo', familyName: 'Bennett', phone: '555-0109', birthdayInDays: 45 },
  {
    givenName: 'Hana',
    familyName: 'Kim',
    phone: '555-0110',
    birthdayInDays: 80,
    birthYear: 2001,
  },
  { givenName: 'Omar', familyName: 'Haddad', phone: '555-0111', birthdayInDays: 150 },
  { givenName: 'Ella', familyName: 'Fischer', phone: '555-0112', birthdayInDays: 240 },
  // No dates: these stay out of the list but can be chosen in the contact picker.
  { givenName: 'Noah', familyName: 'Patel', phone: '555-0113' },
  { givenName: 'Zoe', familyName: 'Laurent', phone: '555-0114' },
];

let store: SourceContact[] | undefined;
let nextDateId = 1;

function sampleStore(): SourceContact[] {
  store ??= SEEDS.map((seed, index) => {
    const id = `sample-${index + 1}`;
    return {
      id,
      givenName: seed.givenName,
      familyName: seed.familyName,
      phoneNumbers: [{ number: seed.phone }],
      birthday:
        seed.birthdayInDays === undefined
          ? undefined
          : dateInDays(seed.birthdayInDays, seed.birthYear),
      dates: seed.dates?.map((item, dateIndex) => ({
        id: `${id}:date:${dateIndex}`,
        label: item.label,
        date: dateInDays(item.inDays, item.year),
      })),
    };
  });
  return store;
}

function findSource(contactId: string): SourceContact {
  const source = sampleStore().find((item) => item.id === contactId);
  if (!source) throw new Error(`Unknown sample contact ${contactId}`);
  return source;
}

export function loadSamplePeople(): ContactPerson[] {
  return sampleStore().map((source) => normalizeContact(source));
}

export function loadSamplePerson(contactId: string): ContactPerson | undefined {
  const source = sampleStore().find((item) => item.id === contactId);
  return source ? normalizeContact(source) : undefined;
}

/** Stands in for the contact picker: the first person with no dates yet, else the first. */
export function pickSamplePerson(): ContactPerson | undefined {
  const people = loadSamplePeople();
  return (
    people.find((person) => !person.birthday && person.importantDates.length === 0) ?? people[0]
  );
}

export function setSampleBirthday(contactId: string, birthday: PartialDate | null): void {
  findSource(contactId).birthday = birthday ?? undefined;
}

export function addSampleDate(contactId: string, label: string, date: PartialDate): string {
  const source = findSource(contactId);
  const id = `${contactId}:added:${nextDateId++}`;
  source.dates = [...(source.dates ?? []), { id, label, date }];
  return id;
}

export function updateSampleDate(
  contactId: string,
  dateId: string,
  label: string,
  date: PartialDate,
): void {
  const source = findSource(contactId);
  source.dates = (source.dates ?? []).map((item) =>
    item.id === dateId ? { ...item, label, date } : item,
  );
}

export function deleteSampleDate(contactId: string, dateId: string): void {
  const source = findSource(contactId);
  source.dates = (source.dates ?? []).filter((item) => item.id !== dateId);
}
