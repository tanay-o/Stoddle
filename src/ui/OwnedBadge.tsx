// SPDX-License-Identifier: AGPL-3.0-or-later
/** "Owned" (0.11.0), or whose copy it is (1.2): a small gilt-outlined tag on a book. */
import React from 'react';
import { Text, View } from 'react-native';

import { makeStyles, radius, spacing } from './theme';

export function OwnedBadge({ label = 'Owned' }: { label?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.tag} accessibilityLabel={label} accessible>
      <Text style={styles.text} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  tag: {
    alignSelf: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.gilt,
  },
  text: { ...type.caption, color: colors.gilt },
}));
