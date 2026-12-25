// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup: may Stoddle look books up online (1.2, user-approved pictures 2026-12-25). The same choice
 * as Settings → Privacy, saved as it is tapped. Ask me each time stays unless another is picked. A
 * restored phone is asked too.
 */
import React from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { InternetChoice } from '../../domain/look';
import { useAppearance } from '../../stores/appearance';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Button } from '../../ui/Button';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing } from '../../ui/theme';
import { OnboardingLayout } from './OnboardingLayout';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Internet'>;

const CHOICES: { value: InternetChoice; title: string; subtitle?: string }[] = [
  { value: 'ask', title: 'Ask me each time' },
  {
    value: 'always',
    title: 'Always allow',
    subtitle: 'Covers and details arrive on their own',
  },
  {
    value: 'never',
    title: 'Never',
    subtitle: 'Stoddle stays off the internet',
  },
];

export function InternetScreen({ navigation }: Props) {
  const styles = useStyles();
  const internet = useAppearance(state => state.internet);
  return (
    <OnboardingLayout
      onBack={() => navigation.goBack()}
      footer={
        <Button
          title="Continue"
          onPress={() => {
            useOnboardingDraft.getState().answerInternet();
            navigation.navigate('Permissions');
          }}
        />
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        May Stoddle look books up online?
      </Text>
      <Text style={styles.why}>
        Your shelf works without the internet. Looking a book up gets its cover,
        details and editions.
      </Text>
      <Group footer="Stoddle sends Open Library the ISBN, or the title and author, and the numbers Open Library has for the book. Nothing else. You can change this in Settings → Privacy.">
        {CHOICES.map(({ value, title, subtitle }) => {
          return (
            <Row
              key={value}
              title={title}
              subtitle={subtitle}
              selected={internet === value}
              onPress={() => {
                haptics.choose();
                useAppearance
                  .getState()
                  .setInternet(value)
                  .catch(error => console.warn('[setup]', error));
              }}
            />
          );
        })}
      </Group>
    </OnboardingLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  title: { ...type.headline1, color: colors.ink, marginTop: spacing.lg },
  why: { ...type.body, color: colors.faded },
}));
