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

import { profileFromDraft } from '../../domain/profiles';
import { shareCard } from '../../domain/shareCard';
import { celebrate } from '../../stores/celebrate';
import { useIdentity } from '../../stores/identity';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { duration, motionTiming } from '../../ui/motion';
import { Screen } from '../../ui/Screen';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { ShareCardView } from '../ShareCardView';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Done'>;

/** The card holds still, then shrinks away toward the dial. */
const HOLD_MS = 400;
/** Then "You're in." stays a moment before the app opens. */
const STAY_MS = 900;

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
      completeOnboarding(draft).then(ok => {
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
    <Screen>
      <View style={styles.centre}>
        <Animated.View style={[styles.card, cardStyle]}>
          <ShareCardView
            card={shareCard(profile, [])}
            seed={draft.handle}
            photo={draft.picture === 'photo' ? draft.photo : null}
          />
        </Animated.View>
        <Animated.View
          entering={FadeIn.delay(HOLD_MS + duration.standard)}
          style={styles.welcome}
        >
          <Image
            testID="done-logo"
            source={require('../../ui/assets/logo.png')}
            style={styles.logo}
            accessibilityElementsHidden
            importantForAccessibility="no"
            accessibilityIgnoresInvertColors
          />
          <Text style={styles.title} accessibilityRole="header">
            You're in.
          </Text>
        </Animated.View>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors, type) => ({
  centre: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.xl,
  },
  card: {},
  welcome: { alignItems: 'center', gap: spacing.sm },
  logo: { width: sizes.logo, height: sizes.logo, tintColor: colors.logo },
  title: { ...type.ceremony, color: colors.ink, textAlign: 'center' },
}));
