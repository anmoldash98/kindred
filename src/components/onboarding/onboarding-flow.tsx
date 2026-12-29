import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateEditorModal, type DateSavePayload } from '@/components/ui/date-editor-modal';
import { KindredMark } from '@/components/ui/kindred-mark';
import type { ThemePreference } from '@/database/theme-preference-repository';
import type { ContactPerson } from '@/domain/contacts/types';
import type { ReminderSettings } from '@/domain/reminders/types';
import {
  addContactDate,
  pickExistingContact,
  saveContactBirthday,
  type ContactPermissionStatus,
} from '@/services/contacts/contact-service';
import {
  DARK_THEME,
  DISPLAY_FONT,
  LIGHT_THEME,
  type AccentSet,
  type AppTheme,
} from '@/theme/tokens';
import { useThemePreference } from '@/theme/use-app-theme';

export type OnboardingStep = 'welcome' | 'appearance' | 'contacts' | 'first_date' | 'reminders';

export interface ConnectContactsResult {
  status: ContactPermissionStatus;
  discoveredDatesCount: number;
}

const APPEARANCE_OPTIONS: {
  value: ThemePreference;
  label: string;
  description: string;
}[] = [
  {
    value: 'system',
    label: 'System',
    description: 'Matches your iPhone appearance automatically',
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Warm paper & ink',
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Warm espresso for low light',
  },
];

interface OnboardingFlowProps {
  initialStep: OnboardingStep;
  contactPermission: ContactPermissionStatus;
  discoveredDatesCount: number;
  initialReminders: ReminderSettings;
  theme: AppTheme;
  error?: string;
  onRequestContacts: () => Promise<ConnectContactsResult>;
  onDateAdded: () => Promise<void>;
  onComplete: (settings: ReminderSettings, enableNotifications: boolean) => Promise<void>;
}

function formattedTime(hour: number): string {
  return new Date(2026, 0, 1, hour).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function FeatureRow({
  symbol,
  fallbackText,
  accent,
  title,
  description,
  theme,
}: {
  symbol: SFSymbol;
  fallbackText: string;
  accent: AccentSet;
  title: string;
  description: string;
  theme: AppTheme;
}) {
  return (
    <View style={styles.featureRow}>
      <View
        style={[
          styles.featureIconWell,
          { backgroundColor: accent.soft, borderColor: accent.border },
        ]}
        accessibilityElementsHidden
      >
        <SymbolView
          name={symbol}
          size={22}
          weight="semibold"
          tintColor={accent.solid}
          fallback={
            <Text style={[styles.fallbackGlyph, { color: accent.solid }]}>{fallbackText}</Text>
          }
        />
      </View>
      <View style={styles.featureCopy}>
        <Text style={[styles.featureTitle, { color: theme.ink }]}>{title}</Text>
        <Text style={[styles.featureDescription, { color: theme.inkSecondary }]}>
          {description}
        </Text>
      </View>
    </View>
  );
}

function ThemeSwatch({ mode, borderColor }: { mode: ThemePreference; borderColor: string }) {
  if (mode === 'system') {
    return (
      <View style={[styles.swatch, { borderColor }]} accessibilityElementsHidden>
        <View style={[styles.swatchHalf, { backgroundColor: LIGHT_THEME.background }]} />
        <View style={[styles.swatchHalf, { backgroundColor: DARK_THEME.background }]} />
      </View>
    );
  }
  const palette = mode === 'dark' ? DARK_THEME : LIGHT_THEME;
  return (
    <View
      style={[
        styles.swatch,
        styles.swatchSolid,
        { backgroundColor: palette.background, borderColor },
      ]}
      accessibilityElementsHidden
    >
      <View style={[styles.swatchLine, { backgroundColor: palette.ink }]} />
      <View style={[styles.swatchLineShort, { backgroundColor: palette.inkMuted }]} />
    </View>
  );
}

function StepDots({ current, theme }: { current: 0 | 1 | 2 | 3; theme: AppTheme }) {
  return (
    <View style={styles.dots} accessibilityElementsHidden>
      {[0, 1, 2, 3].map((index) => (
        <View
          key={index}
          style={[
            styles.dot,
            index === current && styles.dotActive,
            {
              backgroundColor: index === current ? theme.cobalt.solid : theme.border,
            },
          ]}
        />
      ))}
    </View>
  );
}

export function OnboardingFlow({
  initialStep,
  contactPermission,
  discoveredDatesCount,
  initialReminders,
  theme,
  error,
  onRequestContacts,
  onDateAdded,
  onComplete,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [reminders, setReminders] = useState<ReminderSettings>(initialReminders);
  const [busy, setBusy] = useState(false);
  const [pickingContact, setPickingContact] = useState(false);
  const [addingForPerson, setAddingForPerson] = useState<ContactPerson>();
  const [addedItems, setAddedItems] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string>();
  const { preference, setPreference } = useThemePreference();

  const handleConnectContacts = async () => {
    setBusy(true);
    setLocalError(undefined);
    try {
      const result = await onRequestContacts();
      if (result.status === 'granted') {
        setStep(result.discoveredDatesCount > 0 ? 'reminders' : 'first_date');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePickFirstDateContact = async () => {
    if (pickingContact) return;
    setPickingContact(true);
    setLocalError(undefined);
    try {
      const picked = await pickExistingContact();
      if (picked) {
        setAddingForPerson(picked);
      }
    } catch {
      setLocalError('Kindred could not open your contacts picker. Please try again.');
    } finally {
      setPickingContact(false);
    }
  };

  const handleSaveFirstDate = async (payload: DateSavePayload) => {
    if (!addingForPerson) return;
    if (payload.kind === 'birthday') {
      await saveContactBirthday(addingForPerson.contactId, payload.date);
      setAddedItems((prev) => [...prev, `${addingForPerson.displayName} · Birthday`]);
    } else {
      await addContactDate(addingForPerson.contactId, payload.label, payload.date);
      const formattedLabel = payload.label.charAt(0).toLocaleUpperCase() + payload.label.slice(1);
      setAddedItems((prev) => [...prev, `${addingForPerson.displayName} · ${formattedLabel}`]);
    }
    await onDateAdded();
  };

  const handleFinish = async (enableNotifications: boolean) => {
    setBusy(true);
    try {
      await onComplete(reminders, enableNotifications);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'welcome') {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
        <ScrollView
          contentContainerStyle={styles.welcomeScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.welcomeHero}>
            <KindredMark size={78} theme={theme} />
            <Text style={[styles.welcomeTitle, { color: theme.ink }]}>Welcome to Kindred</Text>
            <Text style={[styles.welcomeSubtitle, { color: theme.inkSecondary }]}>
              Never miss a birthday, anniversary, or milestone.
            </Text>
          </View>

          <View style={styles.featureList}>
            <FeatureRow
              symbol="calendar"
              fallbackText="31"
              accent={theme.cobalt}
              title="Birthdays, anniversaries & more"
              description="Imports dates directly from Apple Contacts and lets you add or edit them anytime."
              theme={theme}
            />
            <FeatureRow
              symbol="bell.badge"
              fallbackText="!"
              accent={theme.coral}
              title="Timely reminders & quick wishes"
              description="Get nudged ahead of time and send a personalized message in one tap."
              theme={theme}
            />
            <FeatureRow
              symbol="lock.shield"
              fallbackText="✓"
              accent={theme.amber}
              title="Unlimited events, completely free"
              description="No paywalls, no subscriptions, and no account. Your contacts stay on this device."
              theme={theme}
            />
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={() => setStep('appearance')}
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: theme.cta.solid },
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Continue"
          >
            <Text style={[styles.primaryButtonText, { color: theme.cta.onSolid }]}>Continue</Text>
          </Pressable>
          <Text style={[styles.footnote, { color: theme.inkMuted }]}>
            Completely free · Unlimited events · No account required
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (step === 'appearance') {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
        <View style={styles.stepTopBar}>
          <Pressable
            onPress={() => setStep('welcome')}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Text style={[styles.backText, { color: theme.cobalt.ink }]}>‹ Back</Text>
          </Pressable>
          <StepDots current={1} theme={theme} />
          <View style={styles.topBarSpacer} />
        </View>

        <View style={styles.stepBody}>
          <View
            style={[
              styles.stepIconWell,
              { backgroundColor: theme.amber.soft, borderColor: theme.amber.border },
            ]}
            accessibilityElementsHidden
          >
            <SymbolView
              name="circle.lefthalf.filled"
              size={30}
              weight="semibold"
              tintColor={theme.amber.solid}
              fallback={<Text style={[styles.fallbackLarge, { color: theme.amber.solid }]}>◐</Text>}
            />
          </View>

          <Text style={[styles.stepTitle, { color: theme.ink }]}>Choose your look</Text>
          <Text style={[styles.stepDescription, { color: theme.inkSecondary }]}>
            Match your iPhone automatically, or pick Light or Dark. You can change this anytime in
            Settings.
          </Text>

          <View style={styles.themeOptions}>
            {APPEARANCE_OPTIONS.map((option) => {
              const selected = preference === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setPreference(option.value)}
                  style={({ pressed }) => [
                    styles.themeOptionCard,
                    {
                      backgroundColor: selected ? theme.cobalt.soft : theme.surface,
                      borderColor: selected ? theme.cobalt.solid : theme.border,
                    },
                    pressed && styles.buttonPressed,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${option.label}. ${option.description}`}
                >
                  <ThemeSwatch mode={option.value} borderColor={theme.border} />
                  <View style={styles.themeOptionCopy}>
                    <Text style={[styles.themeOptionLabel, { color: theme.ink }]}>
                      {option.label}
                    </Text>
                    <Text style={[styles.themeOptionDesc, { color: theme.inkSecondary }]}>
                      {option.description}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.radioCircle,
                      {
                        borderColor: selected ? theme.cobalt.solid : theme.inkMuted,
                        backgroundColor: selected ? theme.cobalt.solid : 'transparent',
                      },
                    ]}
                  >
                    {selected && (
                      <Text style={[styles.radioCheck, { color: theme.cobalt.onSolid }]}>✓</Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.footer}>
          <Pressable
            onPress={() =>
              setStep(
                contactPermission === 'granted'
                  ? discoveredDatesCount > 0
                    ? 'reminders'
                    : 'first_date'
                  : 'contacts',
              )
            }
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: theme.cta.solid },
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Continue"
          >
            <Text style={[styles.primaryButtonText, { color: theme.cta.onSolid }]}>Continue</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (step === 'contacts') {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
        <View style={styles.stepTopBar}>
          <Pressable
            onPress={() => setStep('appearance')}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Text style={[styles.backText, { color: theme.cobalt.ink }]}>‹ Back</Text>
          </Pressable>
          <StepDots current={2} theme={theme} />
          <View style={styles.topBarSpacer} />
        </View>

        <View style={styles.stepBody}>
          <View
            style={[
              styles.stepIconWell,
              { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
            ]}
            accessibilityElementsHidden
          >
            <SymbolView
              name="person.2.fill"
              size={30}
              weight="semibold"
              tintColor={theme.cobalt.solid}
              fallback={
                <Text style={[styles.fallbackLarge, { color: theme.cobalt.solid }]}>☺</Text>
              }
            />
          </View>

          <Text style={[styles.stepTitle, { color: theme.ink }]}>Connect Apple Contacts</Text>
          <Text style={[styles.stepDescription, { color: theme.inkSecondary }]}>
            Kindred pulls birthdays and dates already saved on your phone.
          </Text>

          <View
            style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={styles.infoItem}>
              <Text style={[styles.infoCheck, { color: theme.cobalt.ink }]}>✓</Text>
              <View style={styles.infoItemCopy}>
                <Text style={[styles.infoItemTitle, { color: theme.ink }]}>
                  Choose “Allow Full Access”
                </Text>
                <Text style={[styles.infoItemDetail, { color: theme.inkSecondary }]}>
                  Recommended so no birthday or anniversary is missed.
                </Text>
              </View>
            </View>
            <View style={[styles.divider, { backgroundColor: theme.divider }]} />
            <View style={styles.infoItem}>
              <Text style={[styles.infoCheck, { color: theme.success.solid }]}>✓</Text>
              <View style={styles.infoItemCopy}>
                <Text style={[styles.infoItemTitle, { color: theme.ink }]}>
                  Hide anyone in Kindred
                </Text>
                <Text style={[styles.infoItemDetail, { color: theme.inkSecondary }]}>
                  Only hides them inside this app — never deletes from Apple Contacts.
                </Text>
              </View>
            </View>
            <View style={[styles.divider, { backgroundColor: theme.divider }]} />
            <View style={styles.infoItem}>
              <Text style={[styles.infoCheck, { color: theme.success.solid }]}>✓</Text>
              <View style={styles.infoItemCopy}>
                <Text style={[styles.infoItemTitle, { color: theme.ink }]}>
                  Private &amp; on-device
                </Text>
                <Text style={[styles.infoItemDetail, { color: theme.inkSecondary }]}>
                  Your contacts never leave your phone.
                </Text>
              </View>
            </View>
          </View>

          {contactPermission === 'denied' && (
            <Text style={[styles.errorText, { color: theme.danger.ink }]}>
              Contacts access is off. Enable it for Kindred in iOS Settings, then come back and tap
              Check Again.
            </Text>
          )}
          {error && <Text style={[styles.errorText, { color: theme.danger.ink }]}>{error}</Text>}
        </View>

        <View style={styles.footer}>
          {contactPermission === 'denied' && (
            <Pressable
              onPress={() => void Linking.openSettings()}
              style={({ pressed }) => [
                styles.secondaryButton,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.secondaryButtonText, { color: theme.cobalt.ink }]}>
                Open iOS Settings
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={handleConnectContacts}
            disabled={busy}
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: theme.cta.solid },
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Connect Contacts"
          >
            {busy ? (
              <ActivityIndicator color={theme.cta.onSolid} />
            ) : (
              <Text style={[styles.primaryButtonText, { color: theme.cta.onSolid }]}>
                {contactPermission === 'denied' ? 'Check Again' : 'Connect Contacts'}
              </Text>
            )}
          </Pressable>
          <Text style={[styles.footnote, { color: theme.inkMuted }]}>
            Kindred only requests access after you tap above.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (step === 'first_date') {
    const hasAdded = addedItems.length > 0;
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
        <View style={styles.stepTopBar}>
          <View style={styles.topBarSpacer} />
          <StepDots current={2} theme={theme} />
          <View style={styles.topBarSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.reminderScroll}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.stepIconWell,
              { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
            ]}
            accessibilityElementsHidden
          >
            <SymbolView
              name="calendar.badge.plus"
              size={30}
              weight="semibold"
              tintColor={theme.cobalt.solid}
              fallback={
                <Text style={[styles.fallbackLarge, { color: theme.cobalt.solid }]}>+</Text>
              }
            />
          </View>

          <Text style={[styles.stepTitle, { color: theme.ink }]}>
            {hasAdded ? 'You’re off to a great start' : 'Add your first important date'}
          </Text>
          <Text style={[styles.stepDescription, { color: theme.inkSecondary }]}>
            {hasAdded
              ? 'Saved straight to Apple Contacts. Add another person now, or continue to set up your reminders.'
              : 'No dates were found in your contacts yet. Pick someone you never want to forget to add a birthday, anniversary, or milestone.'}
          </Text>

          {hasAdded && (
            <View
              style={[
                styles.infoCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {addedItems.map((item, index) => (
                <View key={`${item}-${index}`}>
                  {index > 0 && (
                    <View style={[styles.divider, { backgroundColor: theme.divider }]} />
                  )}
                  <View style={styles.infoRow}>
                    <Text style={[styles.infoCheck, { color: theme.success.solid }]}>✓</Text>
                    <Text style={[styles.infoText, { color: theme.ink }]}>{item}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {(localError ?? error) && (
            <Text style={[styles.errorText, { color: theme.danger.ink }]}>
              {localError ?? error}
            </Text>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {hasAdded ? (
            <>
              <Pressable
                onPress={handlePickFirstDateContact}
                disabled={pickingContact}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  pressed && styles.buttonPressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={[styles.secondaryButtonText, { color: theme.cobalt.ink }]}>
                  Add Another
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setStep('reminders')}
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: theme.cta.solid },
                  pressed && styles.buttonPressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={[styles.primaryButtonText, { color: theme.cta.onSolid }]}>
                  Continue
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={handlePickFirstDateContact}
                disabled={pickingContact}
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: theme.cta.solid },
                  pressed && styles.buttonPressed,
                ]}
                accessibilityRole="button"
              >
                {pickingContact ? (
                  <ActivityIndicator color={theme.cta.onSolid} />
                ) : (
                  <Text style={[styles.primaryButtonText, { color: theme.cta.onSolid }]}>
                    Pick a Contact
                  </Text>
                )}
              </Pressable>
              <Pressable
                onPress={() => setStep('reminders')}
                disabled={pickingContact}
                style={styles.skipButton}
                accessibilityRole="button"
              >
                <Text style={[styles.skipText, { color: theme.inkMuted }]}>Skip for now</Text>
              </Pressable>
            </>
          )}
        </View>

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
          onSave={handleSaveFirstDate}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={styles.stepTopBar}>
        <View style={styles.topBarSpacer} />
        <StepDots current={3} theme={theme} />
        <View style={styles.topBarSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.reminderScroll}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.stepIconWell,
            { backgroundColor: theme.coral.soft, borderColor: theme.coral.border },
          ]}
          accessibilityElementsHidden
        >
          <SymbolView
            name="bell.badge.fill"
            size={30}
            weight="semibold"
            tintColor={theme.coral.solid}
            fallback={<Text style={[styles.fallbackLarge, { color: theme.coral.solid }]}>!</Text>}
          />
        </View>

        {discoveredDatesCount > 0 && (
          <Text style={[styles.foundLabel, { color: theme.cobalt.ink }]}>
            Found {discoveredDatesCount}{' '}
            {discoveredDatesCount === 1 ? 'upcoming date' : 'upcoming dates'} in your contacts
          </Text>
        )}

        <Text style={[styles.stepTitle, { color: theme.ink }]}>When should we remind you?</Text>
        <Text style={[styles.stepDescription, { color: theme.inkSecondary }]}>
          Set your default local reminder schedule. You can change this or override individual
          people anytime.
        </Text>

        <View
          style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.ink }]}>Before the event</Text>
              <Text style={[styles.settingDetail, { color: theme.inkSecondary }]}>
                {reminders.daysBefore} {reminders.daysBefore === 1 ? 'day' : 'days'} ahead
              </Text>
            </View>
            <Switch
              value={reminders.advanceEnabled}
              onValueChange={(advanceEnabled) => setReminders({ ...reminders, advanceEnabled })}
              trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
              thumbColor="#FFFFFF"
            />
          </View>

          {reminders.advanceEnabled && (
            <View style={styles.stepperRow}>
              <Pressable
                onPress={() =>
                  setReminders({
                    ...reminders,
                    daysBefore: Math.max(1, reminders.daysBefore - 1),
                  })
                }
                style={[
                  styles.stepButton,
                  { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Decrease days before"
              >
                <Text style={[styles.stepButtonText, { color: theme.cobalt.ink }]}>−</Text>
              </Pressable>
              <Text style={[styles.stepValue, { color: theme.ink }]}>
                {reminders.daysBefore} {reminders.daysBefore === 1 ? 'day' : 'days'}
              </Text>
              <Pressable
                onPress={() =>
                  setReminders({
                    ...reminders,
                    daysBefore: Math.min(30, reminders.daysBefore + 1),
                  })
                }
                style={[
                  styles.stepButton,
                  { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Increase days before"
              >
                <Text style={[styles.stepButtonText, { color: theme.cobalt.ink }]}>+</Text>
              </Pressable>
            </View>
          )}

          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.ink }]}>Day of</Text>
              <Text style={[styles.settingDetail, { color: theme.inkSecondary }]}>
                Reminder on the morning of the event
              </Text>
            </View>
            <Switch
              value={reminders.dayOfEnabled}
              onValueChange={(dayOfEnabled) => setReminders({ ...reminders, dayOfEnabled })}
              trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.ink }]}>Reminder time</Text>
              <Text style={[styles.settingDetail, { color: theme.inkSecondary }]}>
                {formattedTime(reminders.notificationHour)}
              </Text>
            </View>
            <View style={styles.inlineStepper}>
              <Pressable
                onPress={() =>
                  setReminders({
                    ...reminders,
                    notificationHour: (reminders.notificationHour + 23) % 24,
                  })
                }
                style={[
                  styles.stepButton,
                  { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel="One hour earlier"
              >
                <Text style={[styles.stepButtonText, { color: theme.cobalt.ink }]}>−</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  setReminders({
                    ...reminders,
                    notificationHour: (reminders.notificationHour + 1) % 24,
                  })
                }
                style={[
                  styles.stepButton,
                  { backgroundColor: theme.cobalt.soft, borderColor: theme.cobalt.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel="One hour later"
              >
                <Text style={[styles.stepButtonText, { color: theme.cobalt.ink }]}>+</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {error && <Text style={[styles.errorText, { color: theme.danger.ink }]}>{error}</Text>}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          onPress={() => handleFinish(true)}
          disabled={busy}
          style={({ pressed }) => [
            styles.primaryButton,
            { backgroundColor: theme.cta.solid },
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color={theme.cta.onSolid} />
          ) : (
            <Text style={[styles.primaryButtonText, { color: theme.cta.onSolid }]}>
              Enable Reminders
            </Text>
          )}
        </Pressable>
        <Pressable
          onPress={() => handleFinish(false)}
          disabled={busy}
          style={styles.skipButton}
          accessibilityRole="button"
        >
          <Text style={[styles.skipText, { color: theme.inkMuted }]}>Skip for now</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  welcomeScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 20,
  },
  welcomeHero: {
    alignItems: 'center',
    marginBottom: 36,
  },
  welcomeTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 31,
    lineHeight: 37,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
    marginTop: 18,
  },
  welcomeSubtitle: {
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 300,
  },
  featureList: {
    gap: 22,
    paddingHorizontal: 4,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 15,
  },
  featureIconWell: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  fallbackGlyph: {
    fontSize: 18,
    fontWeight: '700',
  },
  fallbackLarge: {
    fontSize: 26,
    fontWeight: '700',
  },
  featureCopy: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
    marginBottom: 3,
  },
  featureDescription: {
    fontSize: 14,
    lineHeight: 20,
  },

  stepTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginTop: 4,
  },
  backButton: {
    minWidth: 64,
    minHeight: 44,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 16,
    fontWeight: '600',
  },
  topBarSpacer: {
    width: 64,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotActive: {
    width: 18,
  },

  stepBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 20,
  },
  reminderScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  stepIconWell: {
    width: 68,
    height: 68,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  foundLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  stepTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  stepDescription: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 10,
    maxWidth: 320,
  },
  infoCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginTop: 26,
  },
  themeOptions: {
    width: '100%',
    gap: 10,
    marginTop: 26,
  },
  themeOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  swatchHalf: {
    flex: 1,
    height: '100%',
  },
  swatchSolid: {
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 7,
  },
  swatchLine: {
    height: 3,
    width: '100%',
    borderRadius: 2,
  },
  swatchLineShort: {
    height: 3,
    width: '62%',
    borderRadius: 2,
  },
  themeOptionCopy: {
    flex: 1,
  },
  themeOptionLabel: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  themeOptionDesc: {
    fontSize: 13,
    marginTop: 2,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCheck: {
    fontSize: 12,
    fontWeight: '700',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 2,
  },
  infoItemCopy: {
    flex: 1,
  },
  infoItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  infoItemDetail: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  infoCheck: {
    fontSize: 15,
    fontWeight: '700',
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },

  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
  },
  settingCopy: {
    flex: 1,
    paddingRight: 12,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  settingDetail: {
    fontSize: 12,
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
  inlineStepper: {
    flexDirection: 'row',
    gap: 8,
  },
  stepButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepButtonText: {
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '600',
  },
  stepValue: {
    minWidth: 58,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
  },

  footer: {
    paddingTop: 12,
    gap: 10,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  secondaryButton: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  skipButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.82,
  },
  footnote: {
    textAlign: 'center',
    fontSize: 12,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 14,
    textAlign: 'center',
  },
});
