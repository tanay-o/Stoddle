// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A sheet that grows out of the place you tapped (a book gem): it scales and moves up from that
 * spot into its place over the warm dim, and goes back into it when dismissed. With Reduce Motion
 * it only fades.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import type { Rect } from '../domain/coverFlight';
import { motionTiming } from './motion';
import { makeStyles, radius, sizes, spacing } from './theme';

export function GrowSheet({
  visible,
  from,
  title,
  done = false,
  onClose,
  onClosed,
  children,
}: {
  visible: boolean;
  /** Where it grows from, in the window; null grows from the bottom middle. */
  from: Rect | null;
  title: string;
  /** A Done button at the right of the title, for a sheet you change things in. */
  done?: boolean;
  onClose: () => void;
  /** Runs after the closing animation finishes and the Modal unmounts. */
  onClosed?: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const open = useSharedValue(0);
  const [shown, setShown] = useState(visible);
  const wasShown = useRef(visible);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;

  useEffect(() => {
    if (shown) {
      wasShown.current = true;
    } else if (wasShown.current && !visible) {
      wasShown.current = false;
      onClosedRef.current?.();
    }
  }, [shown, visible]);

  useEffect(() => {
    if (visible) {
      setShown(true);
      open.value = withTiming(
        1,
        motionTiming('emphasized', 'out', reduceMotion),
      );
    } else if (shown) {
      open.value = withTiming(
        0,
        motionTiming('emphasized', 'in', reduceMotion),
        done => {
          if (done) scheduleOnRN(setShown, false);
        },
      );
    }
    // `shown` only gates the way out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduceMotion]);

  const sheetWidth = width;
  const sheetHeight = height * 0.72;
  const sheetTop = height - sheetHeight;
  const origin = from ?? {
    x: width / 2 - 20,
    y: height - insets.bottom - 40,
    width: 40,
    height: 40,
  };

  const dimStyle = useAnimatedStyle(() => ({ opacity: open.value }));
  const sheetStyle = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: open.value };
    const p = open.value;
    const startScale = origin.width / sheetWidth;
    const dx = origin.x + origin.width / 2 - width / 2;
    const dy = origin.y + origin.height / 2 - (sheetTop + sheetHeight / 2);
    return {
      opacity: Math.min(1, p * 3),
      transform: [
        { translateX: dx * (1 - p) },
        { translateY: dy * (1 - p) },
        { scale: startScale + (1 - startScale) * p },
      ],
    };
  });

  if (!shown) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dimStyle]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel={`Close ${title.toLowerCase()}`}
          accessibilityRole="button"
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          { top: sheetTop, height: sheetHeight, paddingBottom: insets.bottom },
          sheetStyle,
        ]}
      >
        <View style={styles.grabber} />
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {done && (
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.done}
          >
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        )}
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type) => ({
  dim: { backgroundColor: colors.dim },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.rule,
    marginTop: spacing.sm,
  },
  title: {
    ...type.headline,
    color: colors.ink,
    textAlign: 'center',
    paddingVertical: spacing.sm,
  },
  // Over the title's line, clear of the grabber.
  done: {
    position: 'absolute',
    top: spacing.sm,
    right: 0,
    minHeight: sizes.minTap,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  doneText: { ...type.headline, color: colors.buckram },
  content: { padding: spacing.md, gap: spacing.lg },
}));
