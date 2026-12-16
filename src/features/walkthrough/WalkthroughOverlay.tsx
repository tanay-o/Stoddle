// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The walkthrough showing now: the screen dims with the theme's warm `dim`, a soft hole stays
 * clear round the step's target, and a card on the other half of the screen explains it. Mounted
 * once, over the dial, in MainTabs.
 */
import React, { useEffect, useReducer, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Mask, Rect as SvgRect } from 'react-native-svg';

import { walkthroughById } from '../../domain/walkthroughs';
import type { WalkthroughStep } from '../../domain/walkthroughs';
import { useWalkthroughs } from '../../stores/walkthroughs';
import { Button } from '../../ui/Button';
import { duration, motionTiming } from '../../ui/motion';
import {
  coverShadow,
  makeStyles,
  radius,
  spacing,
  useColors,
} from '../../ui/theme';
import {
  CARD_MAX_SHARE,
  TAIL_SIZE,
  cardPlace,
  cardWidth,
  clipHole,
} from './cardPlace';
import { TARGET_WAIT_MS, useWalkthroughTargets } from './targets';
import type { Rect, TargetRegistry } from './targets';

const AnimatedRect = Animated.createAnimatedComponent(SvgRect);

/** After this long a step's screen has finished its transition (TAB_FADE, a push, Log reading). */
const SETTLE_MS = duration.standard + 100;

function targetIds(step: WalkthroughStep): string[] {
  if (step.target === null) return [];
  return Array.isArray(step.target) ? step.target : [step.target];
}

/** The box round every registered target of the step, or null while none is. */
function holeOf(registry: TargetRegistry, ids: string[]): Rect | null {
  const rects = ids.flatMap(id => {
    const rect = registry.rects.get(id);
    return rect ? [rect] : [];
  });
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map(r => r.x));
  const top = Math.min(...rects.map(r => r.y));
  const right = Math.max(...rects.map(r => r.x + r.width));
  const bottom = Math.max(...rects.map(r => r.y + r.height));
  return {
    x: left - spacing.sm,
    y: top - spacing.sm,
    width: right - left + 2 * spacing.sm,
    height: bottom - top + 2 * spacing.sm,
  };
}

/** The dim with its hole, gliding from one target to the next. */
function Dim({
  hole,
  width,
  height,
}: {
  hole: Rect | null;
  width: number;
  height: number;
}) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const x = useSharedValue(hole?.x ?? 0);
  const y = useSharedValue(hole?.y ?? 0);
  const w = useSharedValue(hole?.width ?? 0);
  const h = useSharedValue(hole?.height ?? 0);
  useEffect(() => {
    const target = hole ?? { x: width / 2, y: height / 2, width: 0, height: 0 };
    const timing = motionTiming('emphasized', 'inOut', reduced);
    if (reduced) {
      x.value = target.x;
      y.value = target.y;
      w.value = target.width;
      h.value = target.height;
      return;
    }
    x.value = withTiming(target.x, timing);
    y.value = withTiming(target.y, timing);
    w.value = withTiming(target.width, timing);
    h.value = withTiming(target.height, timing);
  }, [hole, width, height, reduced, x, y, w, h]);
  const holeProps = useAnimatedProps(() => ({
    x: x.value,
    y: y.value,
    width: w.value,
    height: h.value,
  }));
  return (
    <Animated.View
      testID="walkthrough-dim"
      style={StyleSheet.absoluteFill}
      entering={FadeIn.duration(duration.standard)}
      pointerEvents="none"
    >
      <Svg width={width} height={height}>
        <Defs>
          <Mask id="walkthrough-mask" x={0} y={0} width={width} height={height}>
            <SvgRect x={0} y={0} width={width} height={height} fill="white" />
            {hole && (
              <AnimatedRect
                animatedProps={holeProps}
                rx={radius.lg}
                ry={radius.lg}
                fill="black"
              />
            )}
          </Mask>
        </Defs>
        <SvgRect
          x={0}
          y={0}
          width={width}
          height={height}
          fill={colors.dim}
          mask="url(#walkthrough-mask)"
        />
      </Svg>
      {hole && (
        <View
          testID="walkthrough-hole"
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[
            styles.hole,
            {
              left: hole.x,
              top: hole.y,
              width: hole.width,
              height: hole.height,
            },
          ]}
        />
      )}
    </Animated.View>
  );
}

export function WalkthroughOverlay() {
  const active = useWalkthroughs(state => state.active);
  const step = useWalkthroughs(state => state.step);
  if (active === null) return null;
  const walkthrough = walkthroughById(active);
  const current = walkthrough.steps[step];
  if (!current) return null;
  return (
    <Showing
      key={`${active}:${step}`}
      step={current}
      index={step}
      count={walkthrough.steps.length}
    />
  );
}

function Showing({
  step,
  index,
  count,
}: {
  step: WalkthroughStep;
  index: number;
  count: number;
}) {
  const registry = useWalkthroughTargets();
  const styles = useStyles();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const replaying = useWalkthroughs(state => state.replaying);
  const [, changed] = useReducer((n: number) => n + 1, 0);
  const [gaveUp, setGaveUp] = useState(false);
  // The card as drawn turned out to reach past the window (Larger Text, say): centre it instead.
  const [outside, setOutside] = useState(false);
  const ids = targetIds(step);
  const idsKey = ids.join(',');
  const target = holeOf(registry, ids);
  const waiting = ids.length > 0 && target === null;
  // Only the part on screen: a target measured off screen gets no hole and a centred card.
  const hole = clipHole(target, window);

  useEffect(() => registry.subscribe(changed), [registry]);

  // Targets on screens are measured again: a list may have scrolled since its layout.
  // Again once the screen has settled: a target measured while its screen was still sliding or
  // fading in (a pushed Book, Log reading rising) has moved since.
  useEffect(() => {
    const measure = () => {
      for (const id of idsKey.split(',')) registry.measurers.get(id)?.();
    };
    measure();
    const timer = setTimeout(measure, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [registry, idsKey]);

  // A target that never shows: an optional step is dropped, any other centres its card.
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => {
      if (step.optional)
        useWalkthroughs
          .getState()
          .next()
          .catch(() => {});
      else setGaveUp(true);
    }, TARGET_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting, step.optional]);

  // The tabs step opens the dial's fan, which brings its own dim, and closes it after.
  useEffect(() => {
    if (!step.fan) return undefined;
    registry.fan?.(true);
    return () => registry.fan?.(false);
  }, [registry, step.fan]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      useWalkthroughs
        .getState()
        .skip()
        .catch(() => {});
      return true;
    });
    return () => sub.remove();
  }, []);

  const ready = !waiting || gaveUp;
  useEffect(() => {
    if (ready)
      AccessibilityInfo.announceForAccessibility(`${step.title}. ${step.text}`);
  }, [ready, step.title, step.text]);

  if (!ready) return null;

  const last = index === count - 1;
  const place = outside ? null : cardPlace(hole, window, insets);
  const width = place?.width ?? cardWidth(window.width);
  const { next, skip, stopAll } = useWalkthroughs.getState();
  const run = (action: () => Promise<void>) => () => {
    action().catch(() => {});
  };
  // The quiet way out: Skip on every card but the last, No more tips on the last unless replaying.
  const quiet = !last
    ? { title: 'Skip', action: skip }
    : replaying
    ? null
    : { title: 'No more tips', action: stopAll };

  const card = (
    <Animated.View
      testID="walkthrough-card"
      accessibilityViewIsModal
      entering={FadeIn.duration(duration.standard)}
      onLayout={
        place
          ? event => {
              const { x, y, width: w, height: h } = event.nativeEvent.layout;
              if (
                x < 0 ||
                y < 0 ||
                x + w > window.width + 0.5 ||
                y + h > window.height + 0.5
              )
                setOutside(true);
            }
          : undefined
      }
      style={[
        styles.card,
        { width },
        place
          ? {
              ...placedStyle,
              left: place.left,
              top: place.top,
              bottom: place.bottom,
              maxHeight: place.maxHeight,
            }
          : { maxHeight: window.height * CARD_MAX_SHARE },
      ]}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        bounces={false}
      >
        <Text style={styles.count}>{`${index + 1} of ${count}`}</Text>
        <Text style={styles.title} accessibilityRole="header">
          {step.title}
        </Text>
        <Text style={styles.text}>{step.text}</Text>
        <View style={styles.row}>
          {quiet && (
            <View style={styles.button}>
              <Button
                title={quiet.title}
                variant="plain"
                compact
                onPress={run(quiet.action)}
              />
            </View>
          )}
          <View style={styles.button}>
            <Button
              title={last ? 'Done' : 'Next'}
              compact
              onPress={run(next)}
            />
          </View>
        </View>
      </ScrollView>
    </Animated.View>
  );

  // The tail: a small turned square of the card's leaf, half past the edge that faces the hole.
  const tail = place && (
    <Animated.View
      testID="walkthrough-tail"
      entering={FadeIn.duration(duration.standard)}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.tail,
        { left: place.left + place.tailX - TAIL_SIZE / 2 },
        place.side === 'below'
          ? { top: (place.top ?? 0) - TAIL_SIZE / 2 + 2 }
          : { bottom: (place.bottom ?? 0) - TAIL_SIZE / 2 + 2 },
      ]}
    />
  );

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.layer]}
      pointerEvents="box-none"
    >
      {/* A tap outside the card does nothing while a walkthrough shows. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {}}
        accessible={false}
        importantForAccessibility="no"
      />
      {!step.fan && (
        <Dim hole={hole} width={window.width} height={window.height} />
      )}
      {place ? (
        <>
          {card}
          {tail}
        </>
      ) : (
        <View style={styles.centre} pointerEvents="box-none">
          {card}
        </View>
      )}
    </View>
  );
}

const placedStyle = { position: 'absolute' } as const;

const styles = StyleSheet.create({
  hole: { position: 'absolute', borderRadius: radius.lg },
});

const useStyles = makeStyles((colors, type) => ({
  layer: { zIndex: 100, elevation: 100 },
  centre: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.lg,
    ...coverShadow,
  },
  scroll: { flexGrow: 0 },
  content: { padding: spacing.card, gap: spacing.sm },
  title: { ...type.headline, color: colors.ink },
  text: { ...type.body, color: colors.ink },
  row: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    gap: spacing.row,
  },
  button: { flex: 1 },
  count: { ...type.footnote, color: colors.faded },
  tail: {
    position: 'absolute',
    width: TAIL_SIZE,
    height: TAIL_SIZE,
    borderRadius: radius.xs + 1,
    backgroundColor: colors.leaf,
    transform: [{ rotate: '45deg' }],
  },
}));
