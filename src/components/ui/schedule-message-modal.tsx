import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEFAULT_AUTO_SEND_CONFIG, type AutoSendConfig } from '@/database/auto-send-repository';
import { loadMessageTemplates } from '@/database/message-template-repository';
import type { ContactPerson } from '@/domain/contacts/types';
import type { UpcomingContactDate } from '@/domain/dates/upcoming';
import {
  addDaysAtHour,
  defaultScheduledDateFor,
  formatScheduledDateTime,
  IMESSAGE_SEND_LATER_MAX_DAYS,
  isEligibleForIMessageSendLater,
  type ScheduledMessage,
  type ScheduledMessageInput,
} from '@/domain/messages/scheduled-message';
import { DEFAULT_MESSAGE_TEMPLATES, type MessageTemplates } from '@/domain/messages/templates';
import {
  eventMessageFor,
  renderMessageTemplate,
} from '@/services/messages/birthday-message-service';
import { BRAND, type AppTheme } from '@/theme/tokens';

const CHECK_IN_TEMPLATE = 'Hey {firstName}, thinking of you! How have you been?';

interface ScheduleMessageModalProps {
  visible: boolean;
  person?: ContactPerson;
  events: UpcomingContactDate[];
  notificationHour: number;
  autoSendConfig?: AutoSendConfig;
  editing?: ScheduledMessage;
  theme: AppTheme;
  onClose: () => void;
  onOpenAutoSendSetup: () => void;
  onSave: (input: ScheduledMessageInput) => Promise<void>;
  onHandOffToMessages: (input: ScheduledMessageInput) => Promise<void>;
  onSendNow?: (message: ScheduledMessage) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

interface ScheduleMessageFormProps {
  person: ContactPerson;
  events: UpcomingContactDate[];
  notificationHour: number;
  autoSendConfig: AutoSendConfig;
  editing?: ScheduledMessage;
  theme: AppTheme;
  onClose: () => void;
  onOpenAutoSendSetup: () => void;
  onSave: (input: ScheduledMessageInput) => Promise<void>;
  onHandOffToMessages: (input: ScheduledMessageInput) => Promise<void>;
  onSendNow?: (message: ScheduledMessage) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

function defaultBodyFor(
  person: ContactPerson,
  events: UpcomingContactDate[],
  templates: MessageTemplates,
): string {
  const firstEvent = events[0];
  if (firstEvent?.type === 'anniversary') {
    return eventMessageFor(person, 'anniversary', templates.anniversary);
  }
  if (firstEvent?.type === 'birthday') {
    return eventMessageFor(person, 'birthday', templates.birthday);
  }
  return renderMessageTemplate(CHECK_IN_TEMPLATE, person);
}

function ScheduleMessageForm({
  person,
  events,
  notificationHour,
  autoSendConfig,
  editing,
  theme,
  onClose,
  onOpenAutoSendSetup,
  onSave,
  onHandOffToMessages,
  onSendNow,
  onDelete,
}: ScheduleMessageFormProps) {
  const effectiveHour = autoSendConfig.enabled ? autoSendConfig.dailyHour : notificationHour;
  const phones = useMemo(() => person.phoneNumbers ?? [], [person.phoneNumbers]);
  const [templates, setTemplates] = useState<MessageTemplates>(DEFAULT_MESSAGE_TEMPLATES);
  const [body, setBody] = useState(
    () => editing?.body ?? defaultBodyFor(person, events, DEFAULT_MESSAGE_TEMPLATES),
  );
  const [userEditedBody, setUserEditedBody] = useState(Boolean(editing));
  const [selectedPhone, setSelectedPhone] = useState<string | undefined>(
    () => editing?.phoneNumber ?? phones[0],
  );
  const [scheduledFor, setScheduledFor] = useState<Date>(() =>
    editing ? new Date(editing.scheduledFor) : defaultScheduledDateFor(events, effectiveHour),
  );
  const [androidPickerMode, setAndroidPickerMode] = useState<'date' | 'time' | null>(null);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string>();

  useEffect(() => {
    let active = true;
    void loadMessageTemplates()
      .then((loaded) => {
        if (!active) return;
        setTemplates(loaded);
        if (!editing && !userEditedBody) {
          setBody(defaultBodyFor(person, events, loaded));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [editing, events, person, userEditedBody]);

  const now = new Date();
  const minDate = new Date(now.getTime() + 60 * 1000);
  const canUseIMessageSendLater = isEligibleForIMessageSendLater(scheduledFor, now);
  const nextFutureEvent = useMemo(
    () =>
      events.find((event) => {
        const candidate = new Date(
          event.occurrence.getFullYear(),
          event.occurrence.getMonth(),
          event.occurrence.getDate(),
          effectiveHour,
          0,
          0,
          0,
        );
        return candidate > now;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- anchored to form mount / events change
    [effectiveHour, events],
  );

  const quickPresets = useMemo(() => {
    const base = new Date();
    const items: { id: string; label: string; date: Date }[] = [];
    if (nextFutureEvent) {
      const eventDate = new Date(
        nextFutureEvent.occurrence.getFullYear(),
        nextFutureEvent.occurrence.getMonth(),
        nextFutureEvent.occurrence.getDate(),
        effectiveHour,
        0,
        0,
        0,
      );
      const shortDate = eventDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      items.push({
        id: 'event',
        label: `${nextFutureEvent.label} · ${shortDate}`,
        date: eventDate,
      });
    }
    items.push(
      { id: 'tomorrow', label: 'Tomorrow', date: addDaysAtHour(base, 1, effectiveHour) },
      { id: 'three_days', label: 'In 3 days', date: addDaysAtHour(base, 3, effectiveHour) },
      { id: 'one_week', label: 'In 1 week', date: addDaysAtHour(base, 7, effectiveHour) },
    );
    return items;
  }, [effectiveHour, nextFutureEvent]);

  const applyTemplate = (kind: 'birthday' | 'anniversary' | 'check_in') => {
    setUserEditedBody(true);
    setValidationError(undefined);
    if (kind === 'birthday') {
      setBody(eventMessageFor(person, 'birthday', templates.birthday));
    } else if (kind === 'anniversary') {
      setBody(eventMessageFor(person, 'anniversary', templates.anniversary));
    } else {
      setBody(renderMessageTemplate(CHECK_IN_TEMPLATE, person));
    }
  };

  const handleDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      const currentMode = androidPickerMode;
      setAndroidPickerMode(null);
      if (event.type === 'dismissed' || !date) return;
      if (currentMode === 'date') {
        const merged = new Date(scheduledFor);
        merged.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
        setScheduledFor(merged);
      } else if (currentMode === 'time') {
        const merged = new Date(scheduledFor);
        merged.setHours(date.getHours(), date.getMinutes(), 0, 0);
        setScheduledFor(merged);
      }
      setValidationError(undefined);
      return;
    }
    if (event.type === 'dismissed' || !date) return;
    setScheduledFor(date);
    setValidationError(undefined);
  };

  const buildPayload = (status: 'scheduled' | 'handed_off'): ScheduledMessageInput | undefined => {
    const trimmed = body.trim();
    if (!trimmed) {
      setValidationError('Write a message before scheduling.');
      return undefined;
    }
    const normalizedScheduledFor = new Date(scheduledFor.getTime());
    normalizedScheduledFor.setSeconds(0, 0);
    if (status === 'scheduled' && normalizedScheduledFor.getTime() <= Date.now()) {
      setValidationError('Choose a future date and time for your reminder.');
      return undefined;
    }
    return {
      ...(editing ? { id: editing.id } : {}),
      contactId: person.contactId,
      contactName: person.displayName,
      phoneNumber: selectedPhone,
      body: trimmed,
      scheduledFor: normalizedScheduledFor,
      status,
    };
  };

  const handleSave = async () => {
    setValidationError(undefined);
    const payload = buildPayload('scheduled');
    if (!payload) return;
    setSaving(true);
    try {
      await onSave(payload);
      onClose();
    } catch {
      setValidationError('Kindred could not save this scheduled message.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenInMessages = async () => {
    setValidationError(undefined);
    const payload = buildPayload('handed_off');
    if (!payload) return;
    setSaving(true);
    try {
      await onHandOffToMessages(payload);
      onClose();
    } catch {
      setValidationError('Kindred could not open Apple Messages.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendNow = async () => {
    if (!editing || !onSendNow) return;
    setSaving(true);
    try {
      await onSendNow({
        ...editing,
        body: body.trim() || editing.body,
        phoneNumber: selectedPhone,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!editing || !onDelete) return;
    Alert.alert(
      'Delete scheduled message?',
      'This removes the draft and cancels its reminder notification.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setSaving(true);
            void onDelete(editing.id)
              .then(onClose)
              .catch(() => setValidationError('Kindred could not delete this scheduled message.'))
              .finally(() => setSaving(false));
          },
        },
      ],
    );
  };

  const formattedSchedule = formatScheduledDateTime(scheduledFor);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.divider }]}>
        <Pressable
          onPress={onClose}
          disabled={saving}
          style={styles.headerAction}
          accessibilityRole="button"
        >
          <Text style={[styles.cancelText, { color: theme.cobalt.ink }]}>Cancel</Text>
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: theme.ink }]} numberOfLines={1}>
            {editing ? 'Edit Scheduled Message' : 'Schedule Message'}
          </Text>
          <Text style={[styles.headerSubtitle, { color: theme.inkSecondary }]} numberOfLines={1}>
            {person.displayName}
          </Text>
        </View>
        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[styles.headerAction, styles.headerActionRight]}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator size="small" color={theme.cobalt.solid} />
          ) : (
            <Text style={[styles.saveText, { color: theme.cobalt.ink }]}>Save</Text>
          )}
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text style={[styles.fieldLabel, { color: theme.ink }]}>Message</Text>
            <View style={styles.chipWrap}>
              {(
                [
                  { id: 'birthday', label: 'Birthday' },
                  { id: 'anniversary', label: 'Anniversary' },
                  { id: 'check_in', label: 'Check-in' },
                ] as const
              ).map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => applyTemplate(item.id)}
                  style={({ pressed }) => [
                    styles.chip,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                    pressed && styles.buttonPressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.chipText, { color: theme.inkSecondary }]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={body}
              onChangeText={(text) => {
                setUserEditedBody(true);
                setBody(text);
                setValidationError(undefined);
              }}
              placeholder="Write your message…"
              placeholderTextColor={theme.placeholder}
              multiline
              textAlignVertical="top"
              style={[
                styles.messageInput,
                {
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                  color: theme.ink,
                },
              ]}
              accessibilityLabel="Scheduled message body"
            />

            {phones.length > 1 ? (
              <View style={styles.recipientBlock}>
                <Text style={[styles.fieldHint, { color: theme.inkSecondary }]}>Send to</Text>
                <View style={styles.chipWrap}>
                  {phones.map((phone) => {
                    const selected = selectedPhone === phone;
                    return (
                      <Pressable
                        key={phone}
                        onPress={() => setSelectedPhone(phone)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.cobalt.solid : theme.surfaceSubtle,
                            borderColor: selected ? theme.cobalt.solid : theme.border,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: selected ? theme.cobalt.onSolid : theme.inkSecondary },
                          ]}
                        >
                          {phone}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : phones.length === 1 ? (
              <Text style={[styles.recipientCaption, { color: theme.inkMuted }]}>
                To · {phones[0]}
              </Text>
            ) : (
              <Text style={[styles.recipientCaption, { color: theme.inkMuted }]}>
                No phone number saved in Contacts — you can pick a recipient in Messages.
              </Text>
            )}
          </View>

          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={styles.previewRow}>
              <Text style={[styles.fieldLabel, { color: theme.ink }]}>When to send</Text>
              <Text style={[styles.previewValue, { color: theme.cobalt.ink }]}>
                {formattedSchedule}
              </Text>
            </View>

            <View style={styles.chipWrap}>
              {quickPresets.map((preset) => {
                const selected =
                  Math.abs(preset.date.getTime() - scheduledFor.getTime()) < 60 * 1000;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => {
                      setScheduledFor(preset.date);
                      setValidationError(undefined);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? theme.cobalt.solid : theme.surfaceSubtle,
                        borderColor: selected ? theme.cobalt.solid : theme.border,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? theme.cobalt.onSolid : theme.inkSecondary },
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {Platform.OS === 'ios' ? (
              <DateTimePicker
                value={scheduledFor}
                mode="datetime"
                display="spinner"
                minimumDate={minDate}
                onChange={handleDateChange}
                accentColor={BRAND.cobalt}
                themeVariant={theme.isDark ? 'dark' : 'light'}
                style={styles.picker}
              />
            ) : (
              <View style={styles.androidPickerRow}>
                <Pressable
                  onPress={() => setAndroidPickerMode('date')}
                  style={[
                    styles.androidDateButton,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.androidDateText, { color: theme.ink }]}>
                    {scheduledFor.toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setAndroidPickerMode('time')}
                  style={[
                    styles.androidDateButton,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.androidDateText, { color: theme.ink }]}>
                    {scheduledFor.toLocaleTimeString(undefined, {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </Text>
                </Pressable>
                {androidPickerMode && (
                  <DateTimePicker
                    value={scheduledFor}
                    mode={androidPickerMode}
                    display="default"
                    minimumDate={androidPickerMode === 'date' ? minDate : undefined}
                    onChange={handleDateChange}
                  />
                )}
              </View>
            )}

            <Text style={[styles.reminderExplainer, { color: theme.inkSecondary }]}>
              {autoSendConfig.enabled && selectedPhone
                ? 'Will send automatically via your Apple Shortcuts automation and notify you once sent.'
                : 'Tap Save to schedule this draft and get a Kindred notification right on time.'}
            </Text>
          </View>

          {autoSendConfig.enabled ? (
            <Pressable
              onPress={onOpenAutoSendSetup}
              style={({ pressed }) => [
                styles.handoffCard,
                { backgroundColor: theme.success.soft, borderColor: theme.border },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.handoffTitle, { color: theme.success.ink }]}>
                Automatic sending active ✓
              </Text>
              <Text style={[styles.handoffDetail, { color: theme.inkSecondary }]}>
                {selectedPhone
                  ? 'Hands-free iMessage & SMS via Shortcuts · You’ll get a “Sent ✓” notification. Tap to review setup.'
                  : 'Add a phone number in Contacts for this person so Shortcuts can auto-send.'}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={onOpenAutoSendSetup}
              style={({ pressed }) => [
                styles.handoffCard,
                { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Set up automatic sending with Apple Shortcuts"
            >
              <Text style={[styles.handoffTitle, { color: theme.cobalt.ink }]}>
                Enable hands-free automatic sending →
              </Text>
              <Text style={[styles.handoffDetail, { color: theme.inkSecondary }]}>
                Connect Apple Shortcuts once (1 min) to auto-send iMessages &amp; texts from your
                own number — even weeks out — and notify you when sent.
              </Text>
            </Pressable>
          )}

          {canUseIMessageSendLater && (
            <Pressable
              onPress={handleOpenInMessages}
              disabled={saving}
              style={({ pressed }) => [
                styles.manualHandoffButton,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open in Apple Messages for manual Send Later"
            >
              <Text style={[styles.manualHandoffTitle, { color: theme.inkSecondary }]}>
                Or open in Apple Messages (manual Send Later) ↗
              </Text>
            </Pressable>
          )}

          {!canUseIMessageSendLater && !autoSendConfig.enabled && (
            <Text style={[styles.syncNote, { color: theme.inkMuted }]}>
              Apple Messages’ built-in “Send Later” stops at {IMESSAGE_SEND_LATER_MAX_DAYS} days,
              but Kindred + Shortcuts auto-sends any date in the future.
            </Text>
          )}

          {validationError && (
            <Text style={[styles.error, { color: theme.danger.ink }]}>{validationError}</Text>
          )}

          {editing && editing.status !== 'sent' && onSendNow && (
            <Pressable
              onPress={handleSendNow}
              disabled={saving}
              style={({ pressed }) => [
                styles.sendNowButton,
                { backgroundColor: theme.cta.solid },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.sendNowText, { color: theme.cta.onSolid }]}>Send Now</Text>
            </Pressable>
          )}

          {editing && onDelete && (
            <Pressable
              onPress={confirmDelete}
              disabled={saving}
              style={({ pressed }) => [
                styles.deleteButton,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.deleteText, { color: theme.danger.ink }]}>
                Delete Scheduled Message
              </Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function ScheduleMessageModal({
  visible,
  person,
  events,
  notificationHour,
  autoSendConfig = DEFAULT_AUTO_SEND_CONFIG,
  editing,
  theme,
  onClose,
  onOpenAutoSendSetup,
  onSave,
  onHandOffToMessages,
  onSendNow,
  onDelete,
}: ScheduleMessageModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      {visible && person && (
        <ScheduleMessageForm
          key={`${person.contactId}:${editing?.id ?? 'new'}`}
          person={person}
          events={events}
          notificationHour={notificationHour}
          autoSendConfig={autoSendConfig}
          editing={editing}
          theme={theme}
          onClose={onClose}
          onOpenAutoSendSetup={onOpenAutoSendSetup}
          onSave={onSave}
          onHandOffToMessages={onHandOffToMessages}
          onSendNow={onSendNow}
          onDelete={onDelete}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    minHeight: 54,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerAction: {
    minWidth: 64,
    minHeight: 44,
    justifyContent: 'center',
  },
  headerActionRight: {
    alignItems: 'flex-end',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  cancelText: { fontSize: 16, fontWeight: '500' },
  saveText: { fontSize: 16, fontWeight: '700' },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 42,
    gap: 16,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  fieldLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  fieldHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  chip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  messageInput: {
    marginTop: 12,
    minHeight: 98,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 15,
    lineHeight: 21,
  },
  recipientBlock: {
    marginTop: 12,
  },
  recipientCaption: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewValue: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  picker: {
    height: 184,
    marginTop: 6,
  },
  androidPickerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  androidDateButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  androidDateText: {
    fontSize: 14,
    fontWeight: '600',
  },
  reminderExplainer: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  handoffCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
    gap: 4,
  },
  handoffTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  handoffDetail: {
    fontSize: 12,
    lineHeight: 17,
  },
  manualHandoffButton: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  manualHandoffTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  sendNowButton: {
    borderRadius: 16,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendNowText: {
    fontSize: 15,
    fontWeight: '700',
  },
  deleteButton: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontSize: 15,
    fontWeight: '600',
  },
  buttonPressed: { opacity: 0.82 },
  error: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 4,
  },
  syncNote: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
});
