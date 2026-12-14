// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { GENRES } from '../../domain/profiles';
import { toggled, useOnboardingDraft } from '../../stores/onboardingDraft';
import { ChipGrid } from './ChipGrid';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'Genres'>;

export function GenresScreen({ navigation }: Props) {
  const { draft, patch } = useOnboardingDraft();
  const next = () => navigation.navigate('ReadStyle');
  return (
    <StepLayout step={4} title="What do you read?" hint="Pick a few." onNext={next} onSkip={next}>
      <ChipGrid
        items={GENRES}
        selected={draft.genres}
        onToggle={genre => patch({ genres: toggled(draft.genres, genre) })}
      />
    </StepLayout>
  );
}
