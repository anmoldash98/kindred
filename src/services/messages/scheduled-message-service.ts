import * as SMS from 'expo-sms';
import { Linking, Platform } from 'react-native';

import {
  loadAllScheduledMessages,
  updateScheduledMessageStatus,
} from '@/database/scheduled-message-repository';
import { buildMessagesAppUrl, type ScheduledMessage } from '@/domain/messages/scheduled-message';
import {
  getNotificationPermissionStatus,
  synchronizeScheduledMessageNotifications,
} from '@/services/notifications/notification-scheduler';

export async function syncScheduledMessagesIfPermitted(now = new Date()): Promise<number> {
  if ((await getNotificationPermissionStatus()) !== 'granted') return 0;
  const messages = await loadAllScheduledMessages();
  return synchronizeScheduledMessageNotifications(messages, now);
}

export async function sendScheduledMessage(
  message: ScheduledMessage,
  fallbackPhones: string[] = [],
): Promise<'sent' | 'cancelled' | 'unknown' | 'unavailable'> {
  if (!(await SMS.isAvailableAsync())) return 'unavailable';
  const recipients = message.phoneNumber ? [message.phoneNumber] : fallbackPhones;
  const response = await SMS.sendSMSAsync(recipients, message.body);
  if (response.result === 'sent') {
    await updateScheduledMessageStatus(message.id, 'sent');
    await syncScheduledMessagesIfPermitted().catch(() => {});
  }
  return response.result;
}

/**
 * Opens Apple Messages (or the platform's default SMS app) with recipient and message body
 * pre-filled so the user can tap "+" -> "Send Later" inside Apple Messages.
 */
export async function openInMessagesForSendLater(
  phoneNumber: string | undefined,
  body: string,
): Promise<'opened' | 'unavailable'> {
  const url = buildMessagesAppUrl(phoneNumber, body, Platform.OS);
  try {
    await Linking.openURL(url);
    return 'opened';
  } catch {
    return 'unavailable';
  }
}

/**
 * Public iCloud link to the pre-built "Kindred Auto-Send" Apple Shortcut.
 * Once created on an iPhone with Kindred installed (Share -> Copy iCloud Link), paste the
 * `https://www.icloud.com/shortcuts/...` URL here to enable 1-tap Shortcut installation.
 */
export const KINDRED_SHORTCUT_ICLOUD_URL = '';

export const KINDRED_SHORTCUT_NAME = 'Kindred Auto-Send';

export function hasPrebuiltShortcutLink(url: string = KINDRED_SHORTCUT_ICLOUD_URL): boolean {
  return /^https:\/\/(www\.)?icloud\.com\/shortcuts\/[A-Za-z0-9_-]+/i.test(url.trim());
}

/**
 * Opens Apple's native "Add Shortcut" sheet for the pre-built Kindred Auto-Send shortcut.
 */
export async function openPrebuiltShortcutInstall(
  url: string = KINDRED_SHORTCUT_ICLOUD_URL,
): Promise<'opened' | 'unavailable'> {
  if (!hasPrebuiltShortcutLink(url)) return 'unavailable';
  try {
    await Linking.openURL(url.trim());
    return 'opened';
  } catch {
    return 'unavailable';
  }
}

/**
 * Opens Apple Shortcuts directly to the Automation tab so the user can tap "+" to connect
 * the Kindred Auto-Send shortcut to a daily Time of Day trigger.
 */
export async function openShortcutsCreateAutomation(): Promise<'opened' | 'unavailable'> {
  for (const url of ['shortcuts://automations', 'shortcuts://']) {
    try {
      await Linking.openURL(url);
      return 'opened';
    } catch {
      // Try next fallback URL scheme.
    }
  }
  return 'unavailable';
}

/**
 * Opens Apple Shortcuts directly to the existing Automations list so the user can edit
 * their daily Time of Day trigger when changing their default send time.
 */
export async function openShortcutsAutomationsList(): Promise<'opened' | 'unavailable'> {
  for (const url of ['shortcuts://automations', 'shortcuts://']) {
    try {
      await Linking.openURL(url);
      return 'opened';
    } catch {
      // Try next fallback URL scheme.
    }
  }
  return 'unavailable';
}
