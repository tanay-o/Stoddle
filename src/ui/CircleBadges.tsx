// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The circles a book counts in, as a row of small round badges: each wears its circle's cloth
 * and its monogram. Tapping one opens the circle.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import type { PaintingPlace } from '../domain/paintingPlace';
import type { BindingName } from '../domain/bindings';
import { monogram } from '../domain/monogram';
import { BindingFill } from './BindingFill';
import { makeStyles, spacing } from './theme';

export interface BadgeCircle {
  id: string;
  name: string;
  binding: BindingName;
  /** The bundled painting the circle wears, by number (0.11.0). */
  background?: number | null;
  /** Where that painting sits in each view (0.11.1). */
  backgroundPlace?: PaintingPlace;
}

/** The badge's size, in points; its tap area is grown to the comfortable minimum. */
const BADGE = 28;

export function CircleBadges({
  circles,
  onOpen,
}: {
  circles: BadgeCircle[];
  onOpen?: (id: string) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {circles.map(circle => (
        <Pressable
          key={circle.id}
          accessibilityRole={onOpen ? 'button' : 'image'}
          accessibilityLabel={circle.name}
          accessibilityHint={onOpen ? 'Opens the circle' : undefined}
          disabled={!onOpen}
          onPress={() => onOpen?.(circle.id)}
          hitSlop={8}
          style={({ pressed }) => [styles.badge, pressed && styles.pressed]}
        >
          <BindingFill binding={circle.binding} />
          <Text style={styles.mark} allowFontScaling={false}>
            {monogram(circle.name)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.gilt,
  },
  pressed: { opacity: 0.6 },
  mark: { ...type.caption, fontWeight: '600', color: colors.onBinding },
}));
