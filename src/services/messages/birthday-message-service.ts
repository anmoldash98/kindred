import * as SMS from 'expo-sms';

import type { ContactPerson } from '@/domain/contacts/types';
import { DEFAULT_MESSAGE_TEMPLATES } from '@/domain/messages/templates';

export type MessageableEventType = 'birthday' | 'anniversary';

export function renderMessageTemplate(
  template: string,
  person: ContactPerson,
  event = 'birthday',
): string {
  const name = person.givenName || person.displayName.split(/\s+/)[0] || 'there';
  return template
    .replaceAll('{firstName}', name)
    .replaceAll('{name}', person.displayName || name)
    .replaceAll('{event}', event);
}

export function birthdayMessageFor(
  person: ContactPerson,
  template = DEFAULT_MESSAGE_TEMPLATES.birthday,
): string {
  return renderMessageTemplate(template, person, 'birthday');
}

export function eventMessageFor(
  person: ContactPerson,
  eventType: MessageableEventType,
  template?: string,
): string {
  const fallback =
    eventType === 'anniversary'
      ? DEFAULT_MESSAGE_TEMPLATES.anniversary
      : DEFAULT_MESSAGE_TEMPLATES.birthday;
  return renderMessageTemplate(template ?? fallback, person, eventType);
}

export async function composeEventMessage(
  person: ContactPerson,
  eventType: MessageableEventType,
): Promise<'sent' | 'cancelled' | 'unknown' | 'unavailable'> {
  if (!(await SMS.isAvailableAsync())) return 'unavailable';
  const { loadMessageTemplates } = await import('@/database/message-template-repository');
  const templates = await loadMessageTemplates();
  const template = eventType === 'anniversary' ? templates.anniversary : templates.birthday;
  const response = await SMS.sendSMSAsync(
    person.phoneNumbers ?? [],
    eventMessageFor(person, eventType, template),
  );
  return response.result;
}

export async function composeBirthdayMessage(
  person: ContactPerson,
): Promise<'sent' | 'cancelled' | 'unknown' | 'unavailable'> {
  return composeEventMessage(person, 'birthday');
}
