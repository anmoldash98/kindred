import { getKindredDatabase } from '@/database/client';

const THEME_PREFERENCE_KEY = 'theme_preference';

export type ThemePreference = 'system' | 'light' | 'dark';

interface AppStateRow {
  value: string;
}

export async function loadThemePreference(): Promise<ThemePreference> {
  const db = await getKindredDatabase();
  const row = await db.getFirstAsync<AppStateRow>(
    'SELECT value FROM app_state WHERE key = ?',
    THEME_PREFERENCE_KEY,
  );
  if (row?.value === 'light' || row?.value === 'dark' || row?.value === 'system') {
    return row.value;
  }
  return 'system';
}

export async function saveThemePreference(preference: ThemePreference): Promise<void> {
  const db = await getKindredDatabase();
  await db.runAsync(
    `INSERT INTO app_state (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    THEME_PREFERENCE_KEY,
    preference,
  );
}
