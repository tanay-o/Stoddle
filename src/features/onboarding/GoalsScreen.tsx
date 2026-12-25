// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reading goals in setup (F22): the same questions as everywhere else, over setup's own steps.
 * They are saved with the rest at the end. Skipping them all counts as an answer.
 */
import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { NO_GOALS, goalYear } from '../../domain/goals';
import { deviceTimeZone } from '../../stores/device';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { GoalsFlow } from '../goals/GoalsFlow';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupSteps } from './SetupSteps';
import { useLeaveSetup } from './useLeaveSetup';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Goals'>;

export function GoalsScreen({ navigation }: Props) {
  const goals = useOnboardingDraft(state => state.goals);
  const setGoals = useOnboardingDraft(state => state.setGoals);
  const goOn = useSetupNext('goals');
  const leave = useLeaveSetup();
  /** Starts again at the first question when the reader comes back to it. */
  const [visit, setVisit] = useState(0);
  return (
    <GoalsFlow
      key={visit}
      year={goalYear(Date.now(), deviceTimeZone())}
      initial={goals ?? NO_GOALS}
      steps={<SetupSteps page="goals" />}
      onLeave={() => (navigation.canGoBack() ? navigation.goBack() : leave())}
      onDone={answered => {
        setGoals(answered);
        goOn();
        setVisit(visit + 1);
      }}
    />
  );
}
