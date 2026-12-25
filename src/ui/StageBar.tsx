// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A bar to slide between a few named stages (1.2, a copy's Condition): a stop for each, the name of
 * the one it is on above it, and the first and last names at its ends. A slide or a tap goes to the
 * nearest stop. The choice is given once, when the finger lifts.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { stageAt } from '../domain/stages';
import { haptics } from './haptics';
import { motionTiming } from './motion';
import { makeStyles, radius, sizes, spacing, stageThumb } from './theme';

const THUMB = 28;
const STOP = 10;
const LINE = 4;

export function StageBar({
  label,
  stages,
  value,
  onChange,
}: {
  label: string;
  /** The names, first to last. */
  stages: readonly string[];
  /** The stage it is on, or null before one is chosen. */
  value: number | null;
  onChange: (stage: number) => void;
}) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const last = stages.length - 1;
  const [width, setWidth] = useState(0);
  /** Where the finger has it; null when it isn't being slid. */
  const [held, setHeld] = useState<number | null>(null);
  const on = held ?? value;
  /** From the screen's edge to the bar's: a finger that slides off the bar still counts. */
  const edge = useRef(0);

  const at = useSharedValue(value ?? 0);
  useEffect(() => {
    if (on !== null)
      at.value = withTiming(on, motionTiming('quick', 'out', reduced));
  }, [on, at, reduced]);
  const step = last > 0 ? width / last : 0;
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: at.value * step }],
  }));
  const filled = useAnimatedStyle(() => ({ width: at.value * step }));

  function hold(x: number) {
    const next = stageAt(x - THUMB / 2, width, stages.length);
    if (next !== held) haptics.tick();
    setHeld(next);
    return next;
  }
  function choose(next: number) {
    if (next !== value) onChange(next);
  }
  const slid = (e: GestureResponderEvent) =>
    hold(e.nativeEvent.pageX - edge.current);

  return (
    <View style={styles.bar}>
      <Text style={[styles.name, on === null && styles.none]}>
        {on === null ? 'Slide to choose' : stages[on]}
      </Text>
      <View
        testID="stage-bar"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: on === null ? 'Not set' : stages[on] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => {
          const by = e.nativeEvent.actionName === 'increment' ? 1 : -1;
          choose(value === null ? 0 : Math.max(0, Math.min(last, value + by)));
        }}
        style={styles.touch}
        onLayout={e =>
          setWidth(Math.max(0, e.nativeEvent.layout.width - THUMB))
        }
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        // The list it is in doesn't take a slide over.
        onResponderTerminationRequest={() => false}
        onResponderGrant={e => {
          edge.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
          hold(e.nativeEvent.locationX);
        }}
        onResponderMove={slid}
        onResponderRelease={e => {
          choose(slid(e));
          setHeld(null);
        }}
        onResponderTerminate={() => setHeld(null)}
      >
        {/* The bar itself is what is touched, so a place on it is always from its own edge. */}
        <View pointerEvents="none" style={styles.track}>
          <View style={styles.line} />
          {on === null ? null : (
            <Animated.View style={[styles.line, styles.filled, filled]} />
          )}
          {stages.map((name, i) => (
            <View
              key={name}
              style={[
                styles.stop,
                { left: i * step - STOP / 2 },
                on !== null && i <= on && styles.filled,
              ]}
            />
          ))}
          {on === null ? null : (
            <Animated.View testID="stage-thumb" style={[styles.thumb, thumb]} />
          )}
        </View>
      </View>
      <View
        style={styles.ends}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text style={styles.end}>{stages[0]}</Text>
        <Text style={[styles.end, styles.right]}>{stages[last]}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  bar: { paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  name: { ...type.headline, color: colors.ink, textAlign: 'center' },
  none: { ...type.body, color: colors.faded },
  touch: { height: sizes.minTap, justifyContent: 'center' },
  track: {
    height: THUMB,
    marginHorizontal: THUMB / 2,
    justifyContent: 'center',
  },
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: LINE,
    borderRadius: LINE / 2,
    backgroundColor: colors.rule,
  },
  filled: { right: undefined, backgroundColor: colors.buckram },
  stop: {
    position: 'absolute',
    width: STOP,
    height: STOP,
    borderRadius: STOP / 2,
    backgroundColor: colors.rule,
  },
  thumb: {
    position: 'absolute',
    left: -THUMB / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: radius.capsule,
    ...stageThumb,
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  end: { ...type.subhead, color: colors.faded, flexShrink: 1 },
  right: { textAlign: 'right' },
}));
