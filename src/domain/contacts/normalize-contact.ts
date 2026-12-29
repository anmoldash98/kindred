import type {
  ContactImportantDate,
  ContactPerson,
  PartialDate,
  SourceContact,
  SourceContactDate,
} from './types';

function isValidPartialDate(value: unknown): value is PartialDate {
  if (!value || typeof value !== 'object') return false;
  const date = value as PartialDate;
  if (!Number.isInteger(date.month) || date.month < 1 || date.month > 12) return false;
  if (!Number.isInteger(date.day) || date.day < 1 || date.day > 31) return false;
  if (date.year !== undefined && !Number.isInteger(date.year)) return false;

  const validationYear = date.year ?? 2000;
  const candidate = new Date(validationYear, date.month - 1, date.day);
  return candidate.getMonth() === date.month - 1 && candidate.getDate() === date.day;
}

function normalizeDate(value: unknown): PartialDate | undefined {
  if (!isValidPartialDate(value)) return undefined;
  return value.year === undefined
    ? { month: value.month, day: value.day }
    : { month: value.month, day: value.day, year: value.year };
}

function normalizeImportantDate(
  contactId: string,
  value: SourceContactDate,
  index: number,
): ContactImportantDate | undefined {
  const date = normalizeDate(value.date);
  if (!date) return undefined;
  const label = value.label?.trim() || undefined;
  return {
    id: value.id ?? `${contactId}:date:${index}`,
    ...(label ? { label } : {}),
    date,
  };
}

export function normalizeContact(source: SourceContact): ContactPerson {
  const givenName = source.givenName?.trim() || undefined;
  const familyName = source.familyName?.trim() || undefined;
  const fullName = source.fullName?.trim();
  const fallbackName = [givenName, familyName].filter(Boolean).join(' ');
  const birthday = normalizeDate(source.birthday);
  const phoneNumbers = [
    ...new Set(
      (source.phoneNumbers ?? [])
        .map((phone) => phone.number?.trim())
        .filter((number): number is string => Boolean(number)),
    ),
  ];
  const importantDates = (source.dates ?? [])
    .map((date, index) => normalizeImportantDate(source.id, date, index))
    .filter((date): date is ContactImportantDate => date !== undefined)
    .filter(
      (date) =>
        !birthday ||
        date.label?.toLocaleLowerCase() !== 'birthday' ||
        date.date.month !== birthday.month ||
        date.date.day !== birthday.day,
    );

  return {
    contactId: source.id,
    displayName: fullName || fallbackName || 'Unnamed contact',
    ...(givenName ? { givenName } : {}),
    ...(familyName ? { familyName } : {}),
    ...(source.thumbnail ? { thumbnailUri: source.thumbnail } : {}),
    ...(phoneNumbers.length > 0 ? { phoneNumbers } : {}),
    ...(birthday ? { birthday } : {}),
    importantDates,
  };
}

export function hasImportantDate(person: ContactPerson): boolean {
  return person.birthday !== undefined || person.importantDates.length > 0;
}
