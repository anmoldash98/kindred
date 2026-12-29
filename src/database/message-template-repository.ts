import { getKindredDatabase, runInTransaction } from '@/database/client';
import { DEFAULT_MESSAGE_TEMPLATES, type MessageTemplates } from '@/domain/messages/templates';

export { DEFAULT_MESSAGE_TEMPLATES, type MessageTemplates } from '@/domain/messages/templates';

interface MessageTemplateRow {
  event_type: keyof MessageTemplates;
  template: string;
}

export async function loadMessageTemplates(): Promise<MessageTemplates> {
  const db = await getKindredDatabase();
  const rows = await db.getAllAsync<MessageTemplateRow>(
    'SELECT event_type, template FROM message_templates',
  );
  return rows.reduce<MessageTemplates>(
    (templates, row) => ({ ...templates, [row.event_type]: row.template }),
    { ...DEFAULT_MESSAGE_TEMPLATES },
  );
}

export async function saveMessageTemplates(templates: MessageTemplates): Promise<void> {
  const updatedAt = new Date().toISOString();
  await runInTransaction(async (db) => {
    for (const [eventType, template] of Object.entries(templates) as [
      keyof MessageTemplates,
      string,
    ][]) {
      await db.runAsync(
        `INSERT INTO message_templates (event_type, template, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(event_type) DO UPDATE SET
           template = excluded.template,
           updated_at = excluded.updated_at`,
        eventType,
        template.trim(),
        updatedAt,
      );
    }
  });
}
