// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's first page after Start over (1.2): the copy saved a moment ago, ready to bring back with no
 * file to look for. Start empty goes to Welcome; the saved file stays where the reader put it.
 */
import React, { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RestorePlan } from '../../domain/exportData';
import { planRestoreFrom } from '../../stores/exportData';
import { useStartOver } from '../../stores/startOver';
import { haptics } from '../../ui/haptics';
import { Counts } from './Counts';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { bringBack } from './useBringBack';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'BringBack'>;

const SORRY =
  "That didn't work. The file you saved is safe: try again, or use Bring my books.";

export function BringBackScreen({ navigation }: Props) {
  const goOn = useSetupNext(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const { copy } = useStartOver.getState();
    if (copy === null) return undefined;
    planRestoreFrom(copy)
      .then(planned => {
        if (!live) return;
        if (planned.ok) setPlan(planned.plan);
        else setError(SORRY);
      })
      .catch(() => live && setError(SORRY));
    return () => {
      live = false;
    };
  }, []);

  async function bring() {
    if (!plan || busy) return;
    setBusy(true);
    setError(null);
    try {
      await bringBack(plan);
      useStartOver.getState().forget();
      haptics.saved();
      goOn();
    } catch (e) {
      console.warn('[setup]', e);
      setError(SORRY);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SetupPage
      title="Your copy is ready."
      next="Bring it back"
      nextDisabled={plan === null}
      busy={busy}
      onNext={() => {
        bring();
      }}
      skip="Start empty"
      onSkip={() => {
        useStartOver.getState().forget();
        navigation.replace('Welcome');
      }}
      note={error}
    >
      {plan ? (
        <Counts
          of={[
            [plan.counts.newBooks, 'Books'],
            [plan.counts.sessions, 'Sessions'],
            [plan.counts.quotes, 'Quotes'],
            [plan.counts.words, 'Words'],
          ]}
        />
      ) : null}
    </SetupPage>
  );
}
