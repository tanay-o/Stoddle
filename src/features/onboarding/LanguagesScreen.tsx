// SPDX-License-Identifier: AGPL-3.0-or-later
/** Setup: the languages the reader reads in (back in 1.2, user-approved 2026-12-27). */
import React, { useEffect } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { languageForLocale } from '../../domain/profiles';
import { deviceLocale } from '../../stores/device';
import { toggled, useOnboardingDraft } from '../../stores/onboardingDraft';
import { LanguagePicker } from './LanguagePicker';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Languages'>;

export function LanguagesScreen({ navigation }: Props) {
  const { draft, patch } = useOnboardingDraft();
  const next = useSetupNext('languages');

  // The phone's own language starts chosen.
  useEffect(() => {
    const own = languageForLocale(deviceLocale());
    if (own && draft.languages.length === 0) patch({ languages: [own] });
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SetupPage
      page="languages"
      title="In which languages?"
      onBack={() => navigation.goBack()}
      onNext={next}
      skip="Skip this one"
      onSkip={next}
    >
      <LanguagePicker
        centred
        selected={draft.languages}
        onToggle={language =>
          patch({ languages: toggled(draft.languages, language) })
        }
      />
    </SetupPage>
  );
}
