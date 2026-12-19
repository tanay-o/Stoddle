// SPDX-License-Identifier: AGPL-3.0-or-later
/** A shelf's heading on Log: its name, then how many books it holds in a quieter colour. */
import React from 'react';
import { Text } from 'react-native';

import { makeStyles, spacing } from '../../ui/theme';

export function ShelfHeading({
  title,
  count,
}: {
  title: string;
  count?: number;
}) {
  const styles = useStyles();
  return (
    <Text style={styles.heading} accessibilityRole="header" numberOfLines={1}>
      {title}
      {count === undefined ? null : (
        <Text style={styles.count}>{` · ${count}`}</Text>
      )}
    </Text>
  );
}

const useStyles = makeStyles((colors, type) => ({
  heading: {
    ...type.heading,
    color: colors.ink,
    paddingHorizontal: spacing.md,
  },
  count: { color: colors.faded },
}));
