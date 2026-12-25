// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { BINDING_NAMES } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import type { ProfileSymbol } from '../../domain/profile';
import { suggestLooks } from '../../domain/profiles';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Avatar } from '../../ui/Avatar';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import {
  pictureColours,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { EmojiPicker } from '../EmojiPicker';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'Look'>;

const DISC = 44;

export function LookScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const reduced = useReducedMotion();
  const { draft, patch } = useOnboardingDraft();
  const [seed, setSeed] = useState(0);
  const suggestions = suggestLooks(draft.name, draft.interests, seed);
  const next = () => navigation.navigate('Theme', {});

  function pick(symbol: ProfileSymbol | null, colour: BindingName) {
    haptics.choose();
    patch({
      symbol,
      colour,
      picture: symbol ? 'symbol' : 'initials',
    });
  }

  const look = { symbol: draft.symbol, colour: draft.colour };

  return (
    <StepLayout
      step={2}
      title="Pick a look."
      onBack={() => navigation.goBack()}
      onNext={next}
      onSkip={next}
    >
      <View style={styles.preview}>
        <Animated.View
          key={`${draft.symbol}|${draft.colour}`}
          entering={reduced ? undefined : ZoomIn.springify()}
        >
          <Avatar
            name={draft.name}
            seed={draft.handle}
            size={sizes.avatarHero}
            look={look}
          />
        </Animated.View>
      </View>

      <View style={styles.suggestRow}>
        {suggestions.map(s => (
          <Pressable
            key={`${s.symbol}|${s.colour}`}
            accessibilityRole="button"
            accessibilityLabel={`Suggested look, ${pictureColours[s.colour].label}${
              s.symbol ? `, ${s.symbol}` : ''
            }`}
            onPress={() => pick(s.symbol, s.colour)}
          >
            <Avatar
              name={draft.name}
              seed={draft.handle}
              size={sizes.avatarLarge}
              look={s}
            />
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptics.tick();
          setSeed(seed + 1);
        }}
        style={styles.shuffle}
        hitSlop={spacing.sm}
      >
        <Text style={styles.link}>Shuffle</Text>
      </Pressable>

      <Text style={styles.label}>Emoji</Text>
      <EmojiPicker
        symbol={draft.symbol}
        colour={draft.colour}
        onPick={symbol => pick(symbol, draft.colour)}
      />

      <Text style={styles.label}>Colour</Text>
      <View style={styles.grid}>
        {BINDING_NAMES.map(colour => (
          <Pressable
            key={colour}
            accessibilityRole="radio"
            accessibilityState={{ checked: draft.colour === colour }}
            accessibilityLabel={pictureColours[colour].label}
            onPress={() => pick(draft.symbol, colour)}
            style={[styles.swatch, { backgroundColor: pictureColours[colour].fill }]}
          >
            {draft.colour === colour && (
              <CheckIcon color={colors.onPicture} size={18} />
            )}
          </Pressable>
        ))}
      </View>
    </StepLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  preview: {
    alignItems: 'center',
    marginTop: spacing.sm,
    height: sizes.avatarHero,
  },
  suggestRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  shuffle: { alignSelf: 'center' },
  link: { ...type.body, color: colors.buckram },
  label: { ...type.footnote, color: colors.faded, marginBottom: -spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ring: {
    position: 'absolute',
    top: -3,
    left: -3,
    right: -3,
    bottom: -3,
    borderRadius: (DISC + 6) / 2,
    borderWidth: 2,
    borderColor: colors.buckram,
  },
  swatch: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
