// SPDX-License-Identifier: AGPL-3.0-or-later
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { IDLE_SPIN_DEG_PER_S } from '../domain/launchGate';

import { duration, ease } from './motion';

import { makeStyles, spacing, useColors } from './theme';

/** The native launch screens draw the same paper and logo size, so the hand-off is invisible. */
export const LAUNCH_LOGO_SIZE = 160;

const MIN_SHOW_MS = 300;
const FADE_MS = duration.quick;
/** The zoom: the logo grows toward the reader while the three readers turn, revealing the app. */
export const ZOOM_MS = 600;
export const ZOOM_SCALE = 12;
/** How far into the zoom the layer starts to fade; the colours have blended by then. */
export const FADE_FROM = 0.6;
/** The readers dance a third of a turn clockwise as they zoom, each into the next one's place. */
export const SPIN_DEGREES = 120;
/**
 * Android 12+ draws its own splash with the logo at 72dp (the most its icon mask allows), so the
 * reveal starts at that size there and grows from it. iOS and older Android show it at 160.
 */
const ANDROID_SPLASH_LOGO = 72;
const START_SCALE =
  Platform.OS === 'android' && Number(Platform.Version) >= 31
    ? ANDROID_SPLASH_LOGO / LAUNCH_LOGO_SIZE
    : 1;
/** How big the launch logo is drawn, in points, so a screen taking it over can start at that size. */
export const LAUNCH_LOGO_SHOWN = LAUNCH_LOGO_SIZE * START_SCALE;
/** If the screen underneath never takes the logo, the layer leaves anyway after this long. */
const HANDOFF_FALLBACK_MS = 1500;

const logo = require('./assets/logo.png');

interface Handoff {
  /** True when a screen should take the logo over: the layer is waiting for `release`. */
  waiting: boolean;
  /** True once the layer is gone and the screen underneath can be seen. */
  revealed: boolean;
  /** True from the moment the layer starts to fade, so the screen underneath can move with it. */
  revealing: boolean;
  /** The screen has drawn its logo exactly where the layer's is; the layer can go. */
  release(): void;
}

const HandoffContext = createContext<Handoff>({
  waiting: false,
  revealed: true,
  revealing: true,
  release: () => {},
});

/** For the screen under the launch layer that takes the logo over (Welcome). */
export const useLaunchHandoff = () => useContext(HandoffContext);

interface Props {
  /** True once the app knows what to show underneath. */
  ready: boolean;
  /**
   * The screen underneath takes the logo over instead of the zoom: the layer waits until it calls
   * `release`, then goes at once, and the screen moves the logo itself. Ignored with Reduce Motion,
   * which keeps the fade.
   */
  handoff?: boolean;
  /** Shown under the logo instead of revealing, when the app cannot start. */
  message?: string | null;
  children: React.ReactNode;
}

/**
 * Covers the app with the launch screen's logo on paper until the app is ready. On a first launch
 * Welcome takes the logo over; on every other launch the logo zooms toward the reader while the
 * three readers spin, to reveal the app. With Reduce Motion on, it only fades. It keeps the
 * native launch screen's colours for the whole wait, whatever theme is restored meanwhile, and
 * blends into the reader's colours as the reveal starts.
 */
export function LaunchReveal({ ready, handoff, message, children }: Props) {
  const styles = useStyles();
  const colors = useColors();
  // The first render comes before the saved look is read, so these are the launch screen's.
  const [launch] = useState(() => ({
    paper: colors.paper,
    logo: colors.logo,
    ink: colors.ink,
  }));
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  /** The slow turn while the app is not ready yet; the zoom carries on from its angle. */
  const idle = useSharedValue(0);
  const shownAt = useRef(Date.now());
  const [done, setDone] = useState(false);
  const [fading, setFading] = useState(false);
  const [released, setReleased] = useState(false);
  const reveal = ready && !message;
  const handingOff = reveal && !!handoff && !reduceMotion;

  // The hand-off: no zoom. Once shown long enough and the screen has its logo in place, just go.
  useEffect(() => {
    if (!handingOff) return;
    const elapsed = Date.now() - shownAt.current;
    const wait = released
      ? Math.max(0, MIN_SHOW_MS - elapsed)
      : Math.max(MIN_SHOW_MS, HANDOFF_FALLBACK_MS) - elapsed;
    const finish = setTimeout(() => setDone(true), Math.max(0, wait));
    return () => clearTimeout(finish);
  }, [handingOff, released]);

  // While the app is still loading (a slow phone, a large cover), the logo turns a little, so it
  // never looks stuck. It stops where it is when the reveal starts.
  useEffect(() => {
    if (reduceMotion || reveal) {
      cancelAnimation(idle);
      return;
    }
    idle.value = withRepeat(
      withTiming(idle.value + 360, {
        duration: (360 / IDLE_SPIN_DEG_PER_S) * 1000,
        easing: Easing.linear,
      }),
      -1,
    );
    return () => cancelAnimation(idle);
  }, [reveal, reduceMotion, idle]);

  useEffect(() => {
    if (!reveal || handingOff) return;
    const fadeMs = reduceMotion ? FADE_MS : ZOOM_MS;
    const wait = Math.max(0, MIN_SHOW_MS - (Date.now() - shownAt.current));
    const start = setTimeout(() => {
      progress.value = withTiming(1, {
        duration: fadeMs,
        easing: reduceMotion ? ease.in : ease.inOut,
      });
    }, wait);
    // The layer's opacity starts to drop here (see layerStyle), well before it is gone.
    const fade = setTimeout(
      () => setFading(true),
      wait + (reduceMotion ? 0 : fadeMs * FADE_FROM),
    );
    const finish = setTimeout(() => setDone(true), wait + fadeMs + 50);
    return () => {
      clearTimeout(start);
      clearTimeout(fade);
      clearTimeout(finish);
    };
  }, [reveal, handingOff, reduceMotion, progress]);

  const release = useCallback(() => setReleased(true), []);
  const context = useMemo(
    () => ({
      waiting: handingOff && !done,
      revealed: done,
      revealing: done || fading,
      release,
    }),
    [handingOff, done, fading, release],
  );

  const logoStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: reduceMotion
          ? START_SCALE
          : interpolate(progress.value, [0, 1], [START_SCALE, ZOOM_SCALE]),
      },
      {
        rotate: `${
          reduceMotion
            ? 0
            : idle.value +
              interpolate(progress.value, [0, 1], [0, SPIN_DEGREES])
        }deg`,
      },
    ],
  }));
  const layerStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? 1 - progress.value
      : interpolate(
          progress.value,
          [FADE_FROM, 1],
          [1, 0],
          Extrapolation.CLAMP,
        ),
  }));
  // The reader's paper and logo colour fade in over the launch ones.
  const tintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, FADE_FROM],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));

  return (
    <View style={styles.fill}>
      <HandoffContext.Provider value={context}>
        {children}
      </HandoffContext.Provider>
      {!done && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.layer,
            { backgroundColor: launch.paper },
            layerStyle,
          ]}
          // Only a failure message is worth reading out; the logo alone is decoration.
          accessibilityElementsHidden={!message}
          importantForAccessibility={message ? 'auto' : 'no-hide-descendants'}
          testID="launch-reveal"
          // Android: fade the layer as one picture, or the launch colours show through the new.
          needsOffscreenAlphaCompositing
        >
          {colors.paper !== launch.paper ? (
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.paper },
                tintStyle,
              ]}
            />
          ) : null}
          <Animated.View style={logoStyle}>
            <Image
              source={logo}
              style={[styles.logo, { tintColor: launch.logo }]}
            />
            {colors.logo !== launch.logo ? (
              <Animated.View style={[StyleSheet.absoluteFill, tintStyle]}>
                <Image
                  source={logo}
                  style={[styles.logo, { tintColor: colors.logo }]}
                />
              </Animated.View>
            ) : null}
          </Animated.View>
          {message ? (
            <Text style={[styles.message, { color: launch.ink }]}>
              {message}
            </Text>
          ) : null}
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles((_colors, type) => ({
  fill: { flex: 1 },
  layer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: LAUNCH_LOGO_SIZE,
    height: LAUNCH_LOGO_SIZE,
  },
  message: {
    ...type.body,
    textAlign: 'center',
    position: 'absolute',
    bottom: '22%',
    left: spacing.lg,
    right: spacing.lg,
  },
}));
