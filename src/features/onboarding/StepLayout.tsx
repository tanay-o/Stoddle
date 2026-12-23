// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import type { ReactNode } from 'react';

import { Button } from '../../ui/Button';
import { duration } from '../../ui/motion';
import { makeStyles, spacing } from '../../ui/theme';
import { OnboardingLayout } from './OnboardingLayout';
import { ProgressLine } from './ProgressLine';

export const ONBOARDING_STEPS = 7;

interface Props {
  /** Left out on a restore, which skips the profile builder: no progress line then. */
  step?: number;
  title: string;
  hint?: string;
  children?: ReactNode;
  onBack(): void;
  onNext(): void;
  nextLabel?: string;
  nextDisabled?: boolean;
  busy?: boolean;
  /** Shown as a quiet "Skip" under the button. */
  onSkip?(): void;
  /** Lines over the button, such as a status. */
  status?: ReactNode;
}

/** One onboarding step: Back, a progress line, a short title, the choices, and Continue at the bottom. */
export function StepLayout({
  step,
  title,
  hint,
  children,
  onBack,
  onNext,
  nextLabel = 'Continue',
  nextDisabled,
  busy,
  onSkip,
  status,
}: Props) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  return (
    <View style={styles.flex}>
      <OnboardingLayout
        onBack={onBack}
        top={step === undefined ? undefined : <ProgressLine step={step} of={ONBOARDING_STEPS} />}
        footer={
          <>
            {status}
            <Button
              title={nextLabel}
              disabled={nextDisabled}
              busy={busy}
              onPress={onNext}
            />
            {onSkip && (
              <Pressable
                accessibilityRole="button"
                onPress={onSkip}
                style={styles.skip}
                hitSlop={spacing.sm}
              >
                <Text style={styles.skipText}>Skip</Text>
              </Pressable>
            )}
          </>
        }
      >
        <Animated.View
          style={styles.body}
          entering={reduced ? undefined : FadeInRight.duration(duration.emphasized)}
        >
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {hint && <Text style={styles.hint}>{hint}</Text>}
          {children}
        </Animated.View>
      </OnboardingLayout>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  flex: { flex: 1 },
  body: { gap: spacing.md },
  title: { ...type.ceremony, color: colors.ink, marginTop: spacing.md },
  hint: { ...type.body, color: colors.faded, marginTop: -spacing.sm },
  skip: { alignSelf: 'center', paddingVertical: spacing.xs },
  skipText: { ...type.body, color: colors.faded },
}));
