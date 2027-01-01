// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The cover on its own, to admire: tapping the book view's cover grows it out of its place into the
 * largest cover that fits the screen, on `paper`, with nothing else on screen (the dial and the
 * book's gems step away) and a soft glow of the cover's own colour behind it. A finger tilts it
 * toward itself (2026-11-23: the tilt lives here, not on the book view). A tap, a swipe down or
 * Android's back puts it back the same way, as does a screen reader's escape: no Back arrow here, so
 * the cover is alone (user's decision 2026-12-23). With Reduce Motion it only fades and doesn't tilt.
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BindingName } from '../../domain/bindings';
import { fitCover, flightPose } from '../../domain/coverFlight';
import type { Rect } from '../../domain/coverFlight';
import type { PrintedSize } from '../../domain/editionFacts';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { BookCover } from '../../ui/BookCover';
import { coverBox } from '../../ui/coverBox';
import { CoverGlow } from '../../ui/CoverGlow';
import { useCoverLean } from './useCoverLean';
import { motionTiming } from '../../ui/motion';
import { makeStyles, spacing } from '../../ui/theme';

export function CoverDisplay({
  title,
  binding,
  image,
  printed,
  glow,
  from,
  area,
  onClosed,
}: {
  title: string;
  binding: BindingName;
  image?: string;
  /** The book's printed size, where it is known. */
  printed?: PrintedSize | null;
  /** The cover's main colour, for the glow behind it. */
  glow?: string;
  /** Where the cover sits on the page, to grow from; null to grow a little in place. */
  from: Rect | null;
  /** The space it may fill, in the book view's coordinates. */
  area: Rect;
  /** It has gone back: the book view can stop drawing it. */
  onClosed: () => void;
}) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const large = useMemo(
    () => coverBox('large', image, printed),
    [image, printed],
  );
  const fit = fitCover(area, large.width / large.height, spacing.md);
  const to: Rect = { ...fit, x: fit.x + area.x, y: fit.y + area.y };
  const progress = useSharedValue(0);
  const closing = useRef(false);

  useEffect(() => {
    progress.value = withTiming(
      1,
      motionTiming('standard', 'out', reduceMotion),
    );
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    progress.value = withTiming(
      0,
      motionTiming('standard', 'in', reduceMotion),
      done => {
        if (done) scheduleOnRN(onClosed);
      },
    );
  }, [progress, reduceMotion, onClosed]);

  // Android's back puts the cover back before it leaves the book.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  // The phone's turn and a finger lean the cover; a tap or a swipe down puts it back.
  const { lean, gesture } = useCoverLean({ onTap: close, onSwipeDown: close });
  const leanStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      { rotateY: `${lean.value.x}deg` },
      { rotateX: `${lean.value.y}deg` },
    ],
  }));

  const pageStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const coverStyle = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: progress.value };
    const pose = flightPose(from, to, progress.value);
    return {
      opacity: from ? 1 : progress.value,
      transform: [
        { translateX: pose.translateX },
        { translateY: pose.translateY },
        { scale: pose.scale },
      ],
    };
  });

  /** The large cover drawn at its own size, scaled up to fill the box, so its title scales too. */
  const scale = to.width / large.width;

  return (
    <EdgeBack
      style={StyleSheet.absoluteFill}
      testID="cover-display"
      onBack={close}
      after="return"
      onAccessibilityEscape={close}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.page, pageStyle]}
      />
      {/* Behind the cover: a tap anywhere else puts it back. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel={`${title}, cover, full size`}
        accessibilityHint="Puts it back"
      />
      <Animated.View
        testID="cover-display-box"
        style={[
          styles.box,
          { left: to.x, top: to.y, width: to.width, height: to.height },
          coverStyle,
        ]}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <CoverGlow
            binding={binding}
            color={glow}
            width={to.width}
            height={to.height}
          />
        </View>
        <GestureDetector gesture={gesture}>
          <Animated.View
            style={leanStyle}
            accessible
            accessibilityRole="imagebutton"
            accessibilityLabel={`${title}, cover`}
            accessibilityHint="Puts it back"
            onAccessibilityTap={close}
          >
            <View style={{ width: to.width, height: to.height }}>
              <View
                style={[
                  styles.cover,
                  large,
                  {
                    left: (to.width - large.width) / 2,
                    top: (to.height - large.height) / 2,
                    transform: [{ scale }],
                  },
                ]}
              >
                <BookCover
                  binding={binding}
                  size="large"
                  title={title}
                  image={image}
                  box={large}
                  // It leans as the phone turns; a native shadow would flicker.
                  shadow={false}
                />
              </View>
            </View>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </EdgeBack>
  );
}

const useStyles = makeStyles(colors => ({
  page: { backgroundColor: colors.paper },
  box: { position: 'absolute' },
  cover: { position: 'absolute' },
}));
