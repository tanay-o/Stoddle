// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What every Bloom page shares: the sky over the whole screen, its own way back at the top, and
 * room under the content for the dial.
 */
import React, { useContext } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { BackBar } from '../../../ui/BackButton';
import { BloomSky } from '../../../ui/BloomSky';
import { useDialInset } from '../../../ui/dialInset';
import { makeStyles, spacing } from '../../../ui/theme';

export function BloomPage({
  onBack,
  children,
}: {
  onBack: () => void;
  children: ReactNode;
}) {
  const styles = useBloomPageStyles();
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <View
      style={styles.page}
      testID="bloom-page"
      onAccessibilityEscape={onBack}
    >
      <BloomSky />
      <BackBar top={top} onPress={onBack} />
      {children}
    </View>
  );
}

/** The padding under a page's content, so its end scrolls clear of the dial. */
export function useBloomPadding() {
  return { paddingBottom: useDialInset() };
}

export const useBloomPageStyles = makeStyles(colors => ({
  page: { flex: 1, backgroundColor: colors.paper },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
}));
