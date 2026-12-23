// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { ease } from '../../ui/motion';
import type { ComponentRef, ReactNode } from 'react';

import { Button } from '../../ui/Button';
import { LAUNCH_LOGO_SHOWN, useLaunchHandoff } from '../../ui/LaunchReveal';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { OnboardingLayout } from './OnboardingLayout';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Welcome'>;

const LINE_WIDTH = 280;

/** The logo settles from the middle of the screen into its place above the title. */
const GLIDE_DELAY_MS = 150;
const GLIDE_MS = 750;
/** Then the words come in one after another, each fading up a little. */
const TEXT_FIRST_MS = GLIDE_DELAY_MS + 500;
const TEXT_STEP_MS = 350;
const TEXT_MS = 600;
const TEXT_RISE = 8;
/** With Reduce Motion the logo stays put and the words only fade, closer together. */
const CALM_STEP_MS = 150;
const CALM_MS = 300;

/** One line of Welcome that fades in, `order` places after the first. */
function Appear({
  start,
  order,
  calm,
  children,
}: {
  start: boolean;
  order: number;
  calm: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  const shown = useSharedValue(0);

  useEffect(() => {
    if (!start) return;
    const delay = calm
      ? order * CALM_STEP_MS
      : TEXT_FIRST_MS + order * TEXT_STEP_MS;
    shown.value = withDelay(
      delay,
      withTiming(1, {
        duration: calm ? CALM_MS : TEXT_MS,
        easing: ease.out,
      }),
    );
  }, [start, order, calm, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: calm ? 0 : (1 - shown.value) * TEXT_RISE }],
  }));
  return (
    <Animated.View style={[styles.appear, style]}>{children}</Animated.View>
  );
}

export function WelcomeScreen({ navigation }: Props) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const { revealed, release } = useLaunchHandoff();
  const window = useWindowDimensions();
  const logoRef = useRef<ComponentRef<typeof View>>(null);
  const [placed, setPlaced] = useState(false);

  // Where the logo starts, relative to its place: the middle of the screen, at the launch size.
  const shiftX = useSharedValue(0);
  const shiftY = useSharedValue(0);
  const scale = useSharedValue(1);
  // Hidden until it sits exactly where the launch logo is, so the hand-off doesn't show.
  const visible = useSharedValue(0);

  const onLogoLayout = useCallback(() => {
    if (placed) return;
    logoRef.current?.measureInWindow((x, y, width, height) => {
      if (!reduceMotion) {
        shiftX.value = window.width / 2 - (x + width / 2);
        shiftY.value = window.height / 2 - (y + height / 2);
        scale.value = LAUNCH_LOGO_SHOWN / sizes.logo;
      }
      visible.value = 1;
      setPlaced(true);
      release();
    });
  }, [placed, reduceMotion, window, shiftX, shiftY, scale, visible, release]);

  const start = placed && revealed;

  useEffect(() => {
    if (!start || reduceMotion) return;
    const glide = (to: number) =>
      withDelay(
        GLIDE_DELAY_MS,
        withTiming(to, {
          duration: GLIDE_MS,
          easing: ease.inOut,
        }),
      );
    shiftX.value = glide(0);
    shiftY.value = glide(0);
    scale.value = glide(1);
  }, [start, reduceMotion, shiftX, shiftY, scale]);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: visible.value,
    transform: [
      { translateX: shiftX.value },
      { translateY: shiftY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <OnboardingLayout
      centered
      // The button is there from the start: only the logo and the words move.
      footer={
        <>
          <Button
            title="Get started"
            onPress={() => navigation.navigate('Name')}
          />
          <Button
            title="I have a Stoddle export"
            variant="plain"
            onPress={() => navigation.navigate('Restore')}
          />
        </>
      }
    >
      <Animated.View style={[styles.logoBox, logoStyle]}>
        <View ref={logoRef} onLayout={onLogoLayout}>
          <Animated.Image
            source={require('../../ui/assets/logo.png')}
            style={styles.logo}
            accessibilityIgnoresInvertColors
          />
        </View>
      </Animated.View>
      <Appear start={start} order={0} calm={reduceMotion}>
        <Animated.Text style={styles.title} accessibilityRole="header">
          Stoddle
        </Animated.Text>
      </Appear>
      <Appear start={start} order={1} calm={reduceMotion}>
        <Animated.Text style={styles.tagline}>
          Read near the people you read with.
        </Animated.Text>
      </Appear>
      <Appear start={start} order={2} calm={reduceMotion}>
        <Animated.Text style={styles.line}>
          No account, no email. Your reading stays on your phone until you share
          it.
        </Animated.Text>
      </Appear>
    </OnboardingLayout>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  // Above the words, so the large logo passes over them while it settles.
  logoBox: { marginBottom: spacing.sm, zIndex: 1 },
  logo: { width: sizes.logo, height: sizes.logo, tintColor: colors.logo },
  appear: { alignSelf: 'stretch' },
  title: { ...type.ceremony, color: colors.ink, textAlign: 'center' },
  tagline: {
    ...type.title3,
    fontFamily: fonts.italic,
    color: colors.ink,
    textAlign: 'center',
  },
  line: {
    ...type.bodySerif,
    color: colors.faded,
    textAlign: 'center',
    alignSelf: 'center',
    maxWidth: LINE_WIDTH,
  },
}));
