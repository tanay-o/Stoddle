// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { forwardRef } from 'react';
import type { ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';

import { dateFromIso, formatDate, formatTime, isoFromDate } from './format';
import { makeStyles, radius, sizes, spacing, useColors } from './theme';

const LABEL_WIDTH = 116;

interface TextRowProps extends Omit<TextInputProps, 'style'> {
  label: string;
  /** At the end of the row, such as a button that fills the field in. */
  right?: React.ReactNode;
}

/** A labelled text field inside a Group, as in iOS forms. */
export const TextRow = forwardRef<ComponentRef<typeof TextInput>, TextRowProps>(
  function LabelledTextInput({ label, right, ...input }, ref) {
    const colors = useColors();
    const styles = useStyles();
    return (
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.faint}
          selectionColor={colors.buckram}
          style={styles.input}
          {...input}
        />
        {right}
      </View>
    );
  },
);

interface DateRowProps {
  label: string;
  /** `YYYY-MM-DD`, or '' when nothing is chosen yet. */
  value: string;
  onChange: (value: string) => void;
  minimumDate?: string;
  /** Where the picker opens when nothing is chosen. */
  fallback: string;
  open: boolean;
  onToggle: () => void;
}

/**
 * A date that opens the phone's own picker: Apple's inline calendar under the row on iPhone,
 * the system calendar dialog on Android.
 */
export function DateRow({
  label,
  value,
  onChange,
  minimumDate,
  fallback,
  open,
  onToggle,
}: DateRowProps) {
  const colors = useColors();
  const styles = useStyles();
  const current = dateFromIso(value || fallback);
  const minimum = minimumDate ? dateFromIso(minimumDate) : undefined;

  function press() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        minimumDate: minimum,
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(isoFromDate(date));
        },
      });
      return;
    }
    if (!value) onChange(isoFromDate(current));
    onToggle();
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${
          value ? formatDate(value) : 'not chosen'
        }`}
        onPress={press}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.dateLabel}>{label}</Text>
        <View style={[styles.chip, open && styles.chipOpen]}>
          <Text
            style={[styles.chipText, (open || !value) && styles.chipTextActive]}
          >
            {value ? formatDate(value) : 'Choose'}
          </Text>
        </View>
      </Pressable>
      {open && Platform.OS === 'ios' && (
        <DateTimePicker
          value={current}
          mode="date"
          display="inline"
          minimumDate={minimum}
          accentColor={colors.buckram}
          themeVariant="light"
          onChange={(_event, date) => date && onChange(isoFromDate(date))}
          style={styles.calendar}
        />
      )}
    </View>
  );
}

interface TimeRowProps {
  label: string;
  /** Minutes after midnight. */
  value: number;
  onChange: (value: number) => void;
  open: boolean;
  onToggle: () => void;
}

const atMinutes = (minutes: number): Date => {
  const date = new Date();
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return date;
};
const minutesOf = (date: Date): number =>
  date.getHours() * 60 + date.getMinutes();

/** A time of day that opens the phone's own picker: a wheel under the row on iPhone, the clock dialog on Android. */
export function TimeRow({
  label,
  value,
  onChange,
  open,
  onToggle,
}: TimeRowProps) {
  const styles = useStyles();
  const current = atMinutes(value);
  const shown = formatTime(current.getTime());

  function press() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'time',
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(minutesOf(date));
        },
      });
      return;
    }
    onToggle();
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        onPress={press}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.dateLabel}>{label}</Text>
        <View style={[styles.chip, open && styles.chipOpen]}>
          <Text style={[styles.chipText, open && styles.chipTextActive]}>
            {shown}
          </Text>
        </View>
      </Pressable>
      {open && Platform.OS === 'ios' && (
        <DateTimePicker
          value={current}
          mode="time"
          display="spinner"
          themeVariant="light"
          onChange={(_event, date) => date && onChange(minutesOf(date))}
          style={styles.calendar}
        />
      )}
    </View>
  );
}

/** A row with a title and a switch, as in iOS settings. */
export function SwitchRow({
  title,
  detail,
  left,
  value,
  onChange,
  trackOn,
}: {
  title: string;
  /** An icon before the title. */
  left?: React.ReactNode;
  /** A quiet line under it. */
  detail?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  trackOn: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.row, styles.switchRow]}>
      {left}
      {detail ? (
        <View style={styles.switchText}>
          <Text style={styles.dateLabel}>{title}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
      ) : (
        <Text style={styles.dateLabel}>{title}</Text>
      )}
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: trackOn, false: colors.rule }}
        thumbColor={colors.onBinding}
        ios_backgroundColor={colors.rule}
        accessibilityLabel={title}
      />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.leaf,
    gap: spacing.sm,
  },
  pressed: { backgroundColor: colors.pressed },
  switchText: { flex: 1, gap: 2 },
  detail: { ...type.footnote, color: colors.faded },
  switchRow: { gap: spacing.row, paddingVertical: spacing.sm },
  label: { ...type.body, color: colors.ink, width: LABEL_WIDTH },
  dateLabel: { ...type.body, color: colors.ink, flex: 1 },
  input: { ...type.body, flex: 1, color: colors.ink, paddingVertical: 12 },
  chip: {
    backgroundColor: colors.paper,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipOpen: { backgroundColor: colors.buckramSoft },
  chipText: { ...type.body, color: colors.ink },
  chipTextActive: { color: colors.buckram },
  calendar: { marginHorizontal: spacing.sm },
}));
