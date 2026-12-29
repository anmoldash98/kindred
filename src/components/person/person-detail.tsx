import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { AutoSendSetupModal } from '@/components/ui/auto-send-setup-modal';
import { Avatar } from '@/components/ui/avatar';
import {
  DateEditorModal,
  type DateSavePayload,
  type EditableDateTarget,
} from '@/components/ui/date-editor-modal';
import { ScheduleMessageModal } from '@/components/ui/schedule-message-modal';
import { SectionHeader } from '@/components/ui/section-header';
import {
  DEFAULT_AUTO_SEND_CONFIG,
  loadAutoSendConfig,
  type AutoSendConfig,
} from '@/database/auto-send-repository';
import {
  hideContact,
  loadAllReminderOverrides,
  loadHiddenContactIds,
  loadPersonPreferences,
  savePersonReminderOverride,
  setPersonFavorite,
} from '@/database/person-preferences-repository';
import { loadReminderSettings } from '@/database/reminder-settings-repository';
import {
  deleteScheduledMessage,
  loadAllScheduledMessages,
  loadScheduledMessagesForContact,
  saveScheduledMessage,
} from '@/database/scheduled-message-repository';
import type { ContactPerson } from '@/domain/contacts/types';
import { buildUpcomingDates, type UpcomingContactDate } from '@/domain/dates/upcoming';
import {
  formatScheduledDateTime,
  isEligibleForIMessageSendLater,
  isScheduledMessageDue,
  type ScheduledMessage,
  type ScheduledMessageInput,
} from '@/domain/messages/scheduled-message';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/domain/reminders/types';
import {
  setPendingScheduledMessageId,
  usePendingScheduledMessageId,
} from '@/navigation/pending-scheduled-message';
import {
  addContactDate,
  deleteContactDate,
  editContactInNativeForm,
  loadContactById,
  loadContacts,
  saveContactBirthday,
  updateContactDate,
} from '@/services/contacts/contact-service';
import {
  openInMessagesForSendLater,
  sendScheduledMessage,
} from '@/services/messages/scheduled-message-service';
import {
  buildScheduledMessageNotifications,
  getNotificationPermissionStatus,
  requestNotificationPermission,
  synchronizeNotifications,
  synchronizeScheduledMessageNotifications,
} from '@/services/notifications/notification-scheduler';
import { BRAND, DISPLAY_FONT, getEventAccent } from '@/theme/tokens';
import { useAppTheme } from '@/theme/use-app-theme';

function formattedTime(hour: number): string {
  return new Date(2026, 0, 1, hour).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export type PersonDetailChange =
  'favorite' | 'reminders' | 'dates' | 'hidden' | 'scheduled_messages';

type PersonDetailProps = {
  contactId: string;
  /**
   * `screen`: a pushed screen with its own back button.
   * `pane`: the details pane beside the people list in the two-pane layout.
   */
  variant: 'screen' | 'pane';
  onBack?: () => void;
  /** Called after this person's data changes, so a list shown alongside can refresh. */
  onChanged?: (change: PersonDetailChange) => void;
};

/**
 * Person details: dates, favorite, and reminder overrides. Safe-area insets are left to the
 * caller, because a pane only touches some screen edges.
 */
export function PersonDetail({ contactId, variant, onBack, onChanged }: PersonDetailProps) {
  const theme = useAppTheme();
  const [person, setPerson] = useState<ContactPerson>();
  const [favorite, setFavorite] = useState(false);
  const [globalSettings, setGlobalSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [override, setOverride] = useState<ReminderSettings>();
  const [editorTarget, setEditorTarget] = useState<EditableDateTarget>();
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessage[]>([]);
  const [autoSendConfig, setAutoSendConfig] = useState<AutoSendConfig>(DEFAULT_AUTO_SEND_CONFIG);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [autoSendSetupOpen, setAutoSendSetupOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<ScheduledMessage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const pendingScheduledMessageId = usePendingScheduledMessageId();

  useEffect(() => {
    if (!contactId) return;
    void Promise.all([
      loadContactById(contactId),
      loadPersonPreferences(contactId),
      loadReminderSettings(),
      loadScheduledMessagesForContact(contactId),
      loadAutoSendConfig(),
    ])
      .then(([loadedPerson, preferences, defaults, loadedScheduled, loadedAutoSend]) => {
        setPerson(loadedPerson);
        setFavorite(preferences.favorite);
        setOverride(preferences.reminderOverride);
        setGlobalSettings(defaults);
        setScheduledMessages(loadedScheduled);
        setAutoSendConfig(loadedAutoSend);
      })
      .catch(() => setError('Kindred could not load this person.'))
      .finally(() => setLoading(false));
  }, [contactId]);

  useEffect(() => {
    if (!contactId) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void loadScheduledMessagesForContact(contactId)
        .then(setScheduledMessages)
        .catch(() => {});
    });
    return () => subscription.remove();
  }, [contactId]);

  const events = useMemo(() => (person ? buildUpcomingDates([person], new Date()) : []), [person]);
  const activeSettings = override ?? globalSettings;

  const reschedule = async () => {
    if ((await getNotificationPermissionStatus()) !== 'granted') return;
    const now = new Date();
    const [contacts, overrides, hiddenIds, allScheduled] = await Promise.all([
      loadContacts(),
      loadAllReminderOverrides(),
      loadHiddenContactIds(),
      loadAllScheduledMessages(),
    ]);
    const visiblePeople = contacts.people.filter((item) => !hiddenIds[item.contactId]);
    const reservedSlots = buildScheduledMessageNotifications(allScheduled, now).length;
    await synchronizeNotifications(
      buildUpcomingDates(visiblePeople, now),
      globalSettings,
      now,
      overrides,
      reservedSlots,
    );
    await synchronizeScheduledMessageNotifications(allScheduled, now);
  };

  const reloadScheduledMessages = async () => {
    if (!contactId) return;
    const updated = await loadScheduledMessagesForContact(contactId);
    setScheduledMessages(updated);
  };

  const handleSendScheduledMessage = async (message: ScheduledMessage) => {
    const result = await sendScheduledMessage(message, person?.phoneNumbers ?? []);
    if (result === 'unavailable') {
      Alert.alert(
        'Messages unavailable',
        'The native Messages composer is not available in the iOS Simulator. Try this action on an iPhone.',
      );
      return;
    }
    if (result === 'sent') {
      await reloadScheduledMessages();
      await reschedule();
      onChanged?.('scheduled_messages');
    }
  };

  useEffect(() => {
    if (loading || !person || !pendingScheduledMessageId) return;
    const match = scheduledMessages.find((item) => item.id === pendingScheduledMessageId);
    if (!match) return;
    setPendingScheduledMessageId(undefined);
    let active = true;
    void sendScheduledMessage(match, person.phoneNumbers ?? []).then(async (result) => {
      if (!active) return;
      if (result === 'unavailable') {
        Alert.alert(
          'Messages unavailable',
          'The native Messages composer is not available in the iOS Simulator. Try this action on an iPhone.',
        );
        return;
      }
      if (result === 'sent') {
        const updated = await loadScheduledMessagesForContact(contactId);
        if (!active) return;
        setScheduledMessages(updated);
        onChanged?.('scheduled_messages');
      }
    });
    return () => {
      active = false;
    };
  }, [contactId, loading, onChanged, pendingScheduledMessageId, person, scheduledMessages]);

  const ensureNotificationPermissionForSchedule = async () => {
    let status = await getNotificationPermissionStatus();
    if (status === 'undetermined') {
      status = await requestNotificationPermission();
    }
    if (status === 'denied') {
      Alert.alert(
        'Notifications are off',
        'Your scheduled message is saved in Kindred, but iOS notifications are turned off. Enable notifications in iOS Settings to get reminded when it is time to send.',
      );
    }
  };

  const handleSaveScheduledMessage = async (input: ScheduledMessageInput) => {
    setError(undefined);
    await ensureNotificationPermissionForSchedule();
    await saveScheduledMessage(input);
    await reloadScheduledMessages();
    void reschedule().catch(() => {});
    onChanged?.('scheduled_messages');
  };

  const handleHandOffScheduledMessage = async (input: ScheduledMessageInput) => {
    setError(undefined);
    const result = await openInMessagesForSendLater(input.phoneNumber, input.body);
    if (result === 'unavailable') {
      Alert.alert(
        'Messages unavailable',
        'Apple Messages could not be opened on this device. You can still tap Save to get a Kindred reminder notification instead.',
      );
      return;
    }
    await saveScheduledMessage({ ...input, status: 'handed_off' });
    await reloadScheduledMessages();
    void reschedule().catch(() => {});
    onChanged?.('scheduled_messages');
  };

  const handleQuickHandOff = async (message: ScheduledMessage) => {
    await handleHandOffScheduledMessage({
      id: message.id,
      contactId: message.contactId,
      contactName: message.contactName,
      phoneNumber: message.phoneNumber ?? person?.phoneNumbers?.[0],
      body: message.body,
      scheduledFor: new Date(message.scheduledFor),
      status: 'handed_off',
    });
  };

  const handleDeleteScheduledMessage = async (id: string) => {
    setError(undefined);
    await deleteScheduledMessage(id);
    await reloadScheduledMessages();
    void reschedule().catch(() => {});
    onChanged?.('scheduled_messages');
  };

  const reloadPersonAndNotifications = async () => {
    if (!contactId) return;
    const updated = await loadContactById(contactId);
    setPerson(updated);
    onChanged?.('dates');
    await reschedule();
  };

  const toggleFavorite = async () => {
    if (!contactId) return;
    const next = !favorite;
    setFavorite(next);
    try {
      await setPersonFavorite(contactId, next);
      onChanged?.('favorite');
    } catch {
      setFavorite(!next);
      setError('Kindred could not update this favorite.');
    }
  };

  const setUsesOverride = async (enabled: boolean) => {
    if (!contactId) return;
    const next = enabled ? { ...globalSettings } : undefined;
    setOverride(next);
    try {
      await savePersonReminderOverride(contactId, next);
      onChanged?.('reminders');
      await reschedule();
    } catch {
      setError('Kindred could not update this reminder override.');
    }
  };

  const updateOverride = async (next: ReminderSettings) => {
    if (!contactId) return;
    setOverride(next);
    try {
      await savePersonReminderOverride(contactId, next);
      onChanged?.('reminders');
      await reschedule();
    } catch {
      setError('Kindred could not update this reminder override.');
    }
  };

  const openContact = async () => {
    if (!contactId) return;
    setError(undefined);
    try {
      await editContactInNativeForm(contactId);
      await reloadPersonAndNotifications();
    } catch {
      setError('Kindred could not open this person in Contacts.');
    }
  };

  const openEditorForEvent = (event: UpcomingContactDate) => {
    if (!person) return;
    if (event.key === `${person.contactId}:birthday`) {
      setEditorTarget({ kind: 'birthday', date: person.birthday });
      return;
    }
    const rawId = event.key.slice(person.contactId.length + 1);
    const sourceDate = person.importantDates.find((item) => item.id === rawId);
    if (!sourceDate) return;
    setEditorTarget({
      kind: 'date',
      dateId: sourceDate.id,
      label: sourceDate.label ?? 'other',
      date: sourceDate.date,
    });
  };

  const handleSaveDate = async (payload: DateSavePayload) => {
    if (!contactId) return;
    setError(undefined);
    if (payload.kind === 'birthday') {
      await saveContactBirthday(contactId, payload.date);
    } else if (payload.dateId) {
      await updateContactDate(contactId, payload.dateId, payload.label, payload.date);
    } else {
      await addContactDate(contactId, payload.label, payload.date);
    }
    await reloadPersonAndNotifications();
  };

  const handleDeleteDate = async (target: Exclude<EditableDateTarget, { kind: 'add' }>) => {
    if (!contactId) return;
    setError(undefined);
    if (target.kind === 'birthday') {
      await saveContactBirthday(contactId, null);
    } else {
      await deleteContactDate(contactId, target.dateId, target.label, target.date);
    }
    await reloadPersonAndNotifications();
  };

  const confirmHidePerson = () => {
    if (!person) return;
    Alert.alert(
      `Hide ${person.displayName} from Kindred?`,
      'They will be removed from Today, Coming Up, and reminders. This will not delete them from Apple Contacts, and you can unhide them anytime in Settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Hide',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await hideContact(person.contactId, person.displayName);
                await reschedule();
                onChanged?.('hidden');
                if (variant === 'screen') {
                  onBack?.();
                }
              } catch {
                setError('Kindred could not hide this person.');
              }
            })();
          },
        },
      ],
    );
  };

  const showsBackButton = variant === 'screen' && onBack !== undefined;

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.cobalt.solid} />
      </View>
    );
  }

  if (!person) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.background }]}>
        <Text style={[styles.notFound, { color: theme.ink }]}>
          This contact is no longer available.
        </Text>
        {showsBackButton && (
          <Pressable onPress={onBack} style={styles.backFallback}>
            <Text style={[styles.backText, { color: theme.cobalt.ink }]}>Back</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.topBar, !showsBackButton && styles.topBarTrailing]}>
          {showsBackButton && (
            <Pressable
              onPress={onBack}
              style={styles.backButton}
              accessibilityRole="button"
              accessibilityLabel="Back to Home"
            >
              <Text style={[styles.backText, { color: theme.cobalt.ink }]}>‹ Home</Text>
            </Pressable>
          )}
          <Pressable
            onPress={toggleFavorite}
            style={({ pressed }) => [
              styles.favoriteButton,
              {
                backgroundColor: favorite ? theme.amber.soft : theme.surface,
                borderColor: favorite ? theme.amber.border : theme.border,
              },
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Text
              style={[styles.favoriteText, { color: favorite ? theme.amber.ink : theme.inkMuted }]}
            >
              {favorite ? '★ Favorite' : '☆ Favorite'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.identity}>
          <Avatar
            name={person.displayName}
            uri={person.thumbnailUri}
            size={86}
            theme={theme}
            highlightColor={favorite ? BRAND.amber : undefined}
          />
          <Text style={[styles.name, { color: theme.ink }]}>{person.displayName}</Text>
          <View style={styles.identityActions}>
            <Pressable
              onPress={() => {
                setEditingMessage(undefined);
                setScheduleModalOpen(true);
              }}
              style={({ pressed }) => [
                styles.primaryActionButton,
                { backgroundColor: theme.cta.solid },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Schedule a message for ${person.displayName}`}
            >
              <Text style={[styles.primaryActionTitle, { color: theme.cta.onSolid }]}>
                Schedule message
              </Text>
              <Text style={[styles.primaryActionDetail, { color: theme.cta.onSolid }]}>
                Remind or Send Later
              </Text>
            </Pressable>
            <Pressable
              onPress={openContact}
              style={({ pressed }) => [
                styles.contactsButton,
                {
                  backgroundColor: theme.cobalt.soft,
                  borderColor: theme.cobalt.border,
                },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Open ${person.displayName} in Contacts`}
            >
              <Text style={[styles.contactsButtonTitle, { color: theme.cobalt.ink }]}>
                Open in Contacts ↗
              </Text>
              <Text style={[styles.contactsButtonDetail, { color: theme.inkSecondary }]}>
                Edit dates & details
              </Text>
            </Pressable>
          </View>
        </View>

        <SectionHeader
          title="Important Dates"
          theme={theme}
          compact
          rightAction={
            <Pressable
              onPress={() => setEditorTarget({ kind: 'add' })}
              style={({ pressed }) => [styles.addDateAction, pressed && styles.buttonPressed]}
              accessibilityRole="button"
              accessibilityLabel="Add date"
            >
              <Text style={[styles.addDateActionText, { color: theme.cobalt.ink }]}>
                + Add date
              </Text>
            </Pressable>
          }
        />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {events.length > 0 ? (
            events.map((event, index) => {
              const accent = getEventAccent(event.type, theme);
              const month = event.occurrence
                .toLocaleDateString(undefined, { month: 'short' })
                .toLocaleUpperCase();
              const day = event.occurrence.getDate();
              const isTodayEvent = event.daysUntil === 0;
              const daysColor = isTodayEvent
                ? accent.ink
                : event.daysUntil === 1
                  ? theme.amber.ink
                  : event.daysUntil <= 7
                    ? accent.ink
                    : theme.inkMuted;

              return (
                <View key={event.key}>
                  {index > 0 && (
                    <View style={[styles.divider, { backgroundColor: theme.divider }]} />
                  )}
                  <Pressable
                    onPress={() => openEditorForEvent(event)}
                    style={({ pressed }) => [styles.dateRow, pressed && styles.buttonPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${event.label}`}
                  >
                    <View
                      style={[
                        styles.miniCal,
                        { backgroundColor: accent.soft, borderColor: accent.border },
                      ]}
                      accessibilityElementsHidden
                    >
                      <Text style={[styles.miniCalMonth, { color: accent.ink }]}>{month}</Text>
                      <Text style={[styles.miniCalDay, { color: theme.ink }]}>{day}</Text>
                    </View>
                    <View style={styles.rowCopy}>
                      <Text style={[styles.rowTitle, { color: theme.ink }]}>{event.label}</Text>
                      <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                        {event.occurrence.toLocaleDateString(undefined, {
                          month: 'long',
                          day: 'numeric',
                        })}
                        {event.date.year !== undefined ? `, ${event.date.year}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.daysUntil, { color: daysColor }]}>
                      {isTodayEvent
                        ? 'Today'
                        : event.daysUntil === 1
                          ? 'Tomorrow'
                          : `${event.daysUntil} days`}
                    </Text>
                    <Text style={[styles.chevron, { color: theme.inkMuted }]} aria-hidden>
                      ›
                    </Text>
                  </Pressable>
                </View>
              );
            })
          ) : (
            <Text style={[styles.emptyDatesText, { color: theme.inkMuted }]}>
              No dates saved yet. Add a birthday, anniversary, or custom date.
            </Text>
          )}

          {!person.birthday && (
            <>
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
              <Pressable
                onPress={() => setEditorTarget({ kind: 'birthday' })}
                style={({ pressed }) => [styles.addInlineRow, pressed && styles.buttonPressed]}
                accessibilityRole="button"
              >
                <Text style={[styles.addInlineText, { color: theme.cobalt.ink }]}>
                  + Add birthday
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {scheduledMessages.length > 0 && (
          <>
            <SectionHeader
              title="Scheduled Messages"
              theme={theme}
              compact
              rightAction={
                <Pressable
                  onPress={() => {
                    setEditingMessage(undefined);
                    setScheduleModalOpen(true);
                  }}
                  style={({ pressed }) => [styles.addDateAction, pressed && styles.buttonPressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Schedule another message"
                >
                  <Text style={[styles.addDateActionText, { color: theme.cobalt.ink }]}>
                    + Schedule
                  </Text>
                </Pressable>
              }
            />
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              {scheduledMessages.map((message, index) => {
                const now = new Date();
                const scheduledDate = new Date(message.scheduledFor);
                const due = isScheduledMessageDue(message, now);
                const canHandOff =
                  message.status === 'scheduled' &&
                  !due &&
                  isEligibleForIMessageSendLater(scheduledDate, now);
                const statusBadge =
                  message.status === 'sent'
                    ? {
                        label: 'Sent',
                        bg: theme.success.soft,
                        color: theme.success.ink,
                      }
                    : message.status === 'handed_off'
                      ? {
                          label: 'In Messages · Send Later',
                          bg: theme.surfaceSubtle,
                          color: theme.inkSecondary,
                        }
                      : due
                        ? {
                            label: 'Ready to send',
                            bg: theme.amber.soft,
                            color: theme.amber.ink,
                          }
                        : {
                            label: 'Scheduled',
                            bg: theme.cobalt.soft,
                            color: theme.cobalt.ink,
                          };

                return (
                  <View key={message.id}>
                    {index > 0 && (
                      <View style={[styles.divider, { backgroundColor: theme.divider }]} />
                    )}
                    <Pressable
                      onPress={() => {
                        setEditingMessage(message);
                        setScheduleModalOpen(true);
                      }}
                      style={({ pressed }) => [
                        styles.scheduledRow,
                        pressed && styles.buttonPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit scheduled message for ${formatScheduledDateTime(scheduledDate, now)}`}
                    >
                      <View style={styles.scheduledHeaderRow}>
                        <View style={[styles.statusBadge, { backgroundColor: statusBadge.bg }]}>
                          <Text style={[styles.statusBadgeText, { color: statusBadge.color }]}>
                            {statusBadge.label}
                          </Text>
                        </View>
                        <Text style={[styles.scheduledTime, { color: theme.inkMuted }]}>
                          {formatScheduledDateTime(scheduledDate, now)}
                        </Text>
                      </View>
                      <Text style={[styles.scheduledBody, { color: theme.ink }]} numberOfLines={2}>
                        {message.body}
                      </Text>
                    </Pressable>
                    {message.status === 'scheduled' && (
                      <View style={styles.scheduledActionRow}>
                        <Pressable
                          onPress={() => void handleSendScheduledMessage(message)}
                          style={({ pressed }) => [
                            styles.scheduledActionPrimary,
                            { backgroundColor: theme.cta.solid },
                            pressed && styles.buttonPressed,
                          ]}
                          accessibilityRole="button"
                        >
                          <Text style={[styles.scheduledActionText, { color: theme.cta.onSolid }]}>
                            Send now
                          </Text>
                        </Pressable>
                        {canHandOff && (
                          <Pressable
                            onPress={() => void handleQuickHandOff(message)}
                            style={({ pressed }) => [
                              styles.scheduledActionSecondary,
                              {
                                backgroundColor: theme.cobalt.soft,
                                borderColor: theme.cobalt.border,
                              },
                              pressed && styles.buttonPressed,
                            ]}
                            accessibilityRole="button"
                          >
                            <Text style={[styles.scheduledActionText, { color: theme.cobalt.ink }]}>
                              Messages (Send Later) ↗
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </>
        )}

        <SectionHeader title="Reminders" theme={theme} compact />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>Custom for this person</Text>
              <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                {override ? 'Using a personal schedule' : 'Using global reminder settings'}
              </Text>
            </View>
            <Switch
              value={override !== undefined}
              onValueChange={setUsesOverride}
              trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
              thumbColor="#FFFFFF"
            />
          </View>

          {override && (
            <>
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
              <View style={styles.row}>
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowTitle, { color: theme.ink }]}>Before the event</Text>
                  <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                    {activeSettings.daysBefore} days before
                  </Text>
                </View>
                <Switch
                  value={activeSettings.advanceEnabled}
                  onValueChange={(advanceEnabled) =>
                    updateOverride({ ...activeSettings, advanceEnabled })
                  }
                  trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() =>
                    updateOverride({
                      ...activeSettings,
                      daysBefore: Math.max(1, activeSettings.daysBefore - 1),
                    })
                  }
                  style={[
                    styles.stepButton,
                    { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                  ]}
                  accessibilityLabel="Decrease days before"
                >
                  <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>−</Text>
                </Pressable>
                <Text style={[styles.stepValue, { color: theme.ink }]}>
                  {activeSettings.daysBefore} days
                </Text>
                <Pressable
                  onPress={() =>
                    updateOverride({
                      ...activeSettings,
                      daysBefore: Math.min(30, activeSettings.daysBefore + 1),
                    })
                  }
                  style={[
                    styles.stepButton,
                    { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                  ]}
                  accessibilityLabel="Increase days before"
                >
                  <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>+</Text>
                </Pressable>
              </View>

              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
              <View style={styles.row}>
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowTitle, { color: theme.ink }]}>Day of</Text>
                  <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                    At {formattedTime(activeSettings.notificationHour)}
                  </Text>
                </View>
                <Switch
                  value={activeSettings.dayOfEnabled}
                  onValueChange={(dayOfEnabled) =>
                    updateOverride({ ...activeSettings, dayOfEnabled })
                  }
                  trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
              <View style={styles.row}>
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowTitle, { color: theme.ink }]}>Notification time</Text>
                  <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                    {formattedTime(activeSettings.notificationHour)}
                  </Text>
                </View>
                <View style={styles.inlineStepper}>
                  <Pressable
                    onPress={() =>
                      updateOverride({
                        ...activeSettings,
                        notificationHour: (activeSettings.notificationHour + 23) % 24,
                      })
                    }
                    style={[
                      styles.stepButton,
                      { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                    ]}
                    accessibilityLabel="One hour earlier"
                  >
                    <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>−</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      updateOverride({
                        ...activeSettings,
                        notificationHour: (activeSettings.notificationHour + 1) % 24,
                      })
                    }
                    style={[
                      styles.stepButton,
                      { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                    ]}
                    accessibilityLabel="One hour later"
                  >
                    <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>+</Text>
                  </Pressable>
                </View>
              </View>
            </>
          )}
        </View>

        <Pressable
          onPress={confirmHidePerson}
          style={({ pressed }) => [
            styles.hideButton,
            { backgroundColor: theme.surface, borderColor: theme.border },
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Hide ${person.displayName} from Kindred`}
        >
          <Text style={[styles.hideButtonTitle, { color: theme.danger.ink }]}>
            Hide from Kindred
          </Text>
          <Text style={[styles.hideButtonDetail, { color: theme.inkMuted }]}>
            Won’t delete them from Apple Contacts
          </Text>
        </Pressable>

        {error && <Text style={[styles.error, { color: theme.danger.ink }]}>{error}</Text>}
      </ScrollView>

      <DateEditorModal
        visible={editorTarget !== undefined}
        target={editorTarget}
        hasBirthday={person.birthday !== undefined}
        theme={theme}
        onClose={() => setEditorTarget(undefined)}
        onSave={handleSaveDate}
        onDelete={handleDeleteDate}
      />

      <ScheduleMessageModal
        visible={scheduleModalOpen}
        person={person}
        events={events}
        notificationHour={activeSettings.notificationHour}
        autoSendConfig={autoSendConfig}
        editing={editingMessage}
        theme={theme}
        onClose={() => {
          setScheduleModalOpen(false);
          setEditingMessage(undefined);
        }}
        onOpenAutoSendSetup={() => {
          setScheduleModalOpen(false);
          setAutoSendSetupOpen(true);
        }}
        onSave={handleSaveScheduledMessage}
        onHandOffToMessages={handleHandOffScheduledMessage}
        onSendNow={handleSendScheduledMessage}
        onDelete={handleDeleteScheduledMessage}
      />

      <AutoSendSetupModal
        visible={autoSendSetupOpen}
        theme={theme}
        onClose={() => {
          setAutoSendSetupOpen(false);
          setScheduleModalOpen(true);
        }}
        onConfigChanged={setAutoSendConfig}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingBottom: 44,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    marginBottom: 12,
  },
  topBarTrailing: { justifyContent: 'flex-end' },
  backButton: { minHeight: 44, justifyContent: 'center', paddingRight: 16 },
  backText: { fontSize: 16, fontWeight: '600' },
  favoriteButton: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  favoriteText: { fontSize: 13, fontWeight: '600' },

  identity: {
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 14,
  },
  name: {
    fontFamily: DISPLAY_FONT,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 14,
    textAlign: 'center',
  },
  identityActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 16,
  },
  primaryActionButton: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
    minWidth: 146,
  },
  primaryActionTitle: { fontSize: 14, fontWeight: '600' },
  primaryActionDetail: { fontSize: 11, marginTop: 2, opacity: 0.8 },
  contactsButton: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    minWidth: 146,
  },
  contactsButtonTitle: { fontSize: 14, fontWeight: '600' },
  contactsButtonDetail: { fontSize: 11, marginTop: 2 },
  buttonPressed: { opacity: 0.82 },
  scheduledRow: {
    paddingVertical: 2,
    gap: 6,
  },
  scheduledHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scheduledTime: {
    fontSize: 12,
    fontWeight: '500',
  },
  scheduledBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  scheduledActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  scheduledActionPrimary: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  scheduledActionSecondary: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  scheduledActionText: {
    fontSize: 12,
    fontWeight: '600',
  },

  addDateAction: {
    paddingVertical: 4,
    paddingLeft: 12,
  },
  addDateActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center' },
  dateRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12 },
  miniCal: {
    width: 44,
    paddingVertical: 5,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  miniCalMonth: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  miniCalDay: { fontSize: 16, fontWeight: '700', marginTop: 1 },
  rowCopy: { flex: 1, paddingRight: 8 },
  rowTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  rowDetail: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  daysUntil: { fontSize: 13, fontWeight: '600' },
  chevron: { fontSize: 19, fontWeight: '500', marginLeft: 2 },
  emptyDatesText: { fontSize: 14, lineHeight: 20, paddingVertical: 4 },
  addInlineRow: {
    minHeight: 40,
    justifyContent: 'center',
  },
  addInlineText: {
    fontSize: 14,
    fontWeight: '600',
  },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 11 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 20, lineHeight: 22, fontWeight: '600' },
  stepValue: { minWidth: 62, textAlign: 'center', fontWeight: '600' },
  inlineStepper: { flexDirection: 'row', gap: 8 },
  hideButton: {
    marginTop: 22,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  hideButtonTitle: { fontSize: 15, fontWeight: '600' },
  hideButtonDetail: { fontSize: 12, marginTop: 2 },
  error: { fontSize: 13, lineHeight: 18, marginTop: 16 },
  notFound: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  backFallback: { marginTop: 18, padding: 12 },
});
