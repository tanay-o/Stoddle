// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's offer of the Stoddle picks (1.2), after the permissions: where they come from, and where
 * they go. Like the rest of setup nothing is done yet: the last step adds them. A restored phone and
 * one that keeps off the internet aren't asked, since picks need their covers.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { choosePicks } from '../../domain/picks';
import type { PickPlace } from '../../domain/picks';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Button } from '../../ui/Button';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing } from '../../ui/theme';
import { PicksTrio } from '../PicksOffer';
import { PICK_PLACES, aboutPicks } from '../usePicks';
import { OnboardingLayout } from './OnboardingLayout';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Picks'>;

export function PicksScreen({ navigation }: Props) {
  const styles = useStyles();
  const genres = useOnboardingDraft(state => state.draft.genres);
  const chosen = useMemo(() => choosePicks(genres), [genres]);
  const [place, setPlace] = useState<PickPlace>('shelf');
  const goOn = (picks: PickPlace | null) => {
    useOnboardingDraft.getState().setPicks(picks);
    navigation.navigate('Done');
  };
  return (
    <OnboardingLayout
      onBack={() => navigation.goBack()}
      footer={
        <>
          <Button
            title={`Add ${chosen.length} Stoddle picks`}
            onPress={() => goOn(place)}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => goOn(null)}
            style={styles.skip}
            hitSlop={spacing.sm}
          >
            <Text style={styles.skipText}>Not now</Text>
          </Pressable>
        </>
      }
    >
      <PicksTrio />
      <Text style={styles.title} accessibilityRole="header">
        Start with books picked for you
      </Text>
      <Text style={styles.why}>{aboutPicks(genres, chosen)}</Text>
      <Group
        header="Where they go"
        footer="They stay out of your stats until you read one, and you can remove them in Settings."
      >
        {PICK_PLACES.map(each => (
          <Row
            key={each.place}
            title={each.title}
            subtitle={each.detail}
            selected={place === each.place}
            onPress={() => {
              haptics.choose();
              setPlace(each.place);
            }}
          />
        ))}
      </Group>
    </OnboardingLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  title: { ...type.headline1, color: colors.ink },
  why: { ...type.body, color: colors.faded },
  skip: { alignSelf: 'center', paddingVertical: spacing.xs },
  skipText: { ...type.body, color: colors.faded },
}));
