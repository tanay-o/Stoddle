// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { BINDING_NAMES } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import { EMOJI_LABELS, SYMBOLS } from '../../domain/profile';
import type { SymbolName } from '../../domain/profile';
import { suggestLooks } from '../../domain/profiles';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Avatar } from '../../ui/Avatar';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { bindings, makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { choosePhoto } from '../photoPicker';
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

  function pick(symbol: SymbolName | null, colour: BindingName) {
    haptics.choose();
    patch({
      symbol,
      colour,
      picture: draft.picture === 'photo' ? 'photo' : symbol ? 'symbol' : 'initials',
    });
  }

  async function addPhoto() {
    const photo = await choosePhoto('library').catch(() => null);
    if (photo) patch({ photo, picture: 'photo' });
  }

  const look = { symbol: draft.symbol, colour: draft.colour };
  const showingPhoto = draft.picture === 'photo' && draft.photo !== null;

  return (
    <StepLayout step={2} title="Pick a look." onNext={next} onSkip={next}>
      <View style={styles.preview}>
        <Animated.View
          key={`${draft.symbol}|${draft.colour}|${showingPhoto}`}
          entering={reduced ? undefined : ZoomIn.springify()}
        >
          <Avatar
            name={draft.name}
            seed={draft.handle}
            size={sizes.avatarHero}
            look={look}
            photo={showingPhoto ? draft.photo : null}
          />
        </Animated.View>
      </View>

      <View style={styles.suggestRow}>
        {suggestions.map(s => (
          <Pressable
            key={`${s.symbol}|${s.colour}`}
            accessibilityRole="button"
            accessibilityLabel={`Suggested look, ${bindings[s.colour].label}${s.symbol ? `, ${s.symbol}` : ''}`}
            onPress={() => pick(s.symbol, s.colour)}
          >
            <Avatar name={draft.name} seed={draft.handle} size={sizes.avatarLarge} look={s} />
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
      <View style={styles.grid}>
        {SYMBOLS.map(symbol => (
          <Pressable
            key={symbol}
            accessibilityRole="radio"
            accessibilityState={{ checked: draft.symbol === symbol }}
            accessibilityLabel={EMOJI_LABELS[symbol]}
            onPress={() => pick(draft.symbol === symbol ? null : symbol, draft.colour)}
          >
            <Avatar
              name=""
              seed={draft.handle}
              size={DISC}
              look={{ symbol, colour: draft.colour }}
            />
            {draft.symbol === symbol && <View style={styles.ring} />}
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Colour</Text>
      <View style={styles.grid}>
        {BINDING_NAMES.map(colour => (
          <Pressable
            key={colour}
            accessibilityRole="radio"
            accessibilityState={{ checked: draft.colour === colour }}
            accessibilityLabel={bindings[colour].label}
            onPress={() => pick(draft.symbol, colour)}
            style={[styles.swatch, { backgroundColor: bindings[colour].light }]}
          >
            {draft.colour === colour && <CheckIcon color={colors.onBinding} size={18} />}
          </Pressable>
        ))}
      </View>

      <Pressable accessibilityRole="button" onPress={() => addPhoto()} hitSlop={spacing.sm}>
        <Text style={styles.link}>{showingPhoto ? 'Change photo' : 'Use a photo'}</Text>
      </Pressable>
      <Text style={styles.note}>Your photo stays on this phone.</Text>
    </StepLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  preview: { alignItems: 'center', marginTop: spacing.sm, height: sizes.avatarHero },
  suggestRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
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
  note: { ...type.footnote, color: colors.faded, marginTop: -spacing.sm },
}));
