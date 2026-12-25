// SPDX-License-Identifier: AGPL-3.0-or-later
/** The bar of Your copy and the pages it opens (1.2): Back, the title, and one thing to do. */
import React, { useContext } from 'react';
import { Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { BackButton } from '../../ui/BackButton';
import { makeStyles, sizes, spacing } from '../../ui/theme';

export function CopyBar({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  /** On the right. */
  children?: ReactNode;
}) {
  const styles = useStyles();
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <View style={styles.row}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {title}
        </Text>
        <BackButton onPress={onBack} />
        <View style={styles.space} />
        {children}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  bar: { backgroundColor: colors.paper, paddingHorizontal: spacing.md },
  row: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Centred across the whole bar; Back sits over it on the left.
  title: {
    ...type.navTitle,
    color: colors.ink,
    position: 'absolute',
    left: sizes.minTap + spacing.md,
    right: sizes.minTap + spacing.md,
    textAlign: 'center',
  },
  space: { flex: 1 },
}));
