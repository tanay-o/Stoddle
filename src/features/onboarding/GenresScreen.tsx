// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { GENRES, MIN_GENRES, toggleGenre } from '../../domain/profiles';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { ChipGrid } from './ChipGrid';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Genres'>;

/** At least two (2026-12-16): the genres choose the reader's Stoddle picks. */
export function GenresScreen({ navigation }: Props) {
  const { draft, patch } = useOnboardingDraft();
  return (
    <SetupPage
      page="genres"
      title="What do you read?"
      line="Two or more."
      onBack={() => navigation.goBack()}
      onNext={useSetupNext('genres')}
      nextDisabled={draft.genres.length < MIN_GENRES}
    >
      <ChipGrid
        centred
        items={GENRES}
        selected={draft.genres}
        onToggle={genre => patch({ genres: toggleGenre(draft.genres, genre) })}
      />
    </SetupPage>
  );
}
