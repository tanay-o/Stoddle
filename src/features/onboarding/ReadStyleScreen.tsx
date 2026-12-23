// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  FORMATS,
  FORMAT_LABELS,
  PACES,
  PACE_LABELS,
  languageForLocale,
} from '../../domain/profiles';
import type { Format } from '../../domain/profiles';
import { deviceLocale } from '../../stores/device';
import { toggled, useOnboardingDraft } from '../../stores/onboardingDraft';
import { haptics } from '../../ui/haptics';
import { CheckIcon, HeadphonesIcon, PrintBookIcon, TabletIcon } from '../../ui/icons';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { LanguagePicker } from './LanguagePicker';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'ReadStyle'>;

function FormatIcon({ format, color }: { format: Format; color: string }) {
  if (format === 'ebook') return <TabletIcon color={color} size={32} />;
  if (format === 'audio') return <HeadphonesIcon color={color} size={32} />;
  return <PrintBookIcon color={color} size={32} />;
}

export function ReadStyleScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { draft, patch } = useOnboardingDraft();
  const next = () => navigation.navigate('Interests');

  // The phone's own language starts chosen.
  useEffect(() => {
    const own = languageForLocale(deviceLocale());
    if (own && draft.languages.length === 0) patch({ languages: [own] });
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <StepLayout
      step={5}
      title="How do you read?"
      onBack={() => navigation.goBack()}
      onNext={next}
      onSkip={next}
    >
      <Text style={styles.label}>Format</Text>
      <View style={styles.tiles}>
        {FORMATS.map(format => {
          const on = draft.formats.includes(format);
          const tint = on ? colors.onAccent : colors.buckram;
          return (
            <Pressable
              key={format}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={FORMAT_LABELS[format]}
              onPress={() => {
                haptics.choose();
                patch({ formats: toggled(draft.formats, format) });
              }}
              style={[styles.tile, on && styles.tileOn]}
            >
              <FormatIcon format={format} color={tint} />
              <Text style={[styles.tileText, on && styles.onText]}>
                {FORMAT_LABELS[format]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Pace</Text>
      <View style={styles.list} accessibilityRole="radiogroup">
        {PACES.map((pace, index) => {
          const on = draft.pace === pace;
          return (
            <Pressable
              key={pace}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={PACE_LABELS[pace]}
              onPress={() => {
                haptics.choose();
                patch({ pace: on ? null : pace });
              }}
              style={[styles.option, index > 0 && styles.divider]}
            >
              <Text style={styles.optionText}>{PACE_LABELS[pace]}</Text>
              {on && <CheckIcon color={colors.buckram} size={20} />}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Languages</Text>
      <LanguagePicker
        selected={draft.languages}
        onToggle={language =>
          patch({ languages: toggled(draft.languages, language) })
        }
      />
    </StepLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  label: { ...type.footnote, color: colors.faded, marginBottom: -spacing.xs },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
  },
  tileOn: { backgroundColor: colors.buckram, borderColor: colors.buckram },
  tileText: { ...type.subhead, color: colors.ink },
  onText: { color: colors.onAccent },
  list: { borderRadius: radius.md, backgroundColor: colors.leaf, overflow: 'hidden' },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.rule },
  optionText: { ...type.body, color: colors.ink },
}));
