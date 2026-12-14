// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Five stars in gilt, with half stars. Tap a star for it whole, and again for half. Read-only when
 * `onChange` is left out.
 */
import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg';

import { tapStar } from '../domain/library';
import { haptics } from './haptics';
import { makeStyles, useColors } from './theme';

const STAR =
  'M12 3.2l2.7 5.5 6 .9-4.35 4.25 1.03 6-5.38-2.83-5.38 2.83 1.03-6L3.3 9.6l6-.9z';

function Star({
  fill,
  size,
  id,
}: {
  /** 0, 0.5 or 1. */
  fill: number;
  size: number;
  id: string;
}) {
  const colors = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <ClipPath id={id}>
          <Rect x={0} y={0} width={24 * fill} height={24} />
        </ClipPath>
      </Defs>
      {fill > 0 && (
        <Path d={STAR} fill={colors.gilt} clipPath={`url(#${id})`} />
      )}
      <Path
        d={STAR}
        fill="none"
        stroke={colors.gilt}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const STARS = [1, 2, 3, 4, 5];

export function StarRating({
  value,
  onChange,
  size = 36,
}: {
  value: number | null;
  onChange?: (value: number | null) => void;
  size?: number;
}) {
  const styles = useStyles();
  const rating = value ?? 0;
  const label =
    value === null ? 'No rating' : `${value} ${value === 1 ? 'star' : 'stars'}`;
  const stars = STARS.map(star => (
    <Star
      key={star}
      id={`star-${size}-${star}`}
      size={size}
      fill={rating >= star ? 1 : rating >= star - 0.5 ? 0.5 : 0}
    />
  ));
  if (!onChange)
    return (
      <View
        style={styles.row}
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
      >
        {stars}
      </View>
    );
  const step = (by: number) =>
    onChange(Math.min(5, Math.max(0, rating + by)) || null);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Rating"
      accessibilityValue={{ text: label }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event =>
        step(event.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)
      }
    >
      {STARS.map((star, index) => (
        <Pressable
          key={star}
          testID={`star-${star}`}
          hitSlop={4}
          onPress={() => {
            haptics.tick();
            onChange(tapStar(value, star));
          }}
        >
          {stars[index]}
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: 6, alignItems: 'center' },
}));
