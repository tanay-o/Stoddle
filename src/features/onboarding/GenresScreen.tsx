// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { GENRES, MIN_GENRES, toggleGenre } from '../../domain/profiles';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { ChipGrid } from './ChipGrid';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'Genres'>;

export function GenresScreen({ navigation }: Props) {
  const { draft, patch } = useOnboardingDraft();
  const next = () => navigation.navigate('ReadStyle');
  return (
    // At least two (2026-12-16): the genres choose the reader's Stoddle picks.
    <StepLayout
      step={4}
      title="What do you read?"
      hint="Pick at least two. Stoddle picks books for you from these."
      onBack={() => navigation.goBack()}
      onNext={next}
      nextDisabled={draft.genres.length < MIN_GENRES}
    >
      <ChipGrid
        items={GENRES}
        selected={draft.genres}
        onToggle={genre => patch({ genres: toggleGenre(draft.genres, genre) })}
      />
    </StepLayout>
  );
}
