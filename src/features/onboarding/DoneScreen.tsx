// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect } from 'react';
import { Image, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { hasGoals } from '../../domain/goals';
import { profileFromDraft } from '../../domain/profiles';
import { shareCard } from '../../domain/shareCard';
import { celebrate } from '../../stores/celebrate';
import { useGoalsPage } from '../../stores/goalsPage';
import { useIdentity } from '../../stores/identity';
import { useLibrary } from '../../stores/library';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { duration, motionTiming } from '../../ui/motion';
import { Screen } from '../../ui/Screen';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { ShareCardView } from '../ShareCardView';
import { addPicksNow } from '../usePicks';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Done'>;

/** The card holds still, then shrinks away toward the dial. */
const HOLD_MS = 400;
/** Then "You're in." stays a moment before the app opens. */
const STAY_MS = 900;

/**
 * Saves what the goals questions got, so they don't open again this year. A restored phone skips
 * them: with goals in the file it is not asked either, and without any it is asked next launch.
 */
async function saveGoals(): Promise<void> {
  const page = useGoalsPage.getState();
  const { goals } = useOnboardingDraft.getState();
  if (goals) return page.save(goals);
  await useLibrary.getState().refresh();
  if (hasGoals(useLibrary.getState().goals)) await page.handled();
}

/**
 * The Stoddle picks asked for go on Shelf before the app opens, so it opens on the Importing page
 * while their covers come (1.2).
 */
async function addPicks(genres: readonly string[]): Promise<void> {
  const { picks } = useOnboardingDraft.getState();
  if (picks) await addPicksNow(genres, picks);
}

export function DoneScreen(_props: Props) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const draft = useOnboardingDraft(state => state.draft);
  const completeOnboarding = useIdentity(state => state.completeOnboarding);
  const shrink = useSharedValue(0);

  useEffect(() => {
    shrink.value = withDelay(
      HOLD_MS,
      withTiming(1, motionTiming('emphasized', 'inOut', reduced)),
    );
    const cheer = setTimeout(() => celebrate('goal'), HOLD_MS + duration.emphasized);
    const finish = setTimeout(() => {
      saveGoals()
        .catch(error => console.warn('[goals]', error))
        .then(() => addPicks(draft.genres))
        .catch(error => console.warn('[picks]', error))
        .then(() => completeOnboarding(draft))
        .then(ok => {
        if (ok) useOnboardingDraft.getState().reset();
      });
    }, HOLD_MS + duration.emphasized + STAY_MS);
    return () => {
      clearTimeout(cheer);
      clearTimeout(finish);
    };
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cardStyle = useAnimatedStyle(() =>
    reduced
      ? { opacity: 1 - shrink.value }
      : {
          opacity: 1 - shrink.value,
          transform: [
            { translateY: shrink.value * 320 },
            { scale: 1 - shrink.value * 0.8 },
          ],
        },
  );

  const profile = profileFromDraft(draft, 'draft', 0);
  return (
    // Edge to edge, so the middle is the middle of the whole page, as on the launch screen.
    <Screen edges={['left', 'right']}>
      <View style={styles.centre}>
        <Animated.View style={[styles.card, cardStyle]}>
          <ShareCardView
            card={shareCard(profile, [])}
            seed={draft.handle}
          />
        </Animated.View>
      </View>
      <Animated.View
        // Once the card has left the same spot.
        entering={FadeIn.delay(HOLD_MS + duration.emphasized)}
        style={styles.welcome}
      >
        <View style={styles.half} />
        <Image
          testID="done-logo"
          source={require('../../ui/assets/logo.png')}
          style={styles.logo}
          accessibilityElementsHidden
          importantForAccessibility="no"
          accessibilityIgnoresInvertColors
        />
        <View style={styles.half}>
          <Text style={styles.title} accessibilityRole="header">
            You're in.
          </Text>
        </View>
      </Animated.View>
    </Screen>
  );
}

const useStyles = makeStyles((colors, type) => ({
  centre: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  card: {},
  // Over the card's layer, so the card's space doesn't push the logo off the middle.
  welcome: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  // The same height above and below the logo, with the words in the lower one.
  half: { flex: 1, paddingTop: spacing.sm },
  logo: { width: sizes.logo, height: sizes.logo, tintColor: colors.logo },
  title: { ...type.ceremony, color: colors.ink, textAlign: 'center' },
}));
