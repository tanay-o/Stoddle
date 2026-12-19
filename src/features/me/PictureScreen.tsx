// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Picture, from Me: the emoji and colour your circles see, or your initials. Every choice saves at
 * once through `changeMyProfile`.
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { BINDING_NAMES, bindingForSeed } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import { EMOJI, EMOJI_LABELS, SYMBOLS } from '../../domain/profile';
import type { ProfileLook } from '../../domain/profile';
import { changeMyProfile } from '../../stores/circles';
import { useIdentity } from '../../stores/identity';
import { PageScroll } from '../../ui/PageScroll';
import { Avatar } from '../../ui/Avatar';
import { useDialInset } from '../../ui/dialInset';
import { initials } from '../../ui/format';
import { Group } from '../../ui/Group';
import { CheckIcon } from '../../ui/icons';
import {
  bindings,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import type { MeParams } from './MeNavigator';

type Props = NativeStackScreenProps<MeParams, 'Picture'>;

export const PICTURE_FOOTER = 'Your circles see your emoji, or your initials.';

/** A symbol or colour choice: a tap target, the disc inside its ring. */
const TILE = sizes.minTap;
const RING = 3;

export const SAVE_FAILED = 'Unable to save your picture. Try again.';
type Section = 'emoji' | 'colour';

export function PictureScreen(_props: Props) {
  const styles = useStyles();
  const colors = useColors();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const name = useIdentity(state => state.name) ?? '?';
  const address = useIdentity(state => state.address);
  const symbol = useIdentity(state => state.symbol);
  const colour = useIdentity(state => state.colour);
  const seed = address ?? name;
  const look: ProfileLook = { symbol, colour };
  const shown: BindingName = colour ?? bindingForSeed(seed);
  const disc = bindings[shown].light;

  /** The section whose last change didn't save, so the message shows where the tap was. */
  const [failed, setFailed] = useState<Section | null>(null);
  const save = (patch: Parameters<typeof changeMyProfile>[0], at: Section) => {
    setFailed(null);
    return changeMyProfile(patch).catch(error => {
      console.warn('[picture]', error);
      setFailed(at);
    });
  };
  const footer = (section: Section, otherwise: string) => ({
    footer: failed === section ? SAVE_FAILED : otherwise,
    footerTone: failed === section ? ('danger' as const) : ('muted' as const),
  });

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <View style={styles.preview}>
        <Avatar name={name} seed={seed} size={sizes.avatarLarge} look={look} />
      </View>

      <Group header="Emoji" {...footer('emoji', PICTURE_FOOTER)}>
        <View style={styles.grid} accessibilityRole="radiogroup">
          <Choice
            label="Initials"
            picked={symbol === null}
            onPress={() => save({ look: { symbol: null, colour } }, 'emoji')}
          >
            <View style={[styles.disc, { backgroundColor: disc }]}>
              <Text style={styles.initials}>{initials(name)}</Text>
            </View>
          </Choice>
          {SYMBOLS.map(each => (
            <Choice
              key={each}
              label={EMOJI_LABELS[each]}
              picked={symbol === each}
              onPress={() => save({ look: { symbol: each, colour } }, 'emoji')}
            >
              <View style={[styles.disc, { backgroundColor: disc }]}>
                <Text
                  style={{ fontSize: (TILE - 2 * RING) * 0.5 }}
                  allowFontScaling={false}
                >
                  {EMOJI[each]}
                </Text>
              </View>
            </Choice>
          ))}
        </View>
      </Group>

      <Group header="Colour" {...footer('colour', bindings[shown].label)}>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {BINDING_NAMES.map(each => (
            <Choice
              key={each}
              label={bindings[each].label}
              picked={colour === each}
              onPress={() => save({ look: { symbol, colour: each } }, 'colour')}
            >
              <View
                style={[styles.disc, { backgroundColor: bindings[each].light }]}
              >
                {colour === each && (
                  <CheckIcon color={colors.onBinding} size={18} />
                )}
              </View>
            </Choice>
          ))}
        </View>
      </Group>
    </PageScroll>
  );
}

/** One round choice in a grid, ringed in ink when picked. */
function Choice({
  label,
  picked,
  onPress,
  children,
}: {
  label: string;
  picked: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: picked }}
      onPress={onPress}
      style={[styles.ring, picked && styles.ringPicked]}
    >
      {children}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  preview: { alignItems: 'center', gap: spacing.sm },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.md,
  },
  ring: {
    width: TILE,
    height: TILE,
    padding: RING - 2,
    borderRadius: TILE / 2,
    borderWidth: 2,
    borderColor: colors.none,
  },
  ringPicked: { borderColor: colors.ink },
  disc: {
    flex: 1,
    borderRadius: TILE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    ...type.footnote,
    color: colors.onBinding,
    fontFamily: fonts.semiBold,
  },
}));
