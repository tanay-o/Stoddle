// SPDX-License-Identifier: AGPL-3.0-or-later
/** Setup: what the reader likes besides books (back in 1.2, user-approved 2026-12-27). */
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { INTERESTS } from '../../domain/profiles';
import { toggled, useOnboardingDraft } from '../../stores/onboardingDraft';
import { ChipGrid } from './ChipGrid';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Interests'>;

export function InterestsScreen({ navigation }: Props) {
  const { draft, patch } = useOnboardingDraft();
  const next = useSetupNext('interests');
  return (
    <SetupPage
      page="interests"
      title="Beyond books?"
      line="Friends see these on your card."
      onBack={() => navigation.goBack()}
      onNext={next}
      skip="Skip this one"
      onSkip={next}
    >
      <ChipGrid
        centred
        items={INTERESTS}
        selected={draft.interests}
        onToggle={item => patch({ interests: toggled(draft.interests, item) })}
      />
    </SetupPage>
  );
}
