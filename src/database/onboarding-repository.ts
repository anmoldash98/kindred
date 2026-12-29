import { getKindredDatabase } from '@/database/client';

const ONBOARDING_COMPLETED_KEY = 'onboarding_completed';

interface AppStateRow {
  value: string;
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  const db = await getKindredDatabase();
  const row = await db.getFirstAsync<AppStateRow>(
    'SELECT value FROM app_state WHERE key = ?',
    ONBOARDING_COMPLETED_KEY,
  );
  return row?.value === '1';
}

export async function markOnboardingCompleted(): Promise<void> {
  const db = await getKindredDatabase();
  await db.runAsync(
    `INSERT INTO app_state (key, value)
     VALUES (?, '1')
     ON CONFLICT(key) DO UPDATE SET value = '1'`,
    ONBOARDING_COMPLETED_KEY,
  );
}
