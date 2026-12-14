// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text, View } from 'react-native';

import type { BindingName } from '../domain/bindings';
import { BindingFill } from './BindingFill';
import { bindings, coverShadow, makeStyles, radius } from './theme';

/** A meetup's day on its circle's binding: the day number in gilt, in the book font, the month below. */
export function DateTile({
  at,
  binding,
}: {
  /** Epoch milliseconds, shown in the phone's own time zone. */
  at: number;
  binding: BindingName;
}) {
  const styles = useStyles();
  const date = new Date(at);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.shadow, { backgroundColor: bindings[binding].light }]}
    >
      <View style={styles.tile}>
        <BindingFill binding={binding} />
        <Text style={styles.day}>{date.getDate()}</Text>
        <Text style={styles.month}>
          {date.toLocaleDateString(undefined, { month: 'short' })}
        </Text>
      </View>
    </View>
  );
}

const WIDTH = 48;
const HEIGHT = 52;

const useStyles = makeStyles((colors, type) => ({
  shadow: {
    ...coverShadow,
    width: WIDTH,
    height: HEIGHT,
    borderRadius: radius.sm,
  },
  tile: {
    width: WIDTH,
    height: HEIGHT,
    borderRadius: radius.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: { ...type.tileDay, color: colors.giltBright },
  month: { ...type.caption, lineHeight: 14, color: colors.onBinding },
}));
