// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { INTERESTS } from '../../domain/profiles';
import { toggled, useOnboardingDraft } from '../../stores/onboardingDraft';
import { ChipGrid } from './ChipGrid';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'Interests'>;

export function InterestsScreen({ navigation }: Props) {
  const { draft, patch } = useOnboardingDraft();
  // Straight to Share: onboarding doesn't ask for favourite books (0.11.1, the user's decision);
  // they are set later in Me's Favourites box.
  const next = () => navigation.navigate('Share');
  return (
    <StepLayout
      step={6}
      title="Beyond books?"
      hint="Something to talk about when you meet other readers."
      onBack={() => navigation.goBack()}
      onNext={next}
      onSkip={next}
    >
      <ChipGrid
        items={INTERESTS}
        selected={draft.interests}
        onToggle={item => patch({ interests: toggled(draft.interests, item) })}
      />
    </StepLayout>
  );
}
