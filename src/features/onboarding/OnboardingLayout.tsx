// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import type { ReactNode } from 'react';

import { BackBar } from '../../ui/BackButton';
import { Screen } from '../../ui/Screen';
import { spacing } from '../../ui/theme';

interface Props {
  children: ReactNode;
  /** The buttons, pinned to the bottom and lifted above the keyboard. */
  footer: ReactNode;
  /** Centre the content vertically, for short screens like Welcome. */
  centered?: boolean;
  /** Pinned above the scrolling content, such as the progress line. */
  top?: ReactNode;
  /** The Back arrow above everything; left out where there is nothing to go back to. */
  onBack?: () => void;
  /** Back waits, such as while a restore runs. */
  backDisabled?: boolean;
}

/** A full-screen step with its buttons at the bottom, inside the safe area on both platforms. */
export function OnboardingLayout({
  children,
  footer,
  centered,
  top,
  onBack,
  backDisabled,
}: Props) {
  return (
    <Screen>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        {onBack && <BackBar onPress={onBack} disabled={backDisabled} />}
        {top}
        {/* Clipped, so a scrolled step slides under the progress line instead of over it. */}
        <View style={styles.clip}>
          <ScrollView
            contentContainerStyle={[
              styles.content,
              centered && styles.centered,
            ]}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            {children}
          </ScrollView>
        </View>
        <View style={styles.footer}>{footer}</View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  clip: { flex: 1, overflow: 'hidden' },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.md,
  },
  centered: { justifyContent: 'center', alignItems: 'center' },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
});
