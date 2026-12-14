// SPDX-License-Identifier: AGPL-3.0-or-later
/** "Owned" (0.11.0): a small gilt-outlined tag on a book you own a copy of. */
import React from 'react';
import { Text, View } from 'react-native';

import { makeStyles, radius, spacing } from './theme';

export function OwnedBadge() {
  const styles = useStyles();
  return (
    <View style={styles.tag} accessibilityLabel="Owned" accessible>
      <Text style={styles.text}>Owned</Text>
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
