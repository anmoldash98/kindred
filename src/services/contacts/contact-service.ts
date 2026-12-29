import * as Contacts from 'expo-contacts/legacy';
import { addContactsChangeListener, Contact } from 'expo-contacts';
import { Platform } from 'react-native';

import { hasImportantDate, normalizeContact } from '@/domain/contacts/normalize-contact';
import type { ContactPerson, PartialDate, SourceContact } from '@/domain/contacts/types';

import {
  addSampleDate,
  deleteSampleDate,
  loadSamplePeople,
  loadSamplePerson,
  pickSamplePerson,
  setSampleBirthday,
  updateSampleDate,
  USE_SAMPLE_CONTACTS,
} from './sample-contacts';

const CONTACT_PAGE_SIZE = 500;
const MAX_CONTACTS_TO_SCAN = 100_000;
const THUMBNAIL_CONCURRENCY = 8;

const CONTACT_METADATA_FIELDS = [
  Contacts.Fields.ID,
  Contacts.Fields.Name,
  Contacts.Fields.FirstName,
  Contacts.Fields.LastName,
  Contacts.Fields.ImageAvailable,
  Contacts.Fields.PhoneNumbers,
  Contacts.Fields.Birthday,
  Contacts.Fields.Dates,
] as const;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const worker = async () => {
    while (true) {
      const current = nextIndex++;
      if (current >= items.length) return;
      results[current] = await mapper(items[current]);
    }
  };

  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

function toSourceContact(record: Contacts.ExistingContact): SourceContact {
  const toDate = (date: Contacts.Date) => ({
    month: date.month + 1,
    day: date.day,
    ...(date.year === undefined ? {} : { year: date.year }),
  });

  return {
    id: record.id,
    fullName: record.name,
    givenName: record.firstName,
    familyName: record.lastName,
    thumbnail: record.image?.uri,
    phoneNumbers: record.phoneNumbers,
    birthday: record.birthday ? toDate(record.birthday) : undefined,
    dates: record.dates?.map((date, index) => ({
      id: date.id ?? `${record.id}:date:${index}`,
      label: date.label,
      date: toDate(date),
    })),
  };
}

function toContactDate(date: PartialDate) {
  return {
    month: date.month,
    day: date.day,
    ...(date.year !== undefined ? { year: date.year } : {}),
  };
}

async function fetchThumbnailUri(contactId: string): Promise<string | undefined> {
  try {
    const uri = await new Contact(contactId).getThumbnail();
    return uri ?? undefined;
  } catch {
    return undefined;
  }
}

export type ContactPermissionStatus = 'granted' | 'denied' | 'undetermined';

export interface ContactImportResult {
  people: ContactPerson[];
  totalContacts: number;
  contactsWithBirthdays: number;
  contactsWithOtherDates: number;
}

export async function getContactPermissionStatus(): Promise<ContactPermissionStatus> {
  if (USE_SAMPLE_CONTACTS) return 'granted';
  const response = await Contacts.getPermissionsAsync();
  return response.status;
}

export async function requestContactPermission(): Promise<ContactPermissionStatus> {
  if (USE_SAMPLE_CONTACTS) return 'granted';
  const response = await Contacts.requestPermissionsAsync();
  return response.status;
}

export function subscribeToContactChanges(listener: () => void): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    const subscription = addContactsChangeListener(listener);
    return () => {
      try {
        subscription.remove();
      } catch {
        // Ignore cleanup failures if the native listener is already detached.
      }
    };
  } catch {
    return () => {};
  }
}

export async function loadContacts(): Promise<ContactImportResult> {
  if (USE_SAMPLE_CONTACTS) {
    const all = loadSamplePeople();
    return {
      people: all.filter(hasImportantDate),
      totalContacts: all.length,
      contactsWithBirthdays: all.filter((person) => person.birthday).length,
      contactsWithOtherDates: all.filter((person) => person.importantDates.length > 0).length,
    };
  }

  const seenIds = new Set<string>();
  const imageAvailableIds = new Set<string>();
  const relevantPeople: ContactPerson[] = [];
  let totalContacts = 0;
  let contactsWithBirthdays = 0;
  let contactsWithOtherDates = 0;
  let pageOffset = 0;

  while (pageOffset < MAX_CONTACTS_TO_SCAN) {
    const response = await Contacts.getContactsAsync({
      fields: [...CONTACT_METADATA_FIELDS],
      sort: Contacts.SortTypes.UserDefault,
      pageSize: CONTACT_PAGE_SIZE,
      pageOffset,
    });

    if (response.data.length === 0) break;

    for (const record of response.data) {
      if (seenIds.has(record.id)) continue;
      seenIds.add(record.id);
      totalContacts += 1;

      const person = normalizeContact(toSourceContact(record));
      if (person.birthday) contactsWithBirthdays += 1;
      if (person.importantDates.length > 0) contactsWithOtherDates += 1;

      if (hasImportantDate(person)) {
        if (record.imageAvailable) imageAvailableIds.add(record.id);
        relevantPeople.push(person);
      }
    }

    if (!response.hasNextPage) break;
    pageOffset += response.data.length;
  }

  // Only fetch small thumbnails for contacts that have dates and a photo, with bounded concurrency.
  const peopleWithThumbnails = await mapWithConcurrency(
    relevantPeople,
    THUMBNAIL_CONCURRENCY,
    async (person) => {
      if (!imageAvailableIds.has(person.contactId)) return person;
      const thumbnailUri = await fetchThumbnailUri(person.contactId);
      return thumbnailUri ? { ...person, thumbnailUri } : person;
    },
  );

  return {
    people: peopleWithThumbnails,
    totalContacts,
    contactsWithBirthdays,
    contactsWithOtherDates,
  };
}

export async function loadContactById(contactId: string): Promise<ContactPerson | undefined> {
  if (USE_SAMPLE_CONTACTS) return loadSamplePerson(contactId);
  const record = await Contacts.getContactByIdAsync(contactId, [...CONTACT_METADATA_FIELDS]);
  if (!record) return undefined;
  const person = normalizeContact(toSourceContact(record));
  if (!record.imageAvailable) return person;
  const thumbnailUri = await fetchThumbnailUri(contactId);
  return thumbnailUri ? { ...person, thumbnailUri } : person;
}

export async function pickExistingContact(): Promise<ContactPerson | undefined> {
  if (USE_SAMPLE_CONTACTS) return pickSamplePerson();
  const picked = await Contacts.presentContactPickerAsync();
  if (!picked?.id) return undefined;
  const loaded = await loadContactById(picked.id);
  return loaded ?? normalizeContact(toSourceContact(picked));
}

export async function editContactInNativeForm(contactId: string): Promise<boolean> {
  if (USE_SAMPLE_CONTACTS) return false;
  const contact = new Contact(contactId);
  return contact.editWithForm({
    allowsEditing: true,
    allowsActions: true,
    message: 'Changes are saved to Apple Contacts and refreshed in Kindred.',
  });
}

export async function saveContactBirthday(
  contactId: string,
  birthday: PartialDate | null,
): Promise<void> {
  if (USE_SAMPLE_CONTACTS) {
    setSampleBirthday(contactId, birthday);
    return;
  }
  const contact = new Contact(contactId);
  if (Platform.OS === 'ios') {
    await contact.setBirthday(birthday ? toContactDate(birthday) : null);
    return;
  }

  const dates = await contact.getDates();
  const existing = dates.find((item) => item.label?.toLocaleLowerCase() === 'birthday');
  if (!birthday) {
    if (existing) await contact.deleteDate(existing);
    return;
  }
  if (existing) {
    await contact.updateDate({ ...existing, label: 'birthday', date: toContactDate(birthday) });
  } else {
    await contact.addDate({ label: 'birthday', date: toContactDate(birthday) });
  }
}

export async function addContactDate(
  contactId: string,
  label: string,
  date: PartialDate,
): Promise<string> {
  if (USE_SAMPLE_CONTACTS) return addSampleDate(contactId, label.trim() || 'other', date);
  const contact = new Contact(contactId);
  return contact.addDate({
    label: label.trim() || 'other',
    date: toContactDate(date),
  });
}

export async function updateContactDate(
  contactId: string,
  dateId: string,
  label: string,
  date: PartialDate,
): Promise<void> {
  if (USE_SAMPLE_CONTACTS) {
    updateSampleDate(contactId, dateId, label.trim() || 'other', date);
    return;
  }
  const contact = new Contact(contactId);
  await contact.updateDate({
    id: dateId,
    label: label.trim() || 'other',
    date: toContactDate(date),
  });
}

export async function deleteContactDate(
  contactId: string,
  dateId: string,
  label: string,
  date: PartialDate,
): Promise<void> {
  if (USE_SAMPLE_CONTACTS) {
    deleteSampleDate(contactId, dateId);
    return;
  }
  const contact = new Contact(contactId);
  await contact.deleteDate({
    id: dateId,
    label,
    date: toContactDate(date),
  });
}
