// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A shelf from Me's wheel, opened in place (0.11.0, at the user's request): its name and count,
 * then its books side by side in a row that scrolls sideways. Each open shelf stacks under the
 * one opened before it. Since 0.11.1 the wheel's fan turns into the row: its three covers leave
 * the fan where they lay and spread into their places, while the name and the other books fade in
 * just after; everything under it slides down to make room. It closes quickly. See all opens the
 * shelf in Log; × closes it here.
 */
import React, { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { Rect } from '../../domain/coverFlight';
import { FAN_COVERS, FAN_FOOT, fanPose } from '../../domain/shelfFan';
import { ease } from '../../ui/motion';
import { measureInWindow } from '../../ui/measure';

import type { BindingName } from '../../domain/bindings';
import { haptics } from '../../ui/haptics';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { DURATION } from '../../domain/motionValues';
import { MyCover } from '../MyCover';
import { useCoverBoxes } from '../useCoverBoxes';
import { holdBook } from '../holdBook';

/** A title has at least this, under a narrow book. */
const TITLE_ROOM = 64;

export interface ShelfBook {
  id: string;
  title: string;
  binding: BindingName;
  image?: string;
}

export function OpenShelf({
  title,
  books,
  onBook,
  onSeeAll,
  onClose,
  from = null,
}: {
  title: string;
  books: ShelfBook[];
  /** Where the wheel's fan was in the window when the shelf opened; its covers start there. */
  from?: Rect | null;
  onBook: (id: string) => void;
  onSeeAll: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const { boxes, tallest } = useCoverBoxes('title', books);
  const fly = from !== null && !reduceMotion;
  // The rest fades in after the fan's covers have set off.
  const after = fly
    ? FadeIn.duration(DURATION.standard).delay(DURATION.quick)
    : undefined;
  return (
    <Animated.View
      testID={`open-shelf-${title}`}
      entering={
        reduceMotion || fly ? undefined : FadeIn.duration(DURATION.standard)
      }
      exiting={reduceMotion ? undefined : FadeOut.duration(DURATION.quick)}
      layout={
        reduceMotion ? undefined : LinearTransition.duration(DURATION.standard)
      }
      style={styles.shelf}
    >
      <Animated.View entering={after} style={styles.head}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.count}>{books.length}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`See all of ${title}`}
          hitSlop={spacing.sm}
          onPress={onSeeAll}
        >
          <Text style={styles.link}>See all</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Close ${title}`}
          hitSlop={spacing.sm}
          onPress={() => {
            haptics.choose();
            onClose();
          }}
          style={styles.close}
        >
          <Text style={[styles.closeText, { color: colors.faded }]}>×</Text>
        </Pressable>
      </Animated.View>
      {books.length === 0 ? (
        <Animated.Text entering={after} style={styles.empty}>
          Nothing here yet.
        </Animated.Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
        >
          {books.map((b, i) => (
            <Pressable
              key={b.id}
              accessibilityRole="button"
              accessibilityLabel={b.title}
              onPress={() => onBook(b.id)}
              {...holdBook(b.id)}
              style={{
                ...styles.book,
                width: Math.max(TITLE_ROOM, boxes[i]!.width),
              }}
            >
              <View style={[styles.stand, { height: tallest }]}>
                {fly && i < FAN_COVERS ? (
                  <FromFan from={from} depth={i}>
                    <MyCover
                      bookId={b.id}
                      binding={b.binding}
                      size="title"
                      title={b.title}
                      image={b.image}
                    />
                  </FromFan>
                ) : (
                  <Animated.View entering={after}>
                    <MyCover
                      bookId={b.id}
                      binding={b.binding}
                      size="title"
                      title={b.title}
                      image={b.image}
                    />
                  </Animated.View>
                )}
              </View>
              <Animated.Text
                entering={after}
                style={styles.bookTitle}
                numberOfLines={2}
              >
                {b.title}
              </Animated.Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Animated.View>
  );
}

/**
 * One of the fan's covers on its way to its place in the row: it starts where it lay in the
 * wheel's fan, turned and tucked as the fan showed it, and settles straight in its slot.
 */
function FromFan({
  from,
  depth,
  children,
}: {
  from: Rect;
  depth: number;
  children: React.ReactNode;
}) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [start, setStart] = useState<{ dx: number; dy: number } | null>(null);
  const [ready, setReady] = useState(false);
  const progress = useSharedValue(0);
  useEffect(() => {
    let current = true;
    const frame = requestAnimationFrame(() => {
      measureInWindow(ref.current).then(to => {
        if (!current) return;
        if (to) {
          const pose = fanPose(depth);
          setStart({
            dx:
              from.x + from.width / 2 + pose.translateX - (to.x + to.width / 2),
            // The fan's covers stand on its foot.
            dy: from.y + from.height - FAN_FOOT - (to.y + to.height),
          });
        }
        setReady(true);
        progress.value = withTiming(1, {
          duration: DURATION.standard,
          easing: ease.out,
        });
      });
    });
    return () => {
      current = false;
      cancelAnimationFrame(frame);
    };
  }, [from, depth, progress]);
  const style = useAnimatedStyle(() => {
    if (!start) return { opacity: ready ? 1 : 0 };
    const pose = fanPose(depth);
    const left = 1 - progress.value;
    return {
      opacity: 1,
      transform: [
        { translateX: start.dx * left },
        { translateY: start.dy * left },
        { rotate: `${pose.rotate * left}deg` },
        { scale: 1 - (1 - pose.scale) * left },
      ],
    };
  });
  return (
    <Animated.View ref={ref} collapsable={false} style={style}>
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  shelf: {
    marginHorizontal: spacing.md,
    paddingVertical: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
    gap: spacing.sm,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.row,
  },
  title: { ...type.headline, color: colors.ink, flexShrink: 1 },
  count: { ...type.footnote, color: colors.faded, flex: 1 },
  link: { ...type.footnote, color: colors.buckram },
  close: { paddingHorizontal: spacing.xs },
  closeText: { ...type.title3 },
  empty: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.row,
  },
  row: { gap: spacing.row, paddingHorizontal: spacing.row },
  book: { gap: spacing.xs },
  /** The covers stand on one line, and the titles start on one. */
  stand: { justifyContent: 'flex-end', alignItems: 'flex-start' },
  bookTitle: { ...type.caption, color: colors.ink },
}));
