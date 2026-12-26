// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's offer of the Stoddle picks (1.2), when no file brought books in: how many, where they come
 * from and where they go. No book is shown, since none has its cover yet; the last step adds them and
 * waits for the covers. A phone that keeps off the internet, or has no signal, isn't asked.
 */
import React, { useMemo, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { choosePicks } from '../../domain/picks';
import type { PickPlace } from '../../domain/picks';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing } from '../../ui/theme';
import { PICK_PLACES, aboutPicks } from '../usePicks';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupCard, SetupCards } from './SetupCard';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Picks'>;

export function PicksScreen({ navigation }: Props) {
  const styles = useStyles();
  const genres = useOnboardingDraft(state => state.draft.genres);
  const chosen = useMemo(() => choosePicks(genres), [genres]);
  const [place, setPlace] = useState<PickPlace>('shelf');
  const next = useSetupNext('picks');
  const goOn = (picks: PickPlace | null) => {
    useOnboardingDraft.getState().setPicks(picks);
    next();
  };
  return (
    <SetupPage
      page="picks"
      title="Some famous books to start?"
      onBack={() => navigation.goBack()}
      next="Add them"
      onNext={() => goOn(place)}
      skip="Not now"
      onSkip={() => goOn(null)}
    >
      <Text style={styles.count} allowFontScaling={false}>
        {chosen.length}
      </Text>
      <Text style={styles.why}>{aboutPicks(genres, chosen)}</Text>
      <SetupCards>
        {PICK_PLACES.map(each => (
          <SetupCard
            key={each.place}
            title={each.title}
            selected={place === each.place}
            onPress={() => {
              haptics.choose();
              setPlace(each.place);
            }}
          />
        ))}
      </SetupCards>
      <Text style={styles.foot}>
        They stay out of your stats until you read one, and you can remove them
        in Settings.
      </Text>
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  count: {
    ...type.goalNumber,
    color: colors.buckram,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  foot: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  why: { ...type.body, color: colors.faded, textAlign: 'center' },
}));
