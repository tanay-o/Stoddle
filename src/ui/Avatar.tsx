// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text, View } from 'react-native';

import { bindingForSeed } from '../domain/bindings';
import { lettersOf } from '../domain/profile';
import type { ProfileLook } from '../domain/profile';
import { EmojiFace } from './EmojiFace';
import { initials } from './format';
import { bindings, makeStyles, pictureColours, radius, sizes } from './theme';

/** How big an emoji is beside the circle it sits in. */
const EMOJI_SCALE = 0.5;

/** How big letters are beside their circle: three need more room than two. */
export const letterScale = (letters: string): number =>
  Array.from(letters).length > 2 ? 0.32 : 0.39;

/**
 * Someone's picture, the same on every phone: their emoji or own letters on their colour, or else
 * their initials on it. The colour is theirs when they chose one, else hashed from the seed.
 */
export function Avatar({
  name,
  seed,
  size = sizes.avatar,
  look,
  shape = 'round',
}: {
  name: string;
  seed: string;
  size?: number;
  look?: ProfileLook;
  /** 'rounded' is a rounded square: a circle's picture in Messages. */
  shape?: 'round' | 'rounded';
}) {
  const styles = useStyles();
  const letters = lettersOf(look?.symbol);
  const shown = letters ?? initials(name);
  const colour = look?.colour ?? bindingForSeed(seed);
  // A circle's picture is its cloth, in the cloth's own colour.
  const cloth = shape === 'rounded';
  const round = {
    width: size,
    height: size,
    borderRadius: cloth ? radius.md : size / 2,
    backgroundColor: cloth
      ? bindings[colour].light
      : pictureColours[colour].fill,
  };
  return (
    <View
      testID="avatar"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, round]}
    >
      {look?.symbol && letters === null ? (
        <View testID={`avatar-symbol-${look.symbol}`}>
          <EmojiFace symbol={look.symbol} size={size * EMOJI_SCALE} />
        </View>
      ) : (
        // Sized to the circle, like the emoji: larger text would be cut off by it.
        <Text
          allowFontScaling={false}
          style={[
            styles.text,
            cloth && styles.onCloth,
            { fontSize: size * letterScale(shown) },
          ]}
        >
          {shown}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, _type, fonts) => ({
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.onPicture, fontFamily: fonts.semiBold },
  onCloth: { color: colors.onBinding },
}));
