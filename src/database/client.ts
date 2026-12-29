import * as SQLite from 'expo-sqlite';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;
let migrationPromise: Promise<SQLite.SQLiteDatabase> | undefined;
let transactionQueue: Promise<void> = Promise.resolve();

function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('kindred.db');
  }
  return databasePromise;
}

async function runMigrations(): Promise<SQLite.SQLiteDatabase> {
  const db = await openDatabase();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS reminder_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      days_before INTEGER NOT NULL DEFAULT 2,
      advance_enabled INTEGER NOT NULL DEFAULT 1,
      day_of_enabled INTEGER NOT NULL DEFAULT 1,
      notification_hour INTEGER NOT NULL DEFAULT 9
    );
    INSERT OR IGNORE INTO reminder_settings (id) VALUES (1);

    CREATE TABLE IF NOT EXISTS message_templates (
      event_type TEXT PRIMARY KEY NOT NULL,
      template TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS people_metadata (
      contact_id TEXT PRIMARY KEY NOT NULL,
      favorite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reminder_rules (
      contact_id TEXT PRIMARY KEY NOT NULL,
      days_before INTEGER NOT NULL,
      advance_enabled INTEGER NOT NULL,
      day_of_enabled INTEGER NOT NULL,
      notification_hour INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hidden_contacts (
      contact_id TEXT PRIMARY KEY NOT NULL,
      display_name TEXT NOT NULL,
      hidden_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS scheduled_messages (
      id TEXT PRIMARY KEY NOT NULL,
      contact_id TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      phone_number TEXT,
      body TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_scheduled_messages_contact
      ON scheduled_messages (contact_id, scheduled_for);
  `);

  return db;
}

export function getKindredDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!migrationPromise) {
    migrationPromise = runMigrations().catch((error) => {
      migrationPromise = undefined;
      throw error;
    });
  }
  return migrationPromise;
}

export async function runInTransaction(
  task: (db: SQLite.SQLiteDatabase) => Promise<void>,
): Promise<void> {
  const db = await getKindredDatabase();
  const previous = transactionQueue;
  let release!: () => void;
  transactionQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;
  try {
    await db.withTransactionAsync(async () => {
      await task(db);
    });
  } finally {
    release();
  }
}
