// SPDX-License-Identifier: AGPL-3.0-or-later
/** Setup: on paper, on a screen or by ear, and how much (back in 1.2, user-approved 2026-12-27). */
import React from 'react';
import type { ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  FORMATS,
  FORMAT_LABELS,
  PACES,
  PACE_LABELS,
} from '../../domain/profiles';
import type { Format } from '../../domain/profiles';
import { toggled, useOnboardingDraft } from '../../stores/onboardingDraft';
import { haptics } from '../../ui/haptics';
import { HeadphonesIcon, PrintBookIcon, TabletIcon } from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupCard, SetupCards } from './SetupCard';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'ReadStyle'>;

const ICONS: Record<Format, ComponentType<IconProps>> = {
  print: PrintBookIcon,
  ebook: TabletIcon,
  audio: HeadphonesIcon,
};

export function ReadStyleScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { draft, patch } = useOnboardingDraft();
  const next = useSetupNext('style');
  return (
    <SetupPage
      page="style"
      title="How do you read?"
      onBack={() => navigation.goBack()}
      onNext={next}
      skip="Skip this one"
      onSkip={next}
    >
      <View style={styles.tiles}>
        {FORMATS.map(format => {
          const on = draft.formats.includes(format);
          const IconOf = ICONS[format];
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
              <IconOf color={on ? colors.onAccent : colors.buckram} size={30} />
              <Text style={[styles.tileText, on && styles.onText]}>
                {FORMAT_LABELS[format]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.much}>
        <Text style={styles.label}>And how much?</Text>
        <SetupCards>
          {PACES.map(pace => (
            <SetupCard
              key={pace}
              small
              title={PACE_LABELS[pace]}
              selected={draft.pace === pace}
              onPress={() => {
                haptics.choose();
                patch({ pace: draft.pace === pace ? null : pace });
              }}
            />
          ))}
        </SetupCards>
      </View>
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  tiles: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.bubble,
    backgroundColor: colors.leaf,
  },
  tileOn: { backgroundColor: colors.buckram },
  tileText: { ...type.subhead, color: colors.ink, textAlign: 'center' },
  onText: { color: colors.onAccent },
  much: { gap: 10 },
  label: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
