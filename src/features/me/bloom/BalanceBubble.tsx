// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The balance in its round bubble. The number counts up from what it last showed (from 0 as the
 * page opens); a smaller balance, and Reduce Motion, show at once.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { COUNT_UP_MS, countUp } from '../../../domain/countUp';
import { BloomIcon } from '../../../ui/icons';
import { makeStyles, spacing, tabular, useColors } from '../../../ui/theme';

const SIZE = 192;

export function BalanceBubble({ balance }: { balance: number }) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion ? balance : 0);
  const latest = useRef(shown);
  latest.current = shown;

  useEffect(() => {
    const from = latest.current;
    if (reduceMotion || balance <= from) {
      setShown(balance);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - start;
      setShown(from + countUp(balance - from, elapsed));
      if (elapsed >= COUNT_UP_MS) clearInterval(timer);
    }, 16);
    return () => clearInterval(timer);
  }, [balance, reduceMotion]);

  return (
    <View
      testID="bloom-balance"
      accessible
      accessibilityLabel={`${balance} Bloom`}
      style={styles.bubble}
    >
      <BloomIcon color={colors.bloom} size={36} />
      <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
        {shown}
      </Text>
      <Text style={styles.label}>Bloom</Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  bubble: {
    alignSelf: 'center',
    minWidth: SIZE,
    minHeight: SIZE,
    borderRadius: SIZE / 2,
    padding: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.bubble,
  },
  number: { ...type.display, ...tabular, color: colors.bloom },
  label: { ...type.subhead, color: colors.faded },
}));
