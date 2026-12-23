// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Onboarding: pick a theme and light or dark. It applies at once and is the same choice as
 * Settings → Appearance, kept on this phone only. A restored profile comes here too, then
 * goes on to Permissions.
 */
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { ThemePicker } from '../../ui/ThemePicker';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'Theme'>;

export function ThemeScreen({ navigation, route }: Props) {
  const restored = route.params?.restored ?? false;
  const next = () => navigation.navigate(restored ? 'Permissions' : 'Genres');
  return (
    <StepLayout
      step={restored ? undefined : THEME_STEP}
      title="Pick a theme."
      hint="You can change it any time in Settings."
      onBack={() => navigation.goBack()}
      onNext={next}
      onSkip={restored ? undefined : next}
    >
      <ThemePicker />
    </StepLayout>
  );
}

/** The Theme step's place in the profile builder: after the look. */
export const THEME_STEP = 3;
