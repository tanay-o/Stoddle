// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The end of setup, over the whole app (1.2, user-approved pictures 2026-12-26): the reader's small
 * card flies in turning, turns until only its edge is left, and the logo turns out of that edge. Then
 * "You're in." rises from below, the logo turns and zooms toward them as at launch, and Shelf's books
 * come in from both sides (`useFlyIn`). Nothing fades into anything else (user's request). While it
 * covers everything the app is put behind it. Reduce Motion: each part fades.
 */
import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useEnding } from '../../stores/ending';
import type { EndingCard } from '../../stores/ending';
import { useIdentity } from '../../stores/identity';
import { useLaunch } from '../../stores/launch';
import { useLibrary } from '../../stores/library';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useSetupAgain } from '../../stores/setupAgain';
import { Avatar } from '../../ui/Avatar';
import { haptics } from '../../ui/haptics';
import {
  FADE_FROM,
  LAUNCH_LOGO_SIZE,
  SPIN_DEGREES,
  ZOOM_MS,
  ZOOM_SCALE,
} from '../../ui/LaunchReveal';
import { duration, ease } from '../../ui/motion';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { useStartTab } from '../useStartTab';

const COVER_MS = 260;
export const CARD_MS = 1900;
const ARRIVE_MS = 700;
/** The card turning to its edge; the logo out of it takes half as long again. */
export const HALF_MS = 280;
const WORDS_IN_MS = 520;
/** How deep the space the card and the logo turn in. */
const DEPTH = 900;
export const WORDS_MS = 1200;
/** The longest it waits for Shelf to be drawn behind it. */
export const SHELF_WAIT_MS = 3000;

export function Ending() {
  const card = useEnding(state => state.card);
  return card ? <Playing card={card} /> : null;
}

/** Out of setup and into the app, while nobody sees. */
function enter(): void {
  const again = useSetupAgain.getState();
  if (again.taking !== null) again.leave();
  else useIdentity.getState().enterApp();
  useOnboardingDraft.getState().reset();
}

function Playing({ card }: { card: EndingCard }) {
  const styles = useStyles();
  const still = useReducedMotion();
  const cover = useSharedValue(0);
  const { width, height } = useWindowDimensions();
  /** 0 off the right edge, 1 in the middle. */
  const cardAt = useSharedValue(0);
  /** 0 the card faces the reader, 1 only the edge, 2 the logo does. */
  const flip = useSharedValue(0);
  /** 0 below the screen, 1 under the logo. */
  const words = useSharedValue(0);
  const zoom = useSharedValue(0);
  const libraryLoaded = useLibrary(state => state.loaded);
  const coversReady = useLaunch(state => state.coversReady);
  const onShelf = useStartTab() === 'Log';
  const [said, setSaid] = useState(false);
  const [waited, setWaited] = useState(false);
  const ready =
    said && (waited || (libraryLoaded && (!onShelf || coversReady)));

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    const to = (ms: number, easing = ease.out) => ({ duration: ms, easing });
    cover.value = withTiming(1, to(COVER_MS));
    // In from the right, facing the reader as it stops.
    cardAt.value = withDelay(
      COVER_MS,
      withTiming(1, to(still ? duration.standard : ARRIVE_MS)),
    );
    const timers = [
      setTimeout(enter, COVER_MS + 40),
      setTimeout(() => {
        flip.value = withSequence(
          withTiming(1, to(HALF_MS, ease.in)),
          withTiming(2, to(HALF_MS * 1.5)),
        );
        words.value = withDelay(HALF_MS * 1.5, withTiming(1, to(WORDS_IN_MS)));
      }, CARD_MS),
      setTimeout(() => {
        haptics.saved();
        AccessibilityInfo.announceForAccessibility("You're in.");
      }, CARD_MS + HALF_MS * 2),
      setTimeout(() => setSaid(true), CARD_MS + HALF_MS * 2 + WORDS_MS),
      setTimeout(
        () => setWaited(true),
        CARD_MS + HALF_MS * 2 + WORDS_MS + SHELF_WAIT_MS,
      ),
    ];
    return () => {
      back.remove();
      timers.forEach(clearTimeout);
    };
  }, [cover, cardAt, flip, words, still]);

  useEffect(() => {
    if (!ready) return undefined;
    const ms = still ? duration.standard : ZOOM_MS;
    zoom.value = withTiming(1, {
      duration: ms,
      easing: still ? ease.in : ease.inOut,
    });
    const { open, finish } = useEnding.getState();
    // The books start as the logo opens, not behind it.
    const opens = setTimeout(open, still ? 0 : ms * FADE_FROM);
    const done = setTimeout(finish, ms + 50);
    return () => {
      clearTimeout(opens);
      clearTimeout(done);
    };
  }, [ready, still, zoom]);

  const layer = useAnimatedStyle(() => ({
    opacity:
      cover.value *
      interpolate(
        zoom.value,
        [still ? 0 : FADE_FROM, 1],
        [1, 0],
        Extrapolation.CLAMP,
      ),
  }));
  const cardStyle = useAnimatedStyle(() => {
    const edge = Math.min(flip.value, 1);
    if (still) return { opacity: cardAt.value * (1 - edge) };
    return {
      // Exactly edge-on there is nothing to see, on either phone.
      opacity: edge < 1 ? 1 : 0,
      transform: [
        { perspective: DEPTH },
        { translateX: (1 - cardAt.value) * width },
        { rotateY: `${(1 - cardAt.value) * 80 - edge * 90}deg` },
      ],
    };
  });
  const logoStyle = useAnimatedStyle(() => {
    const face = Math.max(flip.value - 1, 0);
    if (still) return { opacity: face };
    return {
      opacity: face > 0 ? 1 : 0,
      transform: [
        { perspective: DEPTH },
        { scale: interpolate(zoom.value, [0, 1], [1, ZOOM_SCALE]) },
        { rotateY: `${(1 - face) * 90}deg` },
        { rotateZ: `${zoom.value * SPIN_DEGREES}deg` },
      ],
    };
  });
  const wordsStyle = useAnimatedStyle(() =>
    still
      ? { opacity: words.value * (1 - zoom.value) }
      : {
          // Up from under the screen, and down again before the logo is large enough to meet them.
          transform: [
            {
              translateY:
                (1 -
                  words.value *
                    interpolate(
                      zoom.value,
                      [0, 0.35],
                      [1, 0],
                      Extrapolation.CLAMP,
                    )) *
                (height / 2),
            },
          ],
        },
  );

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.layer, layer]}
      testID="ending"
      accessibilityViewIsModal
      needsOffscreenAlphaCompositing
    >
      <Animated.View style={[styles.card, cardStyle]}>
        <Avatar
          name={card.name}
          seed={card.handle}
          size={sizes.avatarLarge}
          look={{ symbol: card.symbol, colour: card.colour }}
        />
        <Text style={styles.name} numberOfLines={2}>
          {card.name}
        </Text>
        {card.handle ? (
          <Text style={styles.handle} numberOfLines={1}>
            @{card.handle}
          </Text>
        ) : null}
      </Animated.View>
      <View style={styles.middle} pointerEvents="none">
        <Animated.View style={logoStyle}>
          <Image
            source={require('../../ui/assets/logo.png')}
            style={styles.logo}
            accessibilityElementsHidden
            importantForAccessibility="no"
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
        <Animated.Text style={[styles.title, wordsStyle]}>
          You're in.
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  layer: {
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    maxWidth: 280,
    alignItems: 'center',
    gap: spacing.xs,
  },
  name: { ...type.title2, color: colors.ink, textAlign: 'center' },
  handle: { ...type.subhead, color: colors.faded },
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: LAUNCH_LOGO_SIZE,
    height: LAUNCH_LOGO_SIZE,
    tintColor: colors.logo,
  },
  // Under the logo without moving it off the middle.
  title: {
    ...type.ceremony,
    color: colors.ink,
    textAlign: 'center',
    position: 'absolute',
    top: '50%',
    marginTop: LAUNCH_LOGO_SIZE / 2 + spacing.md,
  },
}));
