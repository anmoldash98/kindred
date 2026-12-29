import { router, useFocusEffect } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  OnboardingFlow,
  type ConnectContactsResult,
} from '@/components/onboarding/onboarding-flow';
import { Avatar } from '@/components/ui/avatar';
import { PersonDetail, type PersonDetailChange } from '@/components/person/person-detail';
import { DateEditorModal, type DateSavePayload } from '@/components/ui/date-editor-modal';
import { KindredMark } from '@/components/ui/kindred-mark';
import { SectionHeader } from '@/components/ui/section-header';
import { loadCachedContacts, saveCachedContacts } from '@/database/contacts-cache-repository';
import { hasCompletedOnboarding, markOnboardingCompleted } from '@/database/onboarding-repository';
import {
  loadAllFavorites,
  loadAllReminderOverrides,
  loadHiddenContactIds,
  unhideContact,
} from '@/database/person-preferences-repository';
import {
  loadReminderSettings,
  saveReminderSettings,
} from '@/database/reminder-settings-repository';
import { loadAllScheduledMessages } from '@/database/scheduled-message-repository';
import type { ContactPerson } from '@/domain/contacts/types';
import { useSplitLayout } from '@/hooks/use-split-layout';
import {
  getSelectedContactId,
  setSelectedContactId,
  useSelectedContactId,
} from '@/navigation/selected-person';
import { buildUpcomingDates, type UpcomingContactDate } from '@/domain/dates/upcoming';
import {
  formatScheduledDateTime,
  isScheduledMessageDue,
  type ScheduledMessage,
} from '@/domain/messages/scheduled-message';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/domain/reminders/types';
import {
  addContactDate,
  getContactPermissionStatus,
  loadContacts,
  pickExistingContact,
  requestContactPermission,
  saveContactBirthday,
  subscribeToContactChanges,
  type ContactImportResult,
  type ContactPermissionStatus,
} from '@/services/contacts/contact-service';
import { USE_SAMPLE_CONTACTS } from '@/services/contacts/sample-contacts';
import { composeEventMessage } from '@/services/messages/birthday-message-service';
import { sendScheduledMessage } from '@/services/messages/scheduled-message-service';
import { registerReminderRefresh } from '@/services/notifications/reminder-refresh';
import { syncUpcomingDatesWidget } from '@/services/widgets/widget-sync';
import {
  buildScheduledMessageNotifications,
  getNotificationPermissionStatus,
  requestNotificationPermission,
  synchronizeNotifications,
  synchronizeScheduledMessageNotifications,
  type NotificationPermissionStatus,
} from '@/services/notifications/notification-scheduler';
import { BRAND, DISPLAY_FONT, getEventAccent, type AppTheme } from '@/theme/tokens';
import { useAppTheme } from '@/theme/use-app-theme';

const emptyResult: ContactImportResult = {
  people: [],
  totalContacts: 0,
  contactsWithBirthdays: 0,
  contactsWithOtherDates: 0,
};

function relativeDate(days: number): string {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

function shortDateStamp(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toLocaleUpperCase();
}

function TodayEventCard({
  event,
  theme,
  favorite,
  selected,
  onOpen,
}: {
  event: UpcomingContactDate;
  theme: AppTheme;
  favorite: boolean;
  selected: boolean;
  onOpen: (contactId: string) => void;
}) {
  const messageableType =
    event.type === 'birthday' || event.type === 'anniversary' ? event.type : undefined;
  const accent = getEventAccent(event.type, theme);

  const openMessage = async () => {
    if (!messageableType) return;
    const result = await composeEventMessage(event.person, messageableType);
    if (result === 'unavailable') {
      Alert.alert(
        'Messages unavailable',
        'The native Messages composer is not available in the iOS Simulator. Try this action on an iPhone.',
      );
    }
  };

  return (
    <Pressable
      onPress={() => onOpen(event.person.contactId)}
      style={({ pressed }) => [
        styles.todayCard,
        theme.cardShadow,
        {
          backgroundColor: selected ? theme.cobalt.soft : theme.surface,
          borderColor: selected ? theme.cobalt.solid : theme.border,
        },
        pressed && styles.rowPressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${event.person.displayName}, ${event.label}, Today`}
    >
      <View style={styles.todayTopRow}>
        <Avatar
          name={event.person.displayName}
          uri={event.person.thumbnailUri}
          size={44}
          theme={theme}
        />
        <View style={styles.rowCopy}>
          <View style={styles.nameRow}>
            <Text style={[styles.personName, { color: theme.ink }]} numberOfLines={1}>
              {event.person.displayName}
            </Text>
            {favorite && (
              <Text
                style={[styles.favoriteStar, { color: BRAND.amber }]}
                accessibilityLabel="Favorite"
              >
                ★
              </Text>
            )}
          </View>
          <Text style={[styles.eventMeta, { color: theme.inkSecondary }]} numberOfLines={1}>
            {event.label}
            {' · '}
            <Text style={[styles.relativeEmphasis, { color: accent.ink }]}>Today</Text>
          </Text>
        </View>
        <Text style={[styles.dateStamp, { color: accent.ink }]}>
          {shortDateStamp(event.occurrence)}
        </Text>
      </View>

      {messageableType && (
        <Pressable
          onPress={openMessage}
          style={({ pressed }) => [
            styles.messageButton,
            { backgroundColor: theme.cta.solid },
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Send ${messageableType === 'anniversary' ? 'an anniversary' : 'a birthday'} message to ${event.person.displayName}`}
        >
          <Text style={[styles.messageButtonText, { color: theme.cta.onSolid }]}>
            {messageableType === 'anniversary'
              ? 'Send anniversary message'
              : 'Send birthday message'}
          </Text>
        </Pressable>
      )}
    </Pressable>
  );
}

function UpcomingRow({
  event,
  theme,
  favorite,
  isLast,
  selected,
  onOpen,
}: {
  event: UpcomingContactDate;
  theme: AppTheme;
  favorite: boolean;
  isLast: boolean;
  selected: boolean;
  onOpen: (contactId: string) => void;
}) {
  const accent = getEventAccent(event.type, theme);
  const isTomorrow = event.daysUntil === 1;
  const isSoon = event.daysUntil > 1 && event.daysUntil <= 7;
  const stampColor =
    event.type === 'anniversary' || isTomorrow || isSoon ? accent.ink : theme.inkMuted;

  return (
    <Pressable
      onPress={() => onOpen(event.person.contactId)}
      style={({ pressed }) => [
        styles.upcomingRow,
        !isLast && {
          borderBottomColor: theme.divider,
          borderBottomWidth: StyleSheet.hairlineWidth,
        },
        selected && [styles.upcomingRowSelected, { backgroundColor: theme.cobalt.soft }],
        pressed && styles.rowPressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${event.person.displayName}, ${event.label}, ${relativeDate(event.daysUntil)}`}
    >
      <Avatar
        name={event.person.displayName}
        uri={event.person.thumbnailUri}
        size={42}
        theme={theme}
      />
      <View style={styles.rowCopy}>
        <View style={styles.nameRow}>
          <Text style={[styles.personName, { color: theme.ink }]} numberOfLines={1}>
            {event.person.displayName}
          </Text>
          {favorite && (
            <Text
              style={[styles.favoriteStar, { color: BRAND.amber }]}
              accessibilityLabel="Favorite"
            >
              ★
            </Text>
          )}
        </View>
        <Text style={[styles.eventMeta, { color: theme.inkSecondary }]} numberOfLines={1}>
          {event.label}
          {' · '}
          <Text
            style={
              isTomorrow
                ? [styles.relativeEmphasis, { color: theme.amber.ink }]
                : isSoon
                  ? [styles.relativeEmphasis, { color: theme.cobalt.ink }]
                  : undefined
            }
          >
            {relativeDate(event.daysUntil)}
          </Text>
        </Text>
      </View>
      <Text style={[styles.dateStamp, { color: stampColor }]}>
        {shortDateStamp(event.occurrence)}
      </Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { isSplit, listPaneWidth } = useSplitLayout();
  const selectedContactId = useSelectedContactId();
  const [permission, setPermission] = useState<ContactPermissionStatus>('undetermined');
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [result, setResult] = useState<ContactImportResult>(emptyResult);
  const [checking, setChecking] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pickingContact, setPickingContact] = useState(false);
  const [addingForPerson, setAddingForPerson] = useState<ContactPerson>();
  const [error, setError] = useState<string>();
  const [reminders, setReminders] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionStatus>('undetermined');
  const [reminderOverrides, setReminderOverrides] = useState<Record<string, ReminderSettings>>({});
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessage[]>([]);
  const hasCompletedInitialFocus = useRef(false);
  const contactsDirtyRef = useRef(false);
  const inFlightRefreshRef = useRef<Promise<ContactImportResult | undefined> | null>(null);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
    [],
  );

  const refresh = useCallback(async (): Promise<ContactImportResult | undefined> => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }
    const run = (async () => {
      setError(undefined);
      contactsDirtyRef.current = false;
      try {
        const loaded = await loadContacts();
        setResult(loaded);
        // Sample people must not outlive sample mode in the on-device cache.
        if (!USE_SAMPLE_CONTACTS) void saveCachedContacts(loaded).catch(() => {});
        return loaded;
      } catch {
        setError('Kindred could not read your contacts. Please try again.');
        return undefined;
      } finally {
        inFlightRefreshRef.current = null;
      }
    })();
    inFlightRefreshRef.current = run;
    return run;
  }, []);

  useEffect(() => {
    if (permission !== 'granted') return;
    return subscribeToContactChanges(() => {
      contactsDirtyRef.current = true;
    });
  }, [permission]);

  useEffect(() => {
    void (async () => {
      try {
        const [
          contactStatus,
          notifStatus,
          completed,
          savedSettings,
          cachedContacts,
          savedOverrides,
          savedFavorites,
          savedHiddenIds,
          savedScheduledMessages,
        ] = await Promise.all([
          getContactPermissionStatus(),
          getNotificationPermissionStatus(),
          hasCompletedOnboarding(),
          loadReminderSettings(),
          loadCachedContacts(),
          loadAllReminderOverrides(),
          loadAllFavorites(),
          loadHiddenContactIds(),
          loadAllScheduledMessages(),
        ]);

        setPermission(contactStatus);
        setNotificationPermission(notifStatus);
        setReminders(savedSettings);
        setReminderOverrides(savedOverrides);
        setFavorites(savedFavorites);
        setHiddenIds(savedHiddenIds);
        setScheduledMessages(savedScheduledMessages);
        setOnboardingComplete(
          contactStatus === 'granted' && (completed || notifStatus !== 'undetermined'),
        );

        if (contactStatus === 'granted') {
          if (cachedContacts) {
            setResult(cachedContacts);
            void refresh();
          } else {
            await Promise.race([
              refresh(),
              new Promise<void>((resolve) => setTimeout(resolve, 2000)),
            ]);
          }
        }
      } finally {
        setChecking(false);
        void SplashScreen.hideAsync().catch(() => {});
      }
    })();
  }, [refresh]);

  const reloadPreferences = useCallback(async () => {
    const [
      savedSettings,
      status,
      overrides,
      savedFavorites,
      savedHiddenIds,
      savedScheduledMessages,
    ] = await Promise.all([
      loadReminderSettings(),
      getNotificationPermissionStatus(),
      loadAllReminderOverrides(),
      loadAllFavorites(),
      loadHiddenContactIds(),
      loadAllScheduledMessages(),
    ]);
    setReminders(savedSettings);
    setNotificationPermission(status);
    setReminderOverrides(overrides);
    setFavorites(savedFavorites);
    setHiddenIds(savedHiddenIds);
    setScheduledMessages(savedScheduledMessages);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!hasCompletedInitialFocus.current) {
        hasCompletedInitialFocus.current = true;
        return;
      }
      if (permission === 'granted' && contactsDirtyRef.current) {
        void refresh();
      }
      void reloadPreferences().catch(() => {});
    }, [permission, refresh, reloadPreferences]),
  );

  const isFocusedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      return () => {
        isFocusedRef.current = false;
      };
    }, []),
  );

  // In two panes a tap fills the details pane; in one pane it pushes the person screen.
  const openPerson = useCallback(
    (contactId: string) => {
      setSelectedContactId(contactId);
      if (!isSplit) {
        router.push({ pathname: '/person/[contactId]', params: { contactId } });
      }
    },
    [isSplit],
  );

  // Going from two panes to one (for example folding an iPhone Duo) keeps the open person on
  // screen by pushing their details. The reverse is handled by the person route.
  const wasSplitRef = useRef(isSplit);
  useEffect(() => {
    const wasSplit = wasSplitRef.current;
    wasSplitRef.current = isSplit;
    if (!wasSplit || isSplit || !isFocusedRef.current) return;
    const contactId = getSelectedContactId();
    if (contactId) {
      router.push({ pathname: '/person/[contactId]', params: { contactId } });
    }
  }, [isSplit]);

  const handlePersonChanged = useCallback(
    (change: PersonDetailChange) => {
      if (change === 'dates') {
        void refresh();
      }
      if (change === 'hidden') {
        setSelectedContactId(undefined);
      }
      void reloadPreferences().catch(() => {});
    },
    [refresh, reloadPreferences],
  );

  const requestContactsFromOnboarding = async (): Promise<ConnectContactsResult> => {
    setError(undefined);
    try {
      const status = await requestContactPermission();
      setPermission(status);
      if (status === 'granted') {
        const loaded = await refresh();
        const discoveredDatesCount = loaded
          ? buildUpcomingDates(loaded.people, new Date()).length
          : 0;
        return { status, discoveredDatesCount };
      }
      return { status, discoveredDatesCount: 0 };
    } catch {
      setError('Kindred could not request Contacts access. Please try again.');
      return { status: permission, discoveredDatesCount: 0 };
    }
  };

  const completeOnboarding = async (
    chosenReminders: ReminderSettings,
    enableNotifications: boolean,
  ) => {
    setError(undefined);
    try {
      await saveReminderSettings(chosenReminders);
      setReminders(chosenReminders);
      if (enableNotifications) {
        const status = await requestNotificationPermission();
        setNotificationPermission(status);
      }
      await markOnboardingCompleted();
      setOnboardingComplete(true);
    } catch {
      setError('Kindred could not finish setup. Please try again.');
    }
  };

  const pullToRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const handleAddDateForContact = async () => {
    if (pickingContact) return;
    setPickingContact(true);
    setError(undefined);
    try {
      const picked = await pickExistingContact();
      if (picked) {
        setAddingForPerson(picked);
      }
    } catch {
      setError('Kindred could not open your contacts picker. Please try again.');
    } finally {
      setPickingContact(false);
    }
  };

  const handleSavePickedDate = async (payload: DateSavePayload) => {
    if (!addingForPerson) return;
    if (payload.kind === 'birthday') {
      await saveContactBirthday(addingForPerson.contactId, payload.date);
    } else {
      await addContactDate(addingForPerson.contactId, payload.label, payload.date);
    }
    if (hiddenIds[addingForPerson.contactId]) {
      await unhideContact(addingForPerson.contactId);
      await reloadPreferences();
    }
    await refresh();
  };

  const visiblePeople = useMemo(
    () => result.people.filter((person) => !hiddenIds[person.contactId]),
    [hiddenIds, result.people],
  );
  // Bumped whenever the app returns to the foreground so "today", the countdowns and the
  // scheduled reminders move forward even if the app was suspended for days.
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setClockTick((tick) => tick + 1);
        void reloadPreferences().catch(() => {});
      }
    });
    return () => subscription.remove();
  }, [reloadPreferences]);

  const events = useMemo(
    () => buildUpcomingDates(visiblePeople, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clockTick intentionally re-reads the clock
    [visiblePeople, clockTick],
  );
  const todayEvents = useMemo(() => events.filter((event) => event.daysUntil === 0), [events]);
  const comingUpEvents = useMemo(() => events.filter((event) => event.daysUntil > 0), [events]);
  const activeScheduledMessages = useMemo(
    () =>
      scheduledMessages.filter((item) => item.status === 'scheduled' && !hiddenIds[item.contactId]),
    [hiddenIds, scheduledMessages],
  );

  const handleSendDueMessage = useCallback(
    async (message: ScheduledMessage) => {
      const person = result.people.find((item) => item.contactId === message.contactId);
      const outcome = await sendScheduledMessage(message, person?.phoneNumbers ?? []);
      if (outcome === 'unavailable') {
        Alert.alert(
          'Messages unavailable',
          'The native Messages composer is not available in the iOS Simulator. Try this action on an iPhone.',
        );
        return;
      }
      if (outcome === 'sent') {
        await reloadPreferences();
      }
    },
    [reloadPreferences, result.people],
  );

  // The Home Screen widget only needs Contacts, so it updates even when notifications are off.
  useEffect(() => {
    if (!onboardingComplete || permission !== 'granted') return;
    void syncUpcomingDatesWidget(visiblePeople);
  }, [clockTick, onboardingComplete, permission, visiblePeople]);

  useEffect(() => {
    if (!onboardingComplete || notificationPermission !== 'granted') return;
    const now = new Date();
    const visibleScheduled = scheduledMessages.filter((item) => !hiddenIds[item.contactId]);
    const reservedSlots = buildScheduledMessageNotifications(visibleScheduled, now).length;
    void Promise.all([
      synchronizeNotifications(events, reminders, now, reminderOverrides, reservedSlots),
      synchronizeScheduledMessageNotifications(visibleScheduled, now),
    ])
      .then(() => registerReminderRefresh().catch(() => {}))
      .catch(() => {
        setError('Kindred could not update your scheduled reminders.');
      });
  }, [
    events,
    hiddenIds,
    notificationPermission,
    onboardingComplete,
    reminderOverrides,
    reminders,
    scheduledMessages,
  ]);

  if (checking) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.cobalt.solid} accessibilityLabel="Loading contacts" />
      </SafeAreaView>
    );
  }

  if (permission !== 'granted' || !onboardingComplete) {
    const initialStep =
      permission === 'granted'
        ? events.length > 0
          ? 'reminders'
          : 'first_date'
        : permission === 'denied'
          ? 'contacts'
          : 'welcome';
    return (
      <OnboardingFlow
        initialStep={initialStep}
        contactPermission={permission}
        discoveredDatesCount={events.length}
        initialReminders={reminders}
        theme={theme}
        error={error}
        onRequestContacts={requestContactsFromOnboarding}
        onDateAdded={async () => {
          await refresh();
        }}
        onComplete={completeOnboarding}
      />
    );
  }

  const summaryLine = `${result.totalContacts} ${result.totalContacts === 1 ? 'contact' : 'contacts'} · ${result.contactsWithBirthdays} ${result.contactsWithBirthdays === 1 ? 'birthday' : 'birthdays'} · ${result.contactsWithOtherDates} ${result.contactsWithOtherDates === 1 ? 'other date' : 'other dates'}`;

  // Only highlight a selection while it is visible beside the list.
  const highlightedContactId = isSplit ? selectedContactId : undefined;

  // The root stays the same shape in both layouts, so the list keeps its scroll position as
  // the window resizes. Each pane pads only the screen edges it touches (the iPhone Duo can
  // put its status bar rail on the left or right edge).
  return (
    <View
      style={[
        styles.screen,
        isSplit && styles.splitRow,
        { backgroundColor: theme.background, paddingTop: insets.top },
      ]}
    >
      <View style={isSplit ? { width: listPaneWidth } : styles.screen}>
        <FlatList
          data={comingUpEvents}
          keyExtractor={(item) => item.key}
          extraData={highlightedContactId}
          contentContainerStyle={[
            styles.listContent,
            { paddingLeft: 22 + insets.left, paddingRight: 22 + (isSplit ? 0 : insets.right) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={pullToRefresh}
              tintColor={theme.cobalt.solid}
            />
          }
          ListHeaderComponent={
            <View>
              <View style={styles.topBar}>
                <KindredMark size={26} theme={theme} showWordmark wordmarkSize={19} />
                <Pressable
                  onPress={() => router.push('/settings')}
                  style={({ pressed }) => [styles.settingsButton, pressed && styles.buttonPressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Open Settings"
                >
                  <Text style={[styles.settingsButtonText, { color: theme.cobalt.ink }]}>
                    Settings
                  </Text>
                </Pressable>
              </View>

              <View style={[styles.heroHeader, { borderBottomColor: theme.divider }]}>
                <Text style={[styles.dateLine, { color: theme.inkMuted }]}>{todayFormatted}</Text>
                <Text style={[styles.heading, { color: theme.ink }]}>Who matters today?</Text>
                <Text style={[styles.summaryLine, { color: theme.inkMuted }]}>{summaryLine}</Text>
              </View>

              <SectionHeader title="Today" theme={theme} count={todayEvents.length} />
              {todayEvents.length > 0 ? (
                <View style={styles.todayList}>
                  {todayEvents.map((event) => (
                    <TodayEventCard
                      key={event.key}
                      event={event}
                      theme={theme}
                      favorite={Boolean(favorites[event.person.contactId])}
                      selected={highlightedContactId === event.person.contactId}
                      onOpen={openPerson}
                    />
                  ))}
                </View>
              ) : (
                <View
                  style={[
                    styles.todayEmpty,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.todayEmptyText, { color: theme.inkMuted }]}>
                    No birthdays or important dates today.
                  </Text>
                </View>
              )}

              {activeScheduledMessages.length > 0 && (
                <>
                  <SectionHeader
                    title="Scheduled Messages"
                    theme={theme}
                    count={activeScheduledMessages.length}
                  />
                  <View style={styles.todayList}>
                    {activeScheduledMessages.map((message) => {
                      const now = new Date();
                      const due = isScheduledMessageDue(message, now);
                      const scheduledDate = new Date(message.scheduledFor);
                      return (
                        <Pressable
                          key={message.id}
                          onPress={() => openPerson(message.contactId)}
                          style={({ pressed }) => [
                            styles.todayCard,
                            theme.cardShadow,
                            {
                              backgroundColor:
                                highlightedContactId === message.contactId
                                  ? theme.cobalt.soft
                                  : theme.surface,
                              borderColor: due
                                ? theme.amber.border
                                : highlightedContactId === message.contactId
                                  ? theme.cobalt.solid
                                  : theme.border,
                            },
                            pressed && styles.rowPressed,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Scheduled message for ${message.contactName}`}
                        >
                          <View style={styles.scheduledCardHeader}>
                            <Text
                              style={[styles.personName, { color: theme.ink }]}
                              numberOfLines={1}
                            >
                              {message.contactName}
                            </Text>
                            <Text
                              style={[
                                styles.scheduledMeta,
                                { color: due ? theme.amber.ink : theme.cobalt.ink },
                              ]}
                            >
                              {due ? 'Ready to send' : formatScheduledDateTime(scheduledDate, now)}
                            </Text>
                          </View>
                          <Text
                            style={[styles.scheduledSnippet, { color: theme.inkSecondary }]}
                            numberOfLines={2}
                          >
                            {message.body}
                          </Text>
                          {due && (
                            <Pressable
                              onPress={() => void handleSendDueMessage(message)}
                              style={({ pressed }) => [
                                styles.messageButton,
                                { backgroundColor: theme.cta.solid },
                                pressed && styles.buttonPressed,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`Send scheduled message to ${message.contactName}`}
                            >
                              <Text
                                style={[styles.messageButtonText, { color: theme.cta.onSolid }]}
                              >
                                Send message now
                              </Text>
                            </Pressable>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}

              <SectionHeader title="Coming Up" theme={theme} count={comingUpEvents.length} />
              {error && (
                <Text style={[styles.errorText, { color: theme.danger.ink }]}>{error}</Text>
              )}
            </View>
          }
          ListEmptyComponent={
            events.length === 0 ? (
              <View
                style={[
                  styles.empty,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.emptyTitle, { color: theme.ink }]}>
                  No important dates yet
                </Text>
                <Text style={[styles.emptyBody, { color: theme.inkSecondary }]}>
                  Pick anyone from your contacts to add their birthday, anniversary, or another
                  important date.
                </Text>
                <Pressable
                  onPress={handleAddDateForContact}
                  disabled={pickingContact}
                  style={({ pressed }) => [
                    styles.emptyAction,
                    { backgroundColor: theme.cta.solid },
                    pressed && styles.buttonPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Add a birthday or date"
                >
                  <Text style={[styles.emptyActionText, { color: theme.cta.onSolid }]}>
                    Add a birthday or date
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Text style={[styles.comingUpEmpty, { color: theme.inkMuted }]}>
                Nothing else is coming up yet.
              </Text>
            )
          }
          renderItem={({ item, index }) => (
            <UpcomingRow
              event={item}
              theme={theme}
              favorite={Boolean(favorites[item.person.contactId])}
              isLast={index === comingUpEvents.length - 1}
              selected={highlightedContactId === item.person.contactId}
              onOpen={openPerson}
            />
          )}
        />

        <Pressable
          onPress={handleAddDateForContact}
          disabled={pickingContact}
          style={({ pressed }) => [
            styles.fab,
            theme.cardShadow,
            {
              backgroundColor: theme.cta.solid,
              bottom: Math.max(22, insets.bottom + 14),
              right: 22 + (isSplit ? 0 : insets.right),
            },
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Add birthday or date for a contact"
        >
          {pickingContact ? (
            <ActivityIndicator size="small" color={theme.cta.onSolid} />
          ) : (
            <SymbolView
              name="plus"
              size={22}
              weight="semibold"
              tintColor={theme.cta.onSolid}
              fallback={<Text style={[styles.fabFallback, { color: theme.cta.onSolid }]}>+</Text>}
            />
          )}
        </Pressable>
      </View>

      {isSplit && (
        <>
          <View style={[styles.paneDivider, { backgroundColor: theme.divider }]} />
          <View
            style={[
              styles.detailPane,
              { paddingRight: insets.right, paddingBottom: insets.bottom },
            ]}
          >
            {selectedContactId ? (
              <PersonDetail
                key={selectedContactId}
                contactId={selectedContactId}
                variant="pane"
                onChanged={handlePersonChanged}
              />
            ) : (
              <View style={styles.detailPlaceholder}>
                <KindredMark size={44} theme={theme} />
                <Text style={[styles.detailPlaceholderTitle, { color: theme.ink }]}>
                  Pick someone
                </Text>
                <Text style={[styles.detailPlaceholderBody, { color: theme.inkMuted }]}>
                  Tap a name to see their dates and reminders here.
                </Text>
              </View>
            )}
          </View>
        </>
      )}

      <DateEditorModal
        visible={Boolean(addingForPerson)}
        target={
          addingForPerson
            ? {
                kind: 'add',
                initialPreset: addingForPerson.birthday ? 'anniversary' : 'birthday',
              }
            : undefined
        }
        contactName={addingForPerson?.displayName}
        hasBirthday={Boolean(addingForPerson?.birthday)}
        theme={theme}
        onClose={() => setAddingForPerson(undefined)}
        onSave={handleSavePickedDate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  buttonPressed: { opacity: 0.82 },
  rowPressed: { opacity: 0.72 },

  listContent: { paddingHorizontal: 22, paddingBottom: 104 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 22,
  },
  settingsButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingLeft: 12,
  },
  settingsButtonText: { fontSize: 15, fontWeight: '600' },

  heroHeader: {
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  dateLine: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 5,
  },
  heading: {
    fontFamily: DISPLAY_FONT,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  summaryLine: {
    fontSize: 13,
    marginTop: 10,
  },

  todayList: { gap: 10, marginBottom: 10 },
  todayCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    gap: 12,
  },
  todayTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  todayEmpty: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 15,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  todayEmptyText: { fontSize: 14, lineHeight: 20 },

  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    paddingVertical: 11,
    gap: 12,
  },
  // Widens the highlight past the text without moving the row's content.
  upcomingRowSelected: {
    borderRadius: 12,
    marginHorizontal: -10,
    paddingHorizontal: 10,
    borderBottomColor: 'transparent',
  },
  rowCopy: { flex: 1 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  personName: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  favoriteStar: {
    fontSize: 12,
  },
  eventMeta: {
    fontSize: 14,
    marginTop: 2,
  },
  relativeEmphasis: {
    fontWeight: '600',
  },
  dateStamp: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  messageButton: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  messageButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scheduledCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scheduledMeta: {
    fontSize: 12,
    fontWeight: '700',
  },
  scheduledSnippet: {
    fontSize: 14,
    lineHeight: 19,
  },
  empty: {
    padding: 20,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginBottom: 5 },
  emptyBody: { fontSize: 14, lineHeight: 20 },
  emptyAction: {
    marginTop: 16,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emptyActionText: {
    fontSize: 15,
    fontWeight: '600',
  },
  comingUpEmpty: { fontSize: 14, paddingVertical: 8 },
  errorText: { fontSize: 13, lineHeight: 18, marginTop: 12 },
  splitRow: { flexDirection: 'row' },
  paneDivider: { width: StyleSheet.hairlineWidth },
  detailPane: { flex: 1 },
  detailPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  detailPlaceholderTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 8,
  },
  detailPlaceholderBody: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
  fab: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabFallback: {
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '500',
  },
});
