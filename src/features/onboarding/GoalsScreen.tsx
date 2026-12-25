// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reading goals in setup (F22), after Interests: the same questions as everywhere else, in a
 * page of their own. They are saved with the rest at the end. Skipping them all counts as an answer.
 */
import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { NO_GOALS, goalYear } from '../../domain/goals';
import { deviceTimeZone } from '../../stores/device';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { GoalsFlow } from '../goals/GoalsFlow';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Goals'>;

export function GoalsScreen({ navigation }: Props) {
  const goals = useOnboardingDraft(state => state.goals);
  const setGoals = useOnboardingDraft(state => state.setGoals);
  /** Starts again at the first question when the reader comes back to it. */
  const [visit, setVisit] = useState(0);
  return (
    <GoalsFlow
      key={visit}
      year={goalYear(Date.now(), deviceTimeZone())}
      initial={goals ?? NO_GOALS}
      onLeave={() => navigation.goBack()}
      onDone={answered => {
        setGoals(answered);
        navigation.navigate('Share');
        setVisit(visit + 1);
      }}
    />
  );
}
