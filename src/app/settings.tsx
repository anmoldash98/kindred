import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AutoSendSetupModal } from '@/components/ui/auto-send-setup-modal';
import { SectionHeader } from '@/components/ui/section-header';
import {
  DEFAULT_AUTO_SEND_CONFIG,
  loadAutoSendConfig,
  type AutoSendConfig,
} from '@/database/auto-send-repository';
import {
  DEFAULT_MESSAGE_TEMPLATES,
  loadMessageTemplates,
  saveMessageTemplates,
  type MessageTemplates,
} from '@/database/message-template-repository';
import {
  loadAllReminderOverrides,
  loadHiddenContacts,
  unhideContact,
  type HiddenContact,
} from '@/database/person-preferences-repository';
import {
  loadReminderSettings,
  saveReminderSettings,
} from '@/database/reminder-settings-repository';
import { loadAllScheduledMessages } from '@/database/scheduled-message-repository';
import { buildUpcomingDates } from '@/domain/dates/upcoming';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/domain/reminders/types';
import { loadContacts } from '@/services/contacts/contact-service';
import {
  buildScheduledMessageNotifications,
  getNotificationPermissionStatus,
  requestNotificationPermission,
  synchronizeNotifications,
  synchronizeScheduledMessageNotifications,
  type NotificationPermissionStatus,
} from '@/services/notifications/notification-scheduler';
import {
  getSupportDiagnostics,
  openSupportEmail,
  SUPPORT_EMAIL,
  type SupportTopic,
} from '@/services/support/support-email';
import type { ThemePreference } from '@/database/theme-preference-repository';
import { DISPLAY_FONT } from '@/theme/tokens';
import { useAppTheme, useThemePreference } from '@/theme/use-app-theme';

const APPEARANCE_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const theme = useAppTheme();
  const { preference, setPreference } = useThemePreference();
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [permission, setPermission] = useState<NotificationPermissionStatus>('undetermined');
  const [scheduledCount, setScheduledCount] = useState(0);
  const [templates, setTemplates] = useState<MessageTemplates>(DEFAULT_MESSAGE_TEMPLATES);
  const [templatesSaved, setTemplatesSaved] = useState(false);
  const [hiddenContacts, setHiddenContacts] = useState<HiddenContact[]>([]);
  const [autoSendConfig, setAutoSendConfig] = useState<AutoSendConfig>(DEFAULT_AUTO_SEND_CONFIG);
  const [autoSendModalOpen, setAutoSendModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void Promise.all([
      loadReminderSettings(),
      getNotificationPermissionStatus(),
      loadMessageTemplates(),
      loadHiddenContacts(),
      loadAutoSendConfig(),
      loadAllScheduledMessages(),
    ])
      .then(async ([saved, status, savedTemplates, savedHidden, savedAutoSend, allScheduled]) => {
        setSettings(saved);
        setPermission(status);
        setTemplates(savedTemplates);
        setHiddenContacts(savedHidden);
        setAutoSendConfig(savedAutoSend);
        if (status === 'granted') {
          const now = new Date();
          const contacts = await loadContacts();
          const overrides = await loadAllReminderOverrides();
          const hiddenMap = Object.fromEntries(savedHidden.map((item) => [item.contactId, true]));
          const visiblePeople = contacts.people.filter((person) => !hiddenMap[person.contactId]);
          const visibleScheduled = allScheduled.filter((item) => !hiddenMap[item.contactId]);
          const reservedSlots = buildScheduledMessageNotifications(visibleScheduled, now).length;
          setScheduledCount(
            await synchronizeNotifications(
              buildUpcomingDates(visiblePeople, now),
              saved,
              now,
              overrides,
              reservedSlots,
            ),
          );
          await synchronizeScheduledMessageNotifications(visibleScheduled, now);
        }
      })
      .catch(() => setError('Kindred could not load reminder settings.'))
      .finally(() => setLoading(false));
  }, []);

  const reschedule = async (
    next: ReminderSettings,
    status = permission,
    currentHidden = hiddenContacts,
  ) => {
    if (status !== 'granted') return;
    const now = new Date();
    const [contacts, overrides, allScheduled] = await Promise.all([
      loadContacts(),
      loadAllReminderOverrides(),
      loadAllScheduledMessages(),
    ]);
    const hiddenMap = Object.fromEntries(currentHidden.map((item) => [item.contactId, true]));
    const visiblePeople = contacts.people.filter((person) => !hiddenMap[person.contactId]);
    const visibleScheduled = allScheduled.filter((item) => !hiddenMap[item.contactId]);
    const reservedSlots = buildScheduledMessageNotifications(visibleScheduled, now).length;
    setScheduledCount(
      await synchronizeNotifications(
        buildUpcomingDates(visiblePeople, now),
        next,
        now,
        overrides,
        reservedSlots,
      ),
    );
    await synchronizeScheduledMessageNotifications(visibleScheduled, now);
  };

  const handleUnhideContact = async (contactId: string) => {
    const nextHidden = hiddenContacts.filter((item) => item.contactId !== contactId);
    setHiddenContacts(nextHidden);
    setError(undefined);
    try {
      await unhideContact(contactId);
      await reschedule(settings, permission, nextHidden);
    } catch {
      setError('Kindred could not unhide this contact.');
    }
  };

  const updateSettings = async (next: ReminderSettings) => {
    setSettings(next);
    setError(undefined);
    try {
      await saveReminderSettings(next);
      await reschedule(next);
    } catch {
      setError('Kindred could not save or reschedule your reminders.');
    }
  };

  const enableNotifications = async () => {
    if (permission === 'denied') {
      await Linking.openSettings();
      return;
    }
    const status = await requestNotificationPermission();
    setPermission(status);
    if (status === 'granted') {
      await reschedule(settings, status);
    } else {
      setError('Notifications are off. Enable them for Kindred in iOS Settings.');
    }
  };

  const saveTemplates = async () => {
    if (!templates.birthday.trim() || !templates.anniversary.trim()) {
      setError('Message templates cannot be empty.');
      return;
    }
    setError(undefined);
    setTemplatesSaved(false);
    try {
      const next = {
        birthday: templates.birthday.trim(),
        anniversary: templates.anniversary.trim(),
      };
      await saveMessageTemplates(next);
      setTemplates(next);
      setTemplatesSaved(true);
    } catch {
      setError('Kindred could not save your message templates.');
    }
  };

  const contactSupport = async (topic: SupportTopic) => {
    const result = await openSupportEmail(topic);
    if (result === 'unavailable') {
      const label = topic === 'feature_request' ? 'feature request' : 'bug report';
      Alert.alert(
        'Email unavailable',
        `No mail app is configured on this device. You can email your ${label} directly to ${SUPPORT_EMAIL}.`,
      );
    }
  };

  const openSupportMenu = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: 'Contact Support',
          options: ['Request a feature', 'Report a bug', 'Cancel'],
          cancelButtonIndex: 2,
        },
        (buttonIndex) => {
          if (buttonIndex === 0) void contactSupport('feature_request');
          if (buttonIndex === 1) void contactSupport('bug_report');
        },
      );
      return;
    }

    Alert.alert('Contact Support', 'What would you like to send?', [
      { text: 'Request a feature', onPress: () => void contactSupport('feature_request') },
      { text: 'Report a bug', onPress: () => void contactSupport('bug_report') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const { appVersion } = getSupportDiagnostics();

  const formattedTime = new Date(2026, 0, 1, settings.notificationHour).toLocaleTimeString(
    undefined,
    { hour: 'numeric', minute: '2-digit' },
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.cobalt.solid} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back to Home"
          >
            <Text style={[styles.backText, { color: theme.cobalt.ink }]}>‹ Home</Text>
          </Pressable>
          <Text style={[styles.title, { color: theme.ink }]}>Settings</Text>
        </View>

        <SectionHeader title="Reminders" theme={theme} compact />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.permissionRow}>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>Notifications</Text>
              <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                {permission === 'granted'
                  ? 'Enabled · stored and scheduled locally'
                  : 'Permission required'}
              </Text>
            </View>
            {permission === 'granted' ? (
              <Text style={[styles.statusActive, { color: theme.success.ink }]}>On</Text>
            ) : (
              <Pressable
                onPress={enableNotifications}
                style={({ pressed }) => [
                  styles.enableButton,
                  { backgroundColor: theme.cobalt.solid },
                  pressed && styles.buttonPressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={[styles.enableText, { color: theme.cobalt.onSolid }]}>
                  {permission === 'denied' ? 'Open Settings' : 'Enable'}
                </Text>
              </Pressable>
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>Before the event</Text>
              <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                {settings.daysBefore} {settings.daysBefore === 1 ? 'day' : 'days'} before at{' '}
                {formattedTime}
              </Text>
            </View>
            <Switch
              value={settings.advanceEnabled}
              onValueChange={(advanceEnabled) => updateSettings({ ...settings, advanceEnabled })}
              trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View style={styles.stepperRow}>
            <Pressable
              onPress={() =>
                updateSettings({ ...settings, daysBefore: Math.max(1, settings.daysBefore - 1) })
              }
              style={[
                styles.stepButton,
                { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Decrease days before"
            >
              <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>−</Text>
            </Pressable>
            <Text style={[styles.stepValue, { color: theme.ink }]}>{settings.daysBefore} days</Text>
            <Pressable
              onPress={() =>
                updateSettings({ ...settings, daysBefore: Math.min(30, settings.daysBefore + 1) })
              }
              style={[
                styles.stepButton,
                { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
              ]}
              accessibilityRole="button"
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
                A reminder at {formattedTime}
              </Text>
            </View>
            <Switch
              value={settings.dayOfEnabled}
              onValueChange={(dayOfEnabled) => updateSettings({ ...settings, dayOfEnabled })}
              trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>Notification time</Text>
              <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>{formattedTime}</Text>
            </View>
            <View style={styles.inlineStepper}>
              <Pressable
                onPress={() =>
                  updateSettings({
                    ...settings,
                    notificationHour: (settings.notificationHour + 23) % 24,
                  })
                }
                style={[
                  styles.smallStepButton,
                  { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel="One hour earlier"
              >
                <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>−</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  updateSettings({
                    ...settings,
                    notificationHour: (settings.notificationHour + 1) % 24,
                  })
                }
                style={[
                  styles.smallStepButton,
                  { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel="One hour later"
              >
                <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>+</Text>
              </Pressable>
            </View>
          </View>

          {permission === 'granted' && (
            <Text style={[styles.status, { color: theme.inkMuted }]}>
              {scheduledCount} local {scheduledCount === 1 ? 'reminder' : 'reminders'} scheduled
            </Text>
          )}
        </View>

        <SectionHeader title="Automatic Sending" theme={theme} compact />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Pressable
            onPress={() => setAutoSendModalOpen(true)}
            style={({ pressed }) => [styles.row, pressed && styles.buttonPressed]}
            accessibilityRole="button"
            accessibilityLabel="Set up automatic sending with Apple Shortcuts"
          >
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>
                Auto-Send via Apple Shortcuts
              </Text>
              <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                {autoSendConfig.enabled
                  ? `Active · sends automatically at ${new Date(
                      2026,
                      0,
                      1,
                      autoSendConfig.dailyHour,
                    ).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
                  : 'Send scheduled iMessages & texts hands-free from your own number'}
              </Text>
            </View>
            <Text
              style={[
                styles.statusActive,
                { color: autoSendConfig.enabled ? theme.success.ink : theme.cobalt.ink },
              ]}
            >
              {autoSendConfig.enabled ? 'On ›' : 'Set up ›'}
            </Text>
          </Pressable>
        </View>

        <SectionHeader title="Message Templates" theme={theme} compact />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.rowTitle, { color: theme.ink }]}>Birthday</Text>
          <TextInput
            value={templates.birthday}
            onChangeText={(birthday) => {
              setTemplates({ ...templates, birthday });
              setTemplatesSaved(false);
            }}
            multiline
            textAlignVertical="top"
            placeholder="Your default birthday message"
            placeholderTextColor={theme.placeholder}
            style={[
              styles.templateInput,
              {
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
                color: theme.ink,
              },
            ]}
            accessibilityLabel="Default birthday message"
          />

          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          <Text style={[styles.rowTitle, { color: theme.ink }]}>Anniversary</Text>
          <TextInput
            value={templates.anniversary}
            onChangeText={(anniversary) => {
              setTemplates({ ...templates, anniversary });
              setTemplatesSaved(false);
            }}
            multiline
            textAlignVertical="top"
            placeholder="Your default anniversary message"
            placeholderTextColor={theme.placeholder}
            style={[
              styles.templateInput,
              {
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
                color: theme.ink,
              },
            ]}
            accessibilityLabel="Default anniversary message"
          />

          <Text style={[styles.templateHelp, { color: theme.inkMuted }]}>
            Use {'{firstName}'}, {'{name}'}, or {'{event}'} to personalize each draft.
          </Text>

          <View style={styles.templateActions}>
            <Pressable
              onPress={() => {
                setTemplates({ ...DEFAULT_MESSAGE_TEMPLATES });
                setTemplatesSaved(false);
              }}
              style={styles.resetButton}
              accessibilityRole="button"
            >
              <Text style={[styles.resetButtonText, { color: theme.cobalt.ink }]}>
                Reset defaults
              </Text>
            </Pressable>
            <Pressable
              onPress={saveTemplates}
              style={({ pressed }) => [
                styles.saveButton,
                { backgroundColor: templatesSaved ? theme.success.solid : theme.cta.solid },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.saveButtonText, { color: theme.cta.onSolid }]}>
                {templatesSaved ? 'Saved ✓' : 'Save templates'}
              </Text>
            </Pressable>
          </View>
        </View>

        <SectionHeader title="Appearance" theme={theme} compact />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.rowTitle, { color: theme.ink }]}>Theme</Text>
          <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
            Match your iPhone automatically or pick Light or Dark
          </Text>
          <View
            style={[
              styles.segmentedTrack,
              { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
            ]}
          >
            {APPEARANCE_OPTIONS.map((option) => {
              const selected = preference === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setPreference(option.value)}
                  style={[
                    styles.segmentedOption,
                    selected && [
                      styles.segmentedOptionSelected,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ],
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[styles.segmentedText, { color: selected ? theme.ink : theme.inkMuted }]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {hiddenContacts.length > 0 && (
          <>
            <SectionHeader title="Hidden Contacts" theme={theme} compact />
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              {hiddenContacts.map((item, index) => (
                <View key={item.contactId}>
                  {index > 0 && (
                    <View style={[styles.divider, { backgroundColor: theme.divider }]} />
                  )}
                  <View style={styles.row}>
                    <Text
                      style={[styles.rowTitle, styles.rowCopy, { color: theme.ink }]}
                      numberOfLines={1}
                    >
                      {item.displayName}
                    </Text>
                    <Pressable
                      onPress={() => handleUnhideContact(item.contactId)}
                      style={({ pressed }) => [
                        styles.unhideButton,
                        { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                        pressed && styles.buttonPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Unhide ${item.displayName}`}
                    >
                      <Text style={[styles.unhideText, { color: theme.cobalt.ink }]}>Unhide</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <SectionHeader title="Support" theme={theme} compact />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Pressable
            onPress={openSupportMenu}
            style={({ pressed }) => [styles.supportRow, pressed && styles.buttonPressed]}
            accessibilityRole="button"
            accessibilityLabel="Contact Support"
          >
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>Contact Support</Text>
              <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                Feature requests, bugs, or feedback
              </Text>
            </View>
            <Text style={[styles.chevron, { color: theme.inkMuted }]} aria-hidden>
              ›
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.version, { color: theme.inkMuted }]}>Kindred {appVersion}</Text>
        {error && <Text style={[styles.error, { color: theme.danger.ink }]}>{error}</Text>}
      </ScrollView>

      <AutoSendSetupModal
        visible={autoSendModalOpen}
        theme={theme}
        onClose={() => setAutoSendModalOpen(false)}
        onConfigChanged={setAutoSendConfig}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingBottom: 44,
  },
  header: { marginTop: 8, marginBottom: 8 },
  backButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontSize: 16, fontWeight: '600' },
  title: {
    fontFamily: DISPLAY_FONT,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginTop: 6,
  },

  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  permissionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  rowCopy: { flex: 1, paddingRight: 12 },
  rowTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  rowDetail: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 11 },
  statusActive: { fontSize: 14, fontWeight: '600' },
  enableButton: {
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  enableText: { fontSize: 14, fontWeight: '600' },
  buttonPressed: { opacity: 0.82 },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: 6,
    gap: 12,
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
  stepValue: { minWidth: 60, textAlign: 'center', fontWeight: '600' },
  inlineStepper: { flexDirection: 'row', gap: 8 },
  smallStepButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { fontSize: 12, marginTop: 14 },

  templateInput: {
    minHeight: 88,
    marginTop: 10,
    padding: 13,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 14,
    lineHeight: 20,
  },
  templateHelp: { fontSize: 12, lineHeight: 17, marginTop: 10 },
  templateActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  resetButton: { paddingHorizontal: 10, paddingVertical: 10 },
  resetButtonText: { fontSize: 13, fontWeight: '600' },
  saveButton: {
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  saveButtonText: { fontSize: 13, fontWeight: '600' },

  segmentedTrack: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    marginTop: 12,
    gap: 3,
  },
  segmentedOption: {
    flex: 1,
    minHeight: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedOptionSelected: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  segmentedText: {
    fontSize: 13,
    fontWeight: '600',
  },
  unhideButton: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  unhideText: { fontSize: 13, fontWeight: '600' },
  supportRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  chevron: { fontSize: 19, fontWeight: '500', marginLeft: 4 },
  version: { fontSize: 12, textAlign: 'center', marginTop: 28 },
  error: { fontSize: 13, lineHeight: 18, marginTop: 14 },
});
