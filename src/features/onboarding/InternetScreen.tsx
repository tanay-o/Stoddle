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
import { useOtherLibraries } from '../../stores/otherLibraries';
import { haptics } from '../../ui/haptics';
import { makeStyles } from '../../ui/theme';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupCard, SetupCards } from './SetupCard';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Internet'>;

const CHOICES: { value: InternetChoice; title: string; subtitle?: string }[] = [
  {
    value: 'ask',
    title: 'Ask me each time',
    subtitle: 'Covers come by themselves',
  },
  {
    value: 'always',
    title: 'Always allow',
    subtitle: 'Details arrive on their own too',
  },
  {
    value: 'never',
    title: 'Never',
    subtitle: 'Stoddle stays offline',
  },
];

export function InternetScreen({ navigation }: Props) {
  const styles = useStyles();
  const internet = useAppearance(state => state.internet);
  const goOn = useSetupNext('internet');
  return (
    <SetupPage
      page="internet"
      title="May Stoddle look books up online?"
      onBack={() => navigation.goBack()}
      onNext={() => {
        // From here covers may come, as chosen: until now nothing was looked up.
        useOnboardingDraft.getState().answerInternet();
        useOtherLibraries
          .getState()
          .tell()
          .catch(error => console.warn('[setup]', error));
        goOn();
      }}
    >
      <SetupCards>
        {CHOICES.map(({ value, title, subtitle }) => (
          <SetupCard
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
        ))}
      </SetupCards>
      <Text style={styles.sent}>
        Open Library gets the book's ISBN, title and author, or its number
        there. When it doesn't know the book, Inventaire and the national
        libraries of Germany and France get the same. Nothing else.
      </Text>
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  sent: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
