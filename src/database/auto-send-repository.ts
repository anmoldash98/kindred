import { getKindredDatabase, runInTransaction } from '@/database/client';

export interface AutoSendConfig {
  enabled: boolean;
  dailyHour: number;
}

export const DEFAULT_AUTO_SEND_CONFIG: AutoSendConfig = {
  enabled: false,
  dailyHour: 9,
};

const AUTO_SEND_STATE_KEY = 'auto_send_shortcuts_config';

export async function loadAutoSendConfig(): Promise<AutoSendConfig> {
  const db = await getKindredDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_state WHERE key = ?',
    AUTO_SEND_STATE_KEY,
  );
  if (!row) return { ...DEFAULT_AUTO_SEND_CONFIG };
  try {
    const parsed = JSON.parse(row.value) as Partial<AutoSendConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      dailyHour:
        typeof parsed.dailyHour === 'number' && parsed.dailyHour >= 0 && parsed.dailyHour <= 23
          ? Math.floor(parsed.dailyHour)
          : DEFAULT_AUTO_SEND_CONFIG.dailyHour,
    };
  } catch {
    return { ...DEFAULT_AUTO_SEND_CONFIG };
  }
}

export async function saveAutoSendConfig(config: AutoSendConfig): Promise<void> {
  const normalized: AutoSendConfig = {
    enabled: Boolean(config.enabled),
    dailyHour: Math.max(0, Math.min(23, Math.floor(config.dailyHour))),
  };
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO app_state (key, value)
       VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      AUTO_SEND_STATE_KEY,
      JSON.stringify(normalized),
    );
  });
}
