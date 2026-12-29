import { getKindredDatabase } from '@/database/client';
import type { ReminderSettings } from '@/domain/reminders/types';

interface FavoriteRow {
  contact_id: string;
}

interface OverrideRow {
  contact_id: string;
  days_before: number;
  advance_enabled: number;
  day_of_enabled: number;
  notification_hour: number;
}

export interface PersonPreferences {
  favorite: boolean;
  reminderOverride?: ReminderSettings;
}

function rowToSettings(row: OverrideRow): ReminderSettings {
  return {
    daysBefore: row.days_before,
    advanceEnabled: row.advance_enabled === 1,
    dayOfEnabled: row.day_of_enabled === 1,
    notificationHour: row.notification_hour,
  };
}

export async function loadPersonPreferences(contactId: string): Promise<PersonPreferences> {
  const db = await getKindredDatabase();
  const [favorite, override] = await Promise.all([
    db.getFirstAsync<FavoriteRow>(
      'SELECT contact_id FROM people_metadata WHERE contact_id = ? AND favorite = 1',
      contactId,
    ),
    db.getFirstAsync<OverrideRow>(
      `SELECT contact_id, days_before, advance_enabled, day_of_enabled, notification_hour
       FROM reminder_rules WHERE contact_id = ?`,
      contactId,
    ),
  ]);
  return {
    favorite: favorite !== null,
    ...(override ? { reminderOverride: rowToSettings(override) } : {}),
  };
}

export async function setPersonFavorite(contactId: string, favorite: boolean): Promise<void> {
  const db = await getKindredDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO people_metadata (contact_id, favorite, created_at, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(contact_id) DO UPDATE SET favorite = excluded.favorite, updated_at = excluded.updated_at`,
    contactId,
    favorite ? 1 : 0,
    now,
    now,
  );
}

export async function savePersonReminderOverride(
  contactId: string,
  settings?: ReminderSettings,
): Promise<void> {
  const db = await getKindredDatabase();
  if (!settings) {
    await db.runAsync('DELETE FROM reminder_rules WHERE contact_id = ?', contactId);
    return;
  }
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO reminder_rules
       (contact_id, days_before, advance_enabled, day_of_enabled, notification_hour, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(contact_id) DO UPDATE SET
       days_before = excluded.days_before,
       advance_enabled = excluded.advance_enabled,
       day_of_enabled = excluded.day_of_enabled,
       notification_hour = excluded.notification_hour,
       updated_at = excluded.updated_at`,
    contactId,
    settings.daysBefore,
    settings.advanceEnabled ? 1 : 0,
    settings.dayOfEnabled ? 1 : 0,
    settings.notificationHour,
    now,
    now,
  );
}

export async function loadAllReminderOverrides(): Promise<Record<string, ReminderSettings>> {
  const db = await getKindredDatabase();
  const rows = await db.getAllAsync<OverrideRow>(
    `SELECT contact_id, days_before, advance_enabled, day_of_enabled, notification_hour
     FROM reminder_rules`,
  );
  return Object.fromEntries(rows.map((row) => [row.contact_id, rowToSettings(row)]));
}

interface HiddenContactRow {
  contact_id: string;
  display_name: string;
  hidden_at: string;
}

export interface HiddenContact {
  contactId: string;
  displayName: string;
  hiddenAt: string;
}

export async function loadAllFavorites(): Promise<Record<string, boolean>> {
  const db = await getKindredDatabase();
  const rows = await db.getAllAsync<FavoriteRow>(
    'SELECT contact_id FROM people_metadata WHERE favorite = 1',
  );
  return Object.fromEntries(rows.map((row) => [row.contact_id, true]));
}

export async function hideContact(contactId: string, displayName: string): Promise<void> {
  const db = await getKindredDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO hidden_contacts (contact_id, display_name, hidden_at)
     VALUES (?, ?, ?)
     ON CONFLICT(contact_id) DO UPDATE SET display_name = excluded.display_name, hidden_at = excluded.hidden_at`,
    contactId,
    displayName,
    now,
  );
}

export async function unhideContact(contactId: string): Promise<void> {
  const db = await getKindredDatabase();
  await db.runAsync('DELETE FROM hidden_contacts WHERE contact_id = ?', contactId);
}

export async function loadHiddenContacts(): Promise<HiddenContact[]> {
  const db = await getKindredDatabase();
  const rows = await db.getAllAsync<HiddenContactRow>(
    'SELECT contact_id, display_name, hidden_at FROM hidden_contacts ORDER BY display_name COLLATE NOCASE ASC',
  );
  return rows.map((row) => ({
    contactId: row.contact_id,
    displayName: row.display_name,
    hiddenAt: row.hidden_at,
  }));
}

export async function loadHiddenContactIds(): Promise<Record<string, boolean>> {
  const hidden = await loadHiddenContacts();
  return Object.fromEntries(hidden.map((item) => [item.contactId, true]));
}
