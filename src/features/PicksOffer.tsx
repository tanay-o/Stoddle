// SPDX-License-Identifier: AGPL-3.0-or-later
/** The Stoddle picks' own picture (1.2): three books drawn for Stoddle, so nothing is downloaded. */
import React from 'react';
import { Image, Text, View } from 'react-native';

import { Button } from '../ui/Button';
import { makeStyles, radius, spacing } from '../ui/theme';

const TRIO = { width: 328, height: 200 };

export function PicksTrio() {
  return (
    <Image
      testID="picks-trio"
      source={require('../ui/assets/picks-trio.png')}
      style={trio}
      resizeMode="contain"
      accessibilityElementsHidden
      importantForAccessibility="no"
      accessibilityIgnoresInvertColors
    />
  );
}
const trio = {
  width: '100%',
  maxWidth: TRIO.width,
  height: TRIO.height,
  alignSelf: 'center',
} as const;

/** The offer at the top of an empty Shelf. */
export function PicksOffer({ onAdd }: { onAdd: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <PicksTrio />
      <Text style={styles.title} accessibilityRole="header">
        Start with books picked for you
      </Text>
      <Text style={styles.text}>
        Chosen from the genres you like, each with a line from it inside. You
        choose where they go.
      </Text>
      <Button title="Add Stoddle picks" onPress={onAdd} />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: { ...type.headline2, color: colors.ink, textAlign: 'center' },
  text: {
    ...type.body,
    color: colors.faded,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
}));
