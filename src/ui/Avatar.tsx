// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Image, Text, View } from 'react-native';

import { bindingForSeed } from '../domain/bindings';
import { EMOJI } from '../domain/profile';
import type { ProfileLook } from '../domain/profile';
import { initials } from './format';
import { bindings, makeStyles, radius, sizes } from './theme';

/** How big an emoji is beside the circle it sits in. */
const EMOJI_SCALE = 0.5;

/**
 * Someone's picture, the same on every phone: their emoji on their colour, or else their
 * initials on it. The colour is theirs when they chose one, else hashed from the seed. A photo,
 * passed only for this phone's own user, wins over both.
 */
export function Avatar({
  name,
  seed,
  size = sizes.avatar,
  look,
  photo,
  shape = 'round',
}: {
  name: string;
  seed: string;
  size?: number;
  look?: ProfileLook;
  photo?: string | null;
  /** 'rounded' is a rounded square: a circle's picture in Messages. */
  shape?: 'round' | 'rounded';
}) {
  const styles = useStyles();
  const round = {
    width: size,
    height: size,
    borderRadius: shape === 'rounded' ? radius.md : size / 2,
    backgroundColor: bindings[look?.colour ?? bindingForSeed(seed)].light,
  };
  if (photo)
    return (
      <Image
        testID="avatar-photo"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        source={{ uri: photo }}
        style={round}
      />
    );
  return (
    <View
      testID="avatar"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, round]}
    >
      {look?.symbol ? (
        <View testID={`avatar-symbol-${look.symbol}`}>
          <Text
            style={[styles.emoji, { fontSize: size * EMOJI_SCALE }]}
            allowFontScaling={false}
          >
            {EMOJI[look.symbol]}
          </Text>
        </View>
      ) : (
        <Text style={[styles.text, { fontSize: size * 0.39 }]}>
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, _type, fonts) => ({
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.onBinding, fontFamily: fonts.semiBold },
  emoji: { textAlign: 'center' },
}));
