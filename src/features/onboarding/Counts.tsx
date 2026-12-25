// SPDX-License-Identifier: AGPL-3.0-or-later
/** What a file holds, as large numbers in a row (1.2). None at zero. */
import React from 'react';
import { Text, View } from 'react-native';

import { makeStyles, spacing } from '../../ui/theme';

export function Counts({ of }: { of: readonly [number, string][] }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {of
        .filter(([count]) => count > 0)
        .map(([count, name]) => (
          <View key={name} style={styles.each} accessible>
            <Text style={styles.number} allowFontScaling={false}>
              {count}
            </Text>
            <Text style={styles.name}>{name}</Text>
          </View>
        ))}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: spacing.lg,
    rowGap: spacing.md,
    marginTop: spacing.lg,
  },
  each: { alignItems: 'center', minWidth: 84 },
  number: { ...type.goalResult, color: colors.buckram },
  name: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
