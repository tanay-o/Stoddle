// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One page of setup (1.2, user-approved pictures 2026-12-26), laid out as the goals questions are:
 * Back, a short question at the top, one thing in the middle, the row of steps, and Next. What is
 * in the middle scrolls when it is taller than its room, as with large text. Going on, back and past
 * a step are each felt, and only here (user's request 2026-12-27).
 */
import React, { useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SetupPage as Page } from '../../domain/setupFlow';
import { BackBar } from '../../ui/BackButton';
import { Button } from '../../ui/Button';
import { dialBottom } from '../../ui/dialInset';
import { haptics } from '../../ui/haptics';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { SetupSteps } from './SetupSteps';

interface Props {
  title: string;
  /** One quiet line under it. */
  line?: string | null;
  /** Lights this page's step; left out, there is no row of them. */
  page?: Page;
  onBack?: () => void;
  backDisabled?: boolean;
  next?: string;
  onNext?: () => void;
  nextDisabled?: boolean;
  /** A tinted Next, where going on means leaving something out. */
  quiet?: boolean;
  busy?: boolean;
  /** The quiet words under Next. */
  skip?: string;
  /** The words under Next in the accent, where nothing filled is over them. */
  strongSkip?: boolean;
  onSkip?: () => void;
  /** In place of Next. */
  action?: ReactNode;
  /** What went wrong, or what is happening, over Next. */
  note?: string | null;
  /** The middle fills its room and scrolls nothing: a camera, or a 3D book. */
  fill?: boolean;
  /** The keyboard is up for the picture: Next stands right on it, without the steps. */
  typing?: boolean;
  children?: ReactNode;
}

/** `run` with its haptic first. */
const felt = (feel: () => void, run: () => void) => () => {
  feel();
  run();
};

export function SetupPage({
  title,
  line,
  page,
  onBack,
  backDisabled,
  next = 'Next',
  onNext,
  nextDisabled,
  quiet,
  busy,
  skip,
  strongSkip,
  onSkip,
  action,
  note,
  fill = false,
  typing = false,
  children,
}: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  // The stack's swipe stops with the arrow, so a restore isn't left halfway. Start over is in no
  // stack and has its own.
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    if (backDisabled !== undefined)
      navigation?.setOptions?.({ gestureEnabled: !backDisabled });
  }, [navigation, backDisabled]);
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.page}>
      {onBack ? (
        <BackBar
          top={insets.top}
          onPress={felt(haptics.stepBack, onBack)}
          disabled={backDisabled}
        />
      ) : (
        <View style={{ height: insets.top + sizes.minTap }} />
      )}
      <Text
        style={styles.title}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.4}
      >
        {title}
      </Text>
      {line ? (
        <Text style={styles.line} maxFontSizeMultiplier={1.6}>
          {line}
        </Text>
      ) : null}
      {fill ? (
        <View style={styles.fill}>{children}</View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical={false}
        >
          {children}
        </ScrollView>
      )}
      <View style={styles.foot}>
        {note ? (
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {note}
          </Text>
        ) : null}
        {page && !typing ? <SetupSteps page={page} /> : null}
        {action ??
          (onNext ? (
            <Button
              title={next}
              variant={quiet ? 'plain' : 'primary'}
              disabled={nextDisabled}
              busy={busy}
              onPress={felt(haptics.step, onNext)}
            />
          ) : null)}
      </View>
      <View
        style={{
          minHeight: typing
            ? spacing.md
            : dialBottom(insets.bottom) + spacing.xl,
        }}
        pointerEvents="box-none"
      >
        {skip && onSkip ? (
          <Pressable
            accessibilityRole="button"
            onPress={felt(haptics.stepBack, onSkip)}
            disabled={busy}
            style={styles.skip}
          >
            <Text
              style={[styles.skipText, strongSkip && styles.strong]}
              maxFontSizeMultiplier={1.4}
            >
              {skip}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  title: {
    ...type.ceremony,
    lineHeight: 40,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
  },
  line: {
    ...type.body,
    color: colors.faded,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginHorizontal: spacing.lg,
  },
  fill: { flex: 1, marginTop: spacing.md },
  scroll: { flex: 1, marginTop: spacing.sm },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  foot: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  note: { ...type.subhead, color: colors.danger, textAlign: 'center' },
  skip: {
    alignSelf: 'center',
    minHeight: sizes.minTap,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  skipText: { ...type.body, color: colors.faded },
  strong: { ...type.headline, color: colors.buckram },
}));
