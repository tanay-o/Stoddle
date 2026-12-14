// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What every Bloom page shares: the sky over the whole screen, its own way back at the top, and
 * room under the content for the dial.
 */
import React, { useContext } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { BackButton } from '../../../ui/BackButton';
import { BloomSky } from '../../../ui/BloomSky';
import { useDialInset } from '../../../ui/dialInset';
import { makeStyles, radius, spacing } from '../../../ui/theme';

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
    <View style={styles.page}>
      <BloomSky />
      <View style={[styles.bar, { paddingTop: top }]}>
        <View style={styles.back}>
          <BackButton onPress={onBack} />
        </View>
      </View>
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
  bar: { flexDirection: 'row', paddingHorizontal: spacing.md },
  back: {
    backgroundColor: colors.bubble,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
  },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
}));
