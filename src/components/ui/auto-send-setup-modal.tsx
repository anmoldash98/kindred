import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DEFAULT_AUTO_SEND_CONFIG,
  loadAutoSendConfig,
  saveAutoSendConfig,
  type AutoSendConfig,
} from '@/database/auto-send-repository';
import {
  hasPrebuiltShortcutLink,
  KINDRED_SHORTCUT_NAME,
  openPrebuiltShortcutInstall,
  openShortcutsAutomationsList,
  openShortcutsCreateAutomation,
} from '@/services/messages/scheduled-message-service';
import type { AppTheme } from '@/theme/tokens';

interface AutoSendSetupModalProps {
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
  onConfigChanged?: (config: AutoSendConfig) => void;
}

function formattedHour(hour: number): string {
  return new Date(2026, 0, 1, hour).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function AutoSendSetupModal({
  visible,
  theme,
  onClose,
  onConfigChanged,
}: AutoSendSetupModalProps) {
  const [config, setConfig] = useState<AutoSendConfig>(DEFAULT_AUTO_SEND_CONFIG);
  const [timeChangedWhileEnabled, setTimeChangedWhileEnabled] = useState(false);
  const [showManualSteps, setShowManualSteps] = useState(false);
  const hasOneTapShortcut = hasPrebuiltShortcutLink();

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void loadAutoSendConfig()
      .then((loaded) => {
        if (!active) return;
        setConfig(loaded);
        setTimeChangedWhileEnabled(false);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [visible]);

  const updateConfig = async (next: AutoSendConfig, changedHour = false) => {
    setConfig(next);
    if (changedHour && next.enabled) {
      setTimeChangedWhileEnabled(true);
    } else if (!next.enabled) {
      setTimeChangedWhileEnabled(false);
    }
    try {
      await saveAutoSendConfig(next);
      onConfigChanged?.(next);
    } catch {
      // Keep UI responsive; user can retry toggle.
    }
  };

  const handleInstallShortcut = async () => {
    const result = await openPrebuiltShortcutInstall();
    if (result === 'unavailable') {
      Alert.alert(
        'Shortcut link unavailable',
        'Apple Shortcuts could not open the install link on this device.',
      );
    }
  };

  const handleOpenCreateAutomation = async () => {
    const result = await openShortcutsCreateAutomation();
    if (result === 'unavailable') {
      Alert.alert(
        'Apple Shortcuts unavailable',
        'Open the Shortcuts app on your iPhone and go to the Automation tab to finish setup.',
      );
    }
  };

  const handleOpenAutomationsList = async () => {
    const result = await openShortcutsAutomationsList();
    if (result === 'unavailable') {
      Alert.alert(
        'Apple Shortcuts unavailable',
        'Open the Shortcuts app on your iPhone and tap the Automation tab to update your daily time.',
      );
      return;
    }
    setTimeChangedWhileEnabled(false);
  };

  const dailyTimeLabel = formattedHour(config.dailyHour);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.divider }]}>
          <View style={styles.headerAction} />
          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: theme.ink }]}>Automatic Sending</Text>
            <Text style={[styles.headerSubtitle, { color: theme.inkSecondary }]}>
              Hands-free iMessage &amp; SMS via Shortcuts
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={[styles.headerAction, styles.headerActionRight]}
            accessibilityRole="button"
          >
            <Text style={[styles.doneText, { color: theme.cobalt.ink }]}>Done</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.intro, { color: theme.inkSecondary }]}>
            Set this up once for the whole app. Kindred will automatically send every scheduled
            message from your own phone number and notify you the moment each one goes out.
          </Text>

          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={styles.row}>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>Daily send time</Text>
                <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                  {dailyTimeLabel} · match this time in Apple Shortcuts
                </Text>
              </View>
              <View style={styles.inlineStepper}>
                <Pressable
                  onPress={() =>
                    void updateConfig({ ...config, dailyHour: (config.dailyHour + 23) % 24 }, true)
                  }
                  style={[
                    styles.stepButton,
                    { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="One hour earlier"
                >
                  <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>−</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    void updateConfig({ ...config, dailyHour: (config.dailyHour + 1) % 24 }, true)
                  }
                  style={[
                    styles.stepButton,
                    { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="One hour later"
                >
                  <Text style={[styles.stepText, { color: theme.cobalt.ink }]}>+</Text>
                </Pressable>
              </View>
            </View>

            {config.enabled && (
              <View
                style={[
                  styles.updateTimeBanner,
                  {
                    backgroundColor: timeChangedWhileEnabled
                      ? theme.amber.soft
                      : theme.surfaceSubtle,
                    borderColor: timeChangedWhileEnabled ? theme.amber.border : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.updateTimeCopy,
                    { color: timeChangedWhileEnabled ? theme.amber.ink : theme.inkSecondary },
                  ]}
                >
                  {timeChangedWhileEnabled
                    ? `Update your Time of Day trigger in Apple Shortcuts to ${dailyTimeLabel} so messages send at the new time.`
                    : `Need to change when messages go out? Adjust the time above, then update your Time of Day trigger in Shortcuts.`}
                </Text>
                <Pressable
                  onPress={() => void handleOpenAutomationsList()}
                  style={({ pressed }) => [
                    styles.updateTimeButton,
                    {
                      backgroundColor: timeChangedWhileEnabled
                        ? theme.cta.solid
                        : theme.cobalt.soft,
                      borderColor: timeChangedWhileEnabled ? theme.cta.solid : theme.cobalt.border,
                    },
                    pressed && styles.buttonPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Update daily send time in Apple Shortcuts"
                >
                  <Text
                    style={[
                      styles.updateTimeButtonText,
                      {
                        color: timeChangedWhileEnabled ? theme.cta.onSolid : theme.cobalt.ink,
                      },
                    ]}
                  >
                    Update time in Shortcuts ↗
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text style={[styles.sectionTitle, { color: theme.ink }]}>
              One-time setup (2 quick steps)
            </Text>

            <View style={styles.stepBlock}>
              <View style={styles.stepHeader}>
                <View style={[styles.stepBadge, { backgroundColor: theme.cobalt.soft }]}>
                  <Text style={[styles.stepBadgeText, { color: theme.cobalt.ink }]}>1</Text>
                </View>
                <Text style={[styles.stepHeading, { color: theme.ink }]}>
                  Add the “{KINDRED_SHORTCUT_NAME}” shortcut
                </Text>
              </View>

              {hasOneTapShortcut ? (
                <>
                  <Text style={[styles.stepBodyIndented, { color: theme.inkSecondary }]}>
                    Everything is pre-built for you. Tap below and choose{' '}
                    <Text style={[styles.bold, { color: theme.ink }]}>Add Shortcut</Text>.
                  </Text>
                  <Pressable
                    onPress={() => void handleInstallShortcut()}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      { backgroundColor: theme.cobalt.solid },
                      pressed && styles.buttonPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Install ${KINDRED_SHORTCUT_NAME} shortcut`}
                  >
                    <Text style={[styles.primaryButtonText, { color: theme.cobalt.onSolid }]}>
                      Install Kindred Shortcut (1 tap) ↗
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setShowManualSteps((prev) => !prev)}
                    style={styles.manualToggle}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.manualToggleText, { color: theme.inkMuted }]}>
                      {showManualSteps ? 'Hide manual steps' : 'Or build it manually in Shortcuts'}
                    </Text>
                  </Pressable>
                </>
              ) : null}

              {(!hasOneTapShortcut || showManualSteps) && (
                <View
                  style={[
                    styles.manualCard,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.manualIntro, { color: theme.inkSecondary }]}>
                    Create one shortcut named{' '}
                    <Text style={[styles.bold, { color: theme.ink }]}>{KINDRED_SHORTCUT_NAME}</Text>{' '}
                    with these 4 actions:
                  </Text>
                  <Text style={[styles.manualLine, { color: theme.inkSecondary }]}>
                    •{' '}
                    <Text style={[styles.bold, { color: theme.ink }]}>
                      Kindred → Get Due Scheduled Messages
                    </Text>
                  </Text>
                  <Text style={[styles.manualLine, { color: theme.inkSecondary }]}>
                    • <Text style={[styles.bold, { color: theme.ink }]}>Repeat with Each</Text> (Due
                    Scheduled Messages)
                  </Text>
                  <Text style={[styles.manualLine, { color: theme.inkSecondary }]}>
                    • Inside Repeat:{' '}
                    <Text style={[styles.bold, { color: theme.ink }]}>Messages → Send Message</Text>{' '}
                    (<Text style={[styles.bold, { color: theme.ink }]}>Repeat Item → Message</Text>{' '}
                    to{' '}
                    <Text style={[styles.bold, { color: theme.ink }]}>
                      Repeat Item → Phone Number
                    </Text>
                    , <Text style={[styles.bold, { color: theme.ink }]}>Show When Run OFF</Text>)
                  </Text>
                  <Text style={[styles.manualLine, { color: theme.inkSecondary }]}>
                    • Inside Repeat:{' '}
                    <Text style={[styles.bold, { color: theme.ink }]}>
                      Kindred → Mark Scheduled Message Sent
                    </Text>{' '}
                    (<Text style={[styles.bold, { color: theme.ink }]}>Repeat Item</Text>, Notify Me
                    ON)
                  </Text>
                </View>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.divider }]} />

            <View style={styles.stepBlock}>
              <View style={styles.stepHeader}>
                <View style={[styles.stepBadge, { backgroundColor: theme.cobalt.soft }]}>
                  <Text style={[styles.stepBadgeText, { color: theme.cobalt.ink }]}>2</Text>
                </View>
                <Text style={[styles.stepHeading, { color: theme.ink }]}>
                  Connect your daily trigger
                </Text>
              </View>
              <Text style={[styles.stepBodyIndented, { color: theme.inkSecondary }]}>
                Tap below, choose{' '}
                <Text style={[styles.bold, { color: theme.ink }]}>Time of Day</Text> →{' '}
                <Text style={[styles.bold, { color: theme.ink }]}>{dailyTimeLabel}</Text> ·{' '}
                <Text style={[styles.bold, { color: theme.ink }]}>Daily</Text> →{' '}
                <Text style={[styles.bold, { color: theme.ink }]}>Run Immediately</Text> → pick{' '}
                <Text style={[styles.bold, { color: theme.ink }]}>{KINDRED_SHORTCUT_NAME}</Text> →{' '}
                <Text style={[styles.bold, { color: theme.ink }]}>Done</Text>.
              </Text>
              <Pressable
                onPress={() => void handleOpenCreateAutomation()}
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: theme.cta.solid },
                  pressed && styles.buttonPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Open Apple Shortcuts Automations"
              >
                <Text style={[styles.primaryButtonText, { color: theme.cta.onSolid }]}>
                  Open Shortcuts Automations ↗
                </Text>
              </Pressable>
            </View>
          </View>

          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={styles.row}>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>Auto-Send is set up</Text>
                <Text style={[styles.rowDetail, { color: theme.inkSecondary }]}>
                  {config.enabled
                    ? `Active · new scheduled messages default to ${dailyTimeLabel}`
                    : 'Turn on once your daily trigger is connected'}
                </Text>
              </View>
              <Switch
                value={config.enabled}
                onValueChange={(enabled) => void updateConfig({ ...config, enabled })}
                trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          <Text style={[styles.footnote, { color: theme.inkMuted }]}>
            100% private and on-device — your messages never touch a server. If an automation ever
            doesn’t run, Kindred’s fallback reminder lets you send with one tap.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    minHeight: 54,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerAction: {
    minWidth: 56,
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
  doneText: { fontSize: 16, fontWeight: '700' },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 42,
    gap: 16,
  },
  intro: {
    fontSize: 14,
    lineHeight: 20,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowCopy: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowDetail: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  inlineStepper: { flexDirection: 'row', gap: 8 },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 20, lineHeight: 22, fontWeight: '600' },
  updateTimeBanner: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 10,
  },
  updateTimeCopy: {
    fontSize: 12,
    lineHeight: 18,
  },
  updateTimeButton: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  updateTimeButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 2,
  },
  stepBlock: {
    gap: 10,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: { fontSize: 12, fontWeight: '700' },
  stepHeading: { fontSize: 14, fontWeight: '700', flex: 1 },
  stepBodyIndented: { fontSize: 13, lineHeight: 19 },
  bold: { fontWeight: '700' },
  manualToggle: {
    alignSelf: 'center',
    paddingVertical: 4,
  },
  manualToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  manualCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 6,
  },
  manualIntro: { fontSize: 12, lineHeight: 17, marginBottom: 2 },
  manualLine: { fontSize: 12, lineHeight: 18 },
  primaryButton: {
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryButtonText: { fontSize: 14, fontWeight: '700' },
  buttonPressed: { opacity: 0.82 },
  footnote: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
});
