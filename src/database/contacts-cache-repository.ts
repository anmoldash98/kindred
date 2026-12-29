import { getKindredDatabase } from '@/database/client';
import type { ContactImportResult } from '@/services/contacts/contact-service';

const CONTACTS_CACHE_KEY = 'contacts_cache_v1';

interface AppStateRow {
  value: string;
}

export async function loadCachedContacts(): Promise<ContactImportResult | undefined> {
  const db = await getKindredDatabase();
  const row = await db.getFirstAsync<AppStateRow>(
    'SELECT value FROM app_state WHERE key = ?',
    CONTACTS_CACHE_KEY,
  );
  if (!row) return undefined;
  try {
    const parsed = JSON.parse(row.value) as Partial<ContactImportResult>;
    if (!Array.isArray(parsed.people)) return undefined;
    return {
      people: parsed.people,
      totalContacts: typeof parsed.totalContacts === 'number' ? parsed.totalContacts : 0,
      contactsWithBirthdays:
        typeof parsed.contactsWithBirthdays === 'number' ? parsed.contactsWithBirthdays : 0,
      contactsWithOtherDates:
        typeof parsed.contactsWithOtherDates === 'number' ? parsed.contactsWithOtherDates : 0,
    };
  } catch {
    return undefined;
  }
}

export async function saveCachedContacts(result: ContactImportResult): Promise<void> {
  const db = await getKindredDatabase();
  await db.runAsync(
    `INSERT INTO app_state (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    CONTACTS_CACHE_KEY,
    JSON.stringify(result),
  );
}
