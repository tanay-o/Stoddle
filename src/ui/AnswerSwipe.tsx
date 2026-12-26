// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A card that answers with a swipe (F28): right for yes, left for no. What the swipe will do shows
 * behind the card, with a small knock where letting go counts. The card's own buttons do the same,
 * so nothing needs the gesture. When an answer fails, the card comes back.
 */
import React, { useRef } from 'react';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from './haptics';
import { CheckIcon, CrossIcon } from './icons';
import { makeStyles, radius, sizes, spacing, useColors } from './theme';

/** Past this many points, letting go answers. */
export const ANSWER_AT = 96;

export function AnswerSwipe({
  yes,
  no,
  disabled,
  onAnswer,
  children,
}: {
  yes: string;
  no: string;
  disabled: boolean;
  onAnswer: (yes: boolean) => Promise<void>;
  children: ReactNode;
}) {
  const styles = useStyles();
  const card = useRef<SwipeableMethods>(null);
  return (
    <ReanimatedSwipeable
      ref={card}
      enabled={!disabled}
      friction={1}
      leftThreshold={ANSWER_AT}
      rightThreshold={ANSWER_AT}
      overshootLeft={false}
      overshootRight={false}
      containerStyle={styles.clip}
      renderLeftActions={(_, x) => <Behind yes label={yes} x={x} />}
      renderRightActions={(_, x) => <Behind yes={false} label={no} x={x} />}
      onSwipeableWillOpen={direction => {
        // Answered, it is gone from the page; anything still here comes back.
        const back = () => card.current?.close();
        onAnswer(direction === 'right').then(back, back);
      }}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

function Behind({
  yes,
  label,
  x,
}: {
  yes: boolean;
  label: string;
  x: SharedValue<number>;
}) {
  const styles = useStyles();
  const colors = useColors();
  const ink = yes ? colors.onAccent : colors.ink;
  const Mark = yes ? CheckIcon : CrossIcon;
  useAnimatedReaction(
    () => (yes ? x.value : -x.value) >= ANSWER_AT,
    (past, before) => {
      if (past && before === false) scheduleOnRN(haptics.swipe);
    },
  );
  // Both sides are as wide as the card and lie over each other: only the one swiped to shows.
  const shown = useAnimatedStyle(() => ({
    opacity: (yes ? x.value : -x.value) > 0 ? 1 : 0,
  }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.behind, yes ? styles.yes : styles.no, shown]}
    >
      <Mark color={ink} size={sizes.rowIcon} />
      <Text style={[styles.label, { color: ink }]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  clip: { borderRadius: radius.md },
  // As wide as the card, so an answered card leaves the screen.
  behind: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.card,
  },
  yes: { flexDirection: 'row', backgroundColor: colors.buckram },
  no: { flexDirection: 'row-reverse', backgroundColor: colors.rule },
  label: { ...type.headline },
}));
