import { getKindredDatabase, runInTransaction } from '@/database/client';
import {
  sortScheduledMessages,
  type ScheduledMessage,
  type ScheduledMessageInput,
  type ScheduledMessageStatus,
} from '@/domain/messages/scheduled-message';

interface ScheduledMessageRow {
  id: string;
  contact_id: string;
  contact_name: string;
  phone_number: string | null;
  body: string;
  scheduled_for: string;
  status: string;
  created_at: string;
  updated_at: string;
}

function normalizeStatus(status: string): ScheduledMessageStatus {
  if (status === 'handed_off' || status === 'sent') return status;
  return 'scheduled';
}

function rowToScheduledMessage(row: ScheduledMessageRow): ScheduledMessage {
  return {
    id: row.id,
    contactId: row.contact_id,
    contactName: row.contact_name,
    phoneNumber: row.phone_number ?? undefined,
    body: row.body,
    scheduledFor: row.scheduled_for,
    status: normalizeStatus(row.status),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateScheduledMessageId(): string {
  const randomPart = Math.random().toString(36).slice(2, 9);
  return `sm_${Date.now()}_${randomPart}`;
}

export async function loadAllScheduledMessages(): Promise<ScheduledMessage[]> {
  const db = await getKindredDatabase();
  const rows = await db.getAllAsync<ScheduledMessageRow>(
    `SELECT id, contact_id, contact_name, phone_number, body, scheduled_for, status, created_at, updated_at
     FROM scheduled_messages
     ORDER BY scheduled_for ASC`,
  );
  return sortScheduledMessages(rows.map(rowToScheduledMessage));
}

export async function loadScheduledMessagesForContact(
  contactId: string,
): Promise<ScheduledMessage[]> {
  const db = await getKindredDatabase();
  const rows = await db.getAllAsync<ScheduledMessageRow>(
    `SELECT id, contact_id, contact_name, phone_number, body, scheduled_for, status, created_at, updated_at
     FROM scheduled_messages
     WHERE contact_id = ?
     ORDER BY scheduled_for ASC`,
    contactId,
  );
  return sortScheduledMessages(rows.map(rowToScheduledMessage));
}

export async function loadScheduledMessageById(id: string): Promise<ScheduledMessage | undefined> {
  const db = await getKindredDatabase();
  const row = await db.getFirstAsync<ScheduledMessageRow>(
    `SELECT id, contact_id, contact_name, phone_number, body, scheduled_for, status, created_at, updated_at
     FROM scheduled_messages
     WHERE id = ?`,
    id,
  );
  return row ? rowToScheduledMessage(row) : undefined;
}

export async function saveScheduledMessage(
  input: ScheduledMessageInput,
): Promise<ScheduledMessage> {
  const nowIso = new Date().toISOString();
  const id = input.id ?? generateScheduledMessageId();
  const status: ScheduledMessageStatus = input.status ?? 'scheduled';
  const trimmedBody = input.body.trim();
  const scheduledForIso = input.scheduledFor.toISOString();
  const phoneNumber = input.phoneNumber?.trim() || null;

  let existingCreatedAt: string | undefined;
  await runInTransaction(async (db) => {
    const existing = await db.getFirstAsync<{ created_at: string }>(
      'SELECT created_at FROM scheduled_messages WHERE id = ?',
      id,
    );
    existingCreatedAt = existing?.created_at;
    await db.runAsync(
      `INSERT INTO scheduled_messages (
         id, contact_id, contact_name, phone_number, body, scheduled_for, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         contact_id = excluded.contact_id,
         contact_name = excluded.contact_name,
         phone_number = excluded.phone_number,
         body = excluded.body,
         scheduled_for = excluded.scheduled_for,
         status = excluded.status,
         updated_at = excluded.updated_at`,
      id,
      input.contactId,
      input.contactName,
      phoneNumber,
      trimmedBody,
      scheduledForIso,
      status,
      existingCreatedAt ?? nowIso,
      nowIso,
    );
  });

  return {
    id,
    contactId: input.contactId,
    contactName: input.contactName,
    phoneNumber: phoneNumber ?? undefined,
    body: trimmedBody,
    scheduledFor: scheduledForIso,
    status,
    createdAt: existingCreatedAt ?? nowIso,
    updatedAt: nowIso,
  };
}

export async function updateScheduledMessageStatus(
  id: string,
  status: ScheduledMessageStatus,
): Promise<void> {
  const nowIso = new Date().toISOString();
  await runInTransaction(async (db) => {
    await db.runAsync(
      'UPDATE scheduled_messages SET status = ?, updated_at = ? WHERE id = ?',
      status,
      nowIso,
      id,
    );
  });
}

export async function deleteScheduledMessage(id: string): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync('DELETE FROM scheduled_messages WHERE id = ?', id);
  });
}
