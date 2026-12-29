import type { ContactImportResult } from '@/services/contacts/contact-service';

import { syncUpcomingDatesWidget } from '@/services/widgets/widget-sync';

import { refreshRemindersFromStoredData } from '../reminder-refresh';
import {
  getNotificationPermissionStatus,
  synchronizeNotifications,
  synchronizeScheduledMessageNotifications,
} from '../notification-scheduler';

jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  BackgroundTaskStatus: { Restricted: 1, Available: 2 },
  getStatusAsync: jest.fn(),
  registerTaskAsync: jest.fn(),
}));
jest.mock('expo-task-manager', () => ({
  defineTask: jest.fn(),
  isTaskRegisteredAsync: jest.fn(),
}));
jest.mock('../notification-scheduler', () => ({
  buildScheduledMessageNotifications: jest.fn(() => []),
  getNotificationPermissionStatus: jest.fn(),
  synchronizeNotifications: jest.fn(async () => 0),
  synchronizeScheduledMessageNotifications: jest.fn(async () => 0),
}));
jest.mock('@/services/widgets/widget-sync', () => ({ syncUpcomingDatesWidget: jest.fn() }));
jest.mock('@/database/contacts-cache-repository', () => ({ loadCachedContacts: jest.fn() }));
jest.mock('@/database/onboarding-repository', () => ({ hasCompletedOnboarding: jest.fn() }));
jest.mock('@/database/scheduled-message-repository', () => ({
  loadAllScheduledMessages: jest.fn(async () => []),
}));
jest.mock('@/database/person-preferences-repository', () => ({
  loadAllReminderOverrides: jest.fn(async () => ({})),
  loadHiddenContactIds: jest.fn(async () => ({ hidden: true })),
}));
jest.mock('@/database/reminder-settings-repository', () => ({
  loadReminderSettings: jest.fn(
    async () => jest.requireActual('@/domain/reminders/types').DEFAULT_REMINDER_SETTINGS,
  ),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { loadCachedContacts } = require('@/database/contacts-cache-repository');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { hasCompletedOnboarding } = require('@/database/onboarding-repository');

const person = (contactId: string) => ({
  contactId,
  displayName: contactId,
  givenName: contactId,
  birthday: { month: 8, day: 12 },
  importantDates: [],
});
const cached: ContactImportResult = {
  people: [person('kept'), person('hidden')],
  totalContacts: 2,
  contactsWithBirthdays: 2,
  contactsWithOtherDates: 0,
};

describe('refreshRemindersFromStoredData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getNotificationPermissionStatus as jest.Mock).mockResolvedValue('granted');
    (loadCachedContacts as jest.Mock).mockResolvedValue(cached);
    (hasCompletedOnboarding as jest.Mock).mockResolvedValue(true);
  });

  it('reschedules from cached contacts and skips hidden people', async () => {
    await expect(refreshRemindersFromStoredData(new Date(2026, 7, 1))).resolves.toBe(true);
    const [events] = (synchronizeNotifications as jest.Mock).mock.calls[0];
    expect(events.map((item: { person: { contactId: string } }) => item.person.contactId)).toEqual([
      'kept',
    ]);
    expect(synchronizeScheduledMessageNotifications).toHaveBeenCalledTimes(1);
  });

  it('refreshes the widget but not notifications when permission is denied', async () => {
    (getNotificationPermissionStatus as jest.Mock).mockResolvedValue('denied');
    await expect(refreshRemindersFromStoredData()).resolves.toBe(false);
    expect(synchronizeNotifications).not.toHaveBeenCalled();
    expect(syncUpcomingDatesWidget).toHaveBeenCalledTimes(1);
  });

  it('gives the widget only visible people', async () => {
    await refreshRemindersFromStoredData(new Date(2026, 7, 1));
    const [people] = (syncUpcomingDatesWidget as jest.Mock).mock.calls[0];
    expect(people.map((person: { contactId: string }) => person.contactId)).toEqual(['kept']);
  });

  it('does nothing before onboarding or without cached contacts', async () => {
    (hasCompletedOnboarding as jest.Mock).mockResolvedValue(false);
    await expect(refreshRemindersFromStoredData()).resolves.toBe(false);
    (hasCompletedOnboarding as jest.Mock).mockResolvedValue(true);
    (loadCachedContacts as jest.Mock).mockResolvedValue(undefined);
    await expect(refreshRemindersFromStoredData()).resolves.toBe(false);
    expect(synchronizeNotifications).not.toHaveBeenCalled();
    expect(syncUpcomingDatesWidget).not.toHaveBeenCalled();
  });
});
