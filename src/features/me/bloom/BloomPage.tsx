// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What every Bloom page shares: the sky over the whole screen, its own way back at the top, and
 * room under the content for the dial.
 */
import React, { useContext } from 'react';
import type { ReactNode } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { EdgeBack } from '../../../ui/EdgeSwipe';
import { BackBar } from '../../../ui/BackButton';
import { BloomSky } from '../../../ui/BloomSky';
import { useDialInset } from '../../../ui/dialInset';
import { makeStyles, spacing } from '../../../ui/theme';

export function BloomPage({
  onBack,
  over = false,
  children,
}: {
  onBack: () => void;
  /** It opened over a book, where the stack has no swipe back. */
  over?: boolean;
  children: ReactNode;
}) {
  const styles = useBloomPageStyles();
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <EdgeBack
      style={styles.page}
      testID="bloom-page"
      onBack={onBack}
      // Pushed in Me, it has the stack's own swipe.
      disabled={!over}
      onAccessibilityEscape={onBack}
    >
      <BloomSky />
      <BackBar top={top} onPress={onBack} />
      {children}
    </EdgeBack>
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
