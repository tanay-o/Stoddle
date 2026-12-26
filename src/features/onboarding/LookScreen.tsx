// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's picture, first question (1.2, user-approved pictures 2026-12-26): letters or an emoji.
 * A tap or a swipe picks one; it grows and gets a ring. Which letters or emoji is `LookPickScreen`,
 * and the colour `LookColourScreen`.
 */
import React, { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
} from 'react-native-reanimated';

import type { BindingName } from '../../domain/bindings';
import { lettersOf } from '../../domain/profile';
import type { ProfileSymbol } from '../../domain/profile';
import { suggestLooks } from '../../domain/profiles';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Avatar } from '../../ui/Avatar';
import { haptics } from '../../ui/haptics';
import { spring } from '../../ui/motion';
import { makeStyles, spacing } from '../../ui/theme';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';

type Props = NativeStackScreenProps<OnboardingParams, 'Look'>;
type Kind = 'text' | 'emoji';
interface Look {
  symbol: ProfileSymbol | null;
  colour: BindingName;
}

const CHOSEN = 150;
const OTHER = 126;
/** How far a swipe goes before it counts. */
const SWIPE = 24;

const kindOf = (symbol: ProfileSymbol | null): Kind =>
  symbol === null || lettersOf(symbol) !== null ? 'text' : 'emoji';

export function LookScreen({ navigation }: Props) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const { draft, patch } = useOnboardingDraft();
  const kind = kindOf(draft.symbol);
  const worn: Look = { symbol: draft.symbol, colour: draft.colour };
  /** The one that isn't worn, so going back to it finds it as it was. */
  const [other, setOther] = useState<Look>(() => {
    const [text, emoji] = suggestLooks(draft.name, draft.interests, 0);
    return kind === 'text' ? emoji : { ...text, symbol: null };
  });
  // Both side by side also on the narrowest phone.
  const fit = Math.min(1, (width - 2 * spacing.lg) / (CHOSEN + OTHER + 48));

  function choose(next: Kind) {
    if (next === kind) return;
    haptics.choose();
    setOther(worn);
    patch({
      ...other,
      picture: other.symbol === null ? 'initials' : 'symbol',
    });
  }

  const swipe = Gesture.Pan()
    .withTestId('look-swipe')
    .runOnJS(true)
    .activeOffsetX([-SWIPE, SWIPE])
    .failOffsetY([-SWIPE, SWIPE])
    // The one the finger pulls towards the middle.
    .onStart(event => choose(event.translationX < 0 ? 'emoji' : 'text'));

  return (
    <SetupPage
      page="look"
      title="Text or emoji?"
      onBack={() => navigation.goBack()}
      onNext={() => navigation.navigate('LookPick', { kind })}
    >
      <GestureDetector gesture={swipe}>
        <View
          style={styles.row}
          accessibilityRole="radiogroup"
          collapsable={false}
        >
          {(['text', 'emoji'] as const).map(each => (
            <Choice
              key={each}
              label={each === 'text' ? 'Text' : 'Emoji'}
              chosen={each === kind}
              fit={fit}
              onPress={() => choose(each)}
            >
              <Avatar
                name={draft.name}
                seed={draft.handle}
                size={CHOSEN * fit}
                look={each === kind ? worn : other}
              />
            </Choice>
          ))}
        </View>
      </GestureDetector>
    </SetupPage>
  );
}

function Choice({
  label,
  chosen,
  fit,
  onPress,
  children,
}: {
  label: string;
  chosen: boolean;
  fit: number;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const still = useReducedMotion();
  const size = CHOSEN * fit;
  const pose = useAnimatedStyle(() => {
    const scale = chosen ? 1 : OTHER / CHOSEN;
    return {
      opacity: chosen ? 1 : 0.6,
      transform: [{ scale: still ? scale : withSpring(scale, spring.glide) }],
    };
  });
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.choice}
    >
      <Animated.View
        style={[
          styles.ring,
          { borderRadius: size / 2 + RING_OUT },
          chosen && styles.ringOn,
          pose,
        ]}
      >
        {children}
      </Animated.View>
      <Text
        style={[styles.label, chosen && styles.labelOn]}
        maxFontSizeMultiplier={1.6}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const RING = 3;
const RING_GAP = 5;
const RING_OUT = RING + RING_GAP;

const useStyles = makeStyles((colors, type) => ({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    marginHorizontal: -spacing.md,
  },
  choice: { alignItems: 'center', gap: spacing.md },
  ring: { padding: RING_GAP, borderWidth: RING, borderColor: colors.none },
  ringOn: { borderColor: colors.buckram },
  label: { ...type.body, color: colors.faded },
  labelOn: { ...type.headline, color: colors.ink },
}));
