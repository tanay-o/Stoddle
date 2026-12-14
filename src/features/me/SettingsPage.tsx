// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { ReactNode } from 'react';

import { PageScroll } from '../../ui/PageScroll';
import { useDialInset } from '../../ui/dialInset';
import { makeStyles, spacing } from '../../ui/theme';

/** The frame every Settings page scrolls in. */
export function SettingsPage({ children }: { children: ReactNode }) {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
}));
