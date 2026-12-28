// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup: the theme (back in 1.2, user-approved picture 2026-12-27): the list Settings → Appearance
 * has, with each theme's three colours. The page wears one as soon as it is tapped.
 */
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { THEMES } from '../../domain/look';
import { useAppearance } from '../../stores/appearance';
import { APPEARANCE_OPTIONS, ThemeDots } from '../../ui/ThemePicker';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { haptics } from '../../ui/haptics';
import { themes } from '../../ui/theme';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupCard, SetupCards } from './SetupCard';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Theme'>;

const warn = (error: unknown) => console.warn('[setup]', error);

export function ThemeScreen({ navigation }: Props) {
  const look = useAppearance();
  return (
    <SetupPage
      page="theme"
      title="Pick a theme."
      onBack={() => navigation.goBack()}
      onNext={useSetupNext('theme')}
    >
      <SetupCards>
        {THEMES.map(name => (
          <SetupCard
            key={name}
            small
            title={themes[name].label}
            left={<ThemeDots theme={name} />}
            selected={name === look.theme}
            onPress={() => {
              haptics.choose();
              look.chooseTheme(name).catch(warn);
            }}
          />
        ))}
      </SetupCards>
      <SegmentedControl
        options={APPEARANCE_OPTIONS}
        value={look.choice}
        onChange={choice => {
          haptics.choose();
          look.choose(choice).catch(warn);
        }}
      />
    </SetupPage>
  );
}
