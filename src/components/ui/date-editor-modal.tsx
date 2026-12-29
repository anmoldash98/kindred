import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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

import type { PartialDate } from '@/domain/contacts/types';
import { BRAND, type AppTheme } from '@/theme/tokens';

export type EditableDateTarget =
  | { kind: 'add'; initialPreset?: 'birthday' | 'anniversary' }
  | { kind: 'birthday'; date?: PartialDate }
  | { kind: 'date'; dateId: string; label: string; date: PartialDate };

export type DateSavePayload =
  | { kind: 'birthday'; date: PartialDate }
  | { kind: 'date'; dateId?: string; label: string; date: PartialDate };

interface DateEditorModalProps {
  visible: boolean;
  target?: EditableDateTarget;
  contactName?: string;
  hasBirthday: boolean;
  theme: AppTheme;
  onClose: () => void;
  onSave: (payload: DateSavePayload) => Promise<void>;
  onDelete?: (target: Exclude<EditableDateTarget, { kind: 'add' }>) => Promise<void>;
}

type PresetOption = 'birthday' | 'anniversary' | 'work_anniversary' | 'custom';

const DEFAULT_REFERENCE_YEAR = 2000;

function partialDateToJsDate(partial?: PartialDate): Date {
  if (!partial) {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), today.getDate());
  }
  return new Date(partial.year ?? DEFAULT_REFERENCE_YEAR, partial.month - 1, partial.day);
}

function presetForLabel(label: string): PresetOption {
  const normalized = label.trim().toLocaleLowerCase();
  if (normalized === 'anniversary' || normalized === 'wedding anniversary') return 'anniversary';
  if (normalized === 'work anniversary') return 'work_anniversary';
  return 'custom';
}

function labelForPreset(preset: PresetOption, customLabel: string): string {
  if (preset === 'anniversary') return 'Wedding Anniversary';
  if (preset === 'work_anniversary') return 'Work Anniversary';
  return customLabel.trim();
}

function initialPresetFor(target: EditableDateTarget, hasBirthday: boolean): PresetOption {
  if (target.kind === 'birthday') return 'birthday';
  if (target.kind === 'date') return presetForLabel(target.label);
  if (target.initialPreset === 'birthday') return 'birthday';
  if (target.initialPreset === 'anniversary') return 'anniversary';
  return hasBirthday ? 'anniversary' : 'birthday';
}

function targetKey(target: EditableDateTarget): string {
  if (target.kind === 'date') return `date:${target.dateId}`;
  if (target.kind === 'birthday') {
    return `birthday:${target.date ? `${target.date.month}-${target.date.day}-${target.date.year ?? ''}` : 'new'}`;
  }
  return `add:${target.initialPreset ?? 'default'}`;
}

interface DateEditorFormProps {
  target: EditableDateTarget;
  contactName?: string;
  hasBirthday: boolean;
  theme: AppTheme;
  onClose: () => void;
  onSave: (payload: DateSavePayload) => Promise<void>;
  onDelete?: (target: Exclude<EditableDateTarget, { kind: 'add' }>) => Promise<void>;
}

function DateEditorForm({
  target,
  contactName,
  hasBirthday,
  theme,
  onClose,
  onSave,
  onDelete,
}: DateEditorFormProps) {
  const initialPreset = initialPresetFor(target, hasBirthday);
  const [preset, setPreset] = useState<PresetOption>(initialPreset);
  const [customLabel, setCustomLabel] = useState(
    target.kind === 'date' && initialPreset === 'custom' ? target.label : '',
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() =>
    target.kind === 'add' ? partialDateToJsDate() : partialDateToJsDate(target.date),
  );
  const [includeYear, setIncludeYear] = useState(() => {
    if (target.kind === 'birthday') return target.date ? target.date.year !== undefined : true;
    if (target.kind === 'date') return target.date.year !== undefined;
    return true;
  });
  const [showAndroidPicker, setShowAndroidPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string>();

  const isEditingBirthday = target.kind === 'birthday';
  const isEditingDate = target.kind === 'date';
  const isAdding = target.kind === 'add';
  const isDeletingAllowed =
    onDelete !== undefined && ((isEditingBirthday && target.date !== undefined) || isEditingDate);

  const title = isEditingBirthday
    ? target.date
      ? 'Edit Birthday'
      : 'Add Birthday'
    : isEditingDate
      ? 'Edit Date'
      : 'Add Date';

  const formattedPreview = selectedDate.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
  });

  const handleDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setShowAndroidPicker(false);
    if (event.type === 'dismissed' || !date) return;
    setSelectedDate(date);
  };

  const handleSave = async () => {
    setValidationError(undefined);
    const partial: PartialDate = {
      month: selectedDate.getMonth() + 1,
      day: selectedDate.getDate(),
      ...(includeYear ? { year: selectedDate.getFullYear() } : {}),
    };

    const effectiveIsBirthday = isEditingBirthday || (isAdding && preset === 'birthday');
    let payload: DateSavePayload;

    if (effectiveIsBirthday) {
      payload = { kind: 'birthday', date: partial };
    } else {
      const resolvedLabel = labelForPreset(preset, customLabel);
      if (!resolvedLabel) {
        setValidationError('Enter a name for this date (for example, Wedding or Graduation).');
        return;
      }
      payload = {
        kind: 'date',
        ...(isEditingDate ? { dateId: target.dateId } : {}),
        label: resolvedLabel,
        date: partial,
      };
    }

    setSaving(true);
    try {
      await onSave(payload);
      onClose();
    } catch {
      setValidationError('Kindred could not save this date to Apple Contacts.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!onDelete || target.kind === 'add') return;
    const itemLabel = isEditingBirthday ? 'birthday' : target.label;
    Alert.alert(`Remove ${itemLabel}?`, 'This will also remove it from Apple Contacts.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setSaving(true);
          void onDelete(target)
            .then(onClose)
            .catch(() =>
              setValidationError('Kindred could not remove this date from Apple Contacts.'),
            )
            .finally(() => setSaving(false));
        },
      },
    ]);
  };

  const presetChips: { id: PresetOption; label: string; disabled?: boolean }[] = isAdding
    ? [
        {
          id: 'birthday',
          label: hasBirthday ? 'Birthday · Set' : 'Birthday',
          disabled: hasBirthday,
        },
        { id: 'anniversary', label: 'Wedding Anniversary' },
        { id: 'work_anniversary', label: 'Work Anniversary' },
        { id: 'custom', label: 'Custom' },
      ]
    : [
        { id: 'anniversary', label: 'Wedding Anniversary' },
        { id: 'work_anniversary', label: 'Work Anniversary' },
        { id: 'custom', label: 'Custom' },
      ];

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
            {title}
          </Text>
          {contactName ? (
            <Text style={[styles.headerSubtitle, { color: theme.inkSecondary }]} numberOfLines={1}>
              {contactName}
            </Text>
          ) : null}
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

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!isEditingBirthday && (
          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text style={[styles.fieldLabel, { color: theme.ink }]}>Occasion</Text>
            <View style={styles.chipWrap}>
              {presetChips.map((item) => {
                const disabled = Boolean(item.disabled);
                const selected = !disabled && preset === item.id;
                return (
                  <Pressable
                    key={item.id}
                    disabled={disabled}
                    onPress={() => {
                      setPreset(item.id);
                      setValidationError(undefined);
                    }}
                    style={[
                      styles.chip,
                      disabled && styles.chipDisabled,
                      {
                        backgroundColor: selected ? theme.cobalt.solid : theme.surfaceSubtle,
                        borderColor: selected
                          ? theme.cobalt.solid
                          : disabled
                            ? theme.divider
                            : theme.border,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: selected
                            ? theme.cobalt.onSolid
                            : disabled
                              ? theme.inkMuted
                              : theme.inkSecondary,
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {isAdding && hasBirthday && (
              <Text style={[styles.birthdaySetHint, { color: theme.inkMuted }]}>
                Birthday is already set for this contact. Edit it from their profile.
              </Text>
            )}

            {preset === 'custom' && (
              <TextInput
                value={customLabel}
                onChangeText={(text) => {
                  setCustomLabel(text);
                  setValidationError(undefined);
                }}
                placeholder="Label (e.g. Graduation, Gotcha Day)"
                placeholderTextColor={theme.placeholder}
                autoCapitalize="words"
                returnKeyType="done"
                style={[
                  styles.labelInput,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    color: theme.ink,
                  },
                ]}
                accessibilityLabel="Custom date label"
              />
            )}
          </View>
        )}

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.previewRow}>
            <Text style={[styles.fieldLabel, { color: theme.ink }]}>Date</Text>
            <Text style={[styles.previewValue, { color: theme.cobalt.ink }]}>
              {formattedPreview}
            </Text>
          </View>

          {Platform.OS === 'ios' ? (
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display="spinner"
              onChange={handleDateChange}
              accentColor={BRAND.cobalt}
              themeVariant={theme.isDark ? 'dark' : 'light'}
              style={styles.picker}
            />
          ) : (
            <>
              <Pressable
                onPress={() => setShowAndroidPicker(true)}
                style={[
                  styles.androidDateButton,
                  { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                ]}
                accessibilityRole="button"
              >
                <Text style={[styles.androidDateText, { color: theme.ink }]}>
                  Choose date ({formattedPreview})
                </Text>
              </Pressable>
              {showAndroidPicker && (
                <DateTimePicker
                  value={selectedDate}
                  mode="date"
                  display="default"
                  onChange={handleDateChange}
                />
              )}
            </>
          )}

          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={[styles.fieldLabel, { color: theme.ink }]}>Include year</Text>
              <Text style={[styles.fieldHint, { color: theme.inkSecondary }]}>
                Turn off if you only know the month and day
              </Text>
            </View>
            <Switch
              value={includeYear}
              onValueChange={setIncludeYear}
              trackColor={{ false: theme.switchTrackOff, true: theme.cobalt.solid }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {validationError && (
          <Text style={[styles.error, { color: theme.danger.ink }]}>{validationError}</Text>
        )}

        {isDeletingAllowed && (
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
              {isEditingBirthday ? 'Remove Birthday' : 'Delete Date'}
            </Text>
          </Pressable>
        )}

        <Text style={[styles.syncNote, { color: theme.inkMuted }]}>
          Saved directly to Apple Contacts so it stays in sync across your devices.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

export function DateEditorModal({
  visible,
  target,
  contactName,
  hasBirthday,
  theme,
  onClose,
  onSave,
  onDelete,
}: DateEditorModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      {visible && target && (
        <DateEditorForm
          key={`${contactName ?? ''}:${targetKey(target)}`}
          target={target}
          contactName={contactName}
          hasBirthday={hasBirthday}
          theme={theme}
          onClose={onClose}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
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
    paddingTop: 20,
    paddingBottom: 40,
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
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  chip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipDisabled: {
    opacity: 0.6,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  birthdaySetHint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  labelInput: {
    marginTop: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 15,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  previewValue: {
    fontSize: 15,
    fontWeight: '600',
  },
  picker: {
    height: 184,
  },
  androidDateButton: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  androidDateText: {
    fontSize: 15,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchCopy: {
    flex: 1,
    paddingRight: 12,
  },
  deleteButton: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.82 },
  deleteText: {
    fontSize: 15,
    fontWeight: '600',
  },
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
