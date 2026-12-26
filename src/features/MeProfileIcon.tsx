// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me on the nav dial (0.11.1, at the user's request): the profile you're on, as its emoji on its
 * colour (or its letters), ringed in the dial's own colour for the slot, so each
 * profile feels like its own. Before profiles load it is the plain Me icon.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { lettersOf } from '../domain/profile';
import { useProfiles } from '../stores/profiles';
import { letterScale } from '../ui/Avatar';
import { EmojiFace } from '../ui/EmojiFace';
import { initials } from '../ui/format';
import { MeTabIcon } from '../ui/TabIcons';
import type { TabIconProps } from '../ui/TabIcons';
import { pictureColours, makeStyles } from '../ui/theme';

/** How much bigger than the line icons the disc is, so it reads as a face. */
const DISC_SCALE = 1.1;
const RING = 1.5;

export function MeProfileIcon(props: TabIconProps) {
  const styles = useStyles();
  const profile = useProfiles(state => (state.loaded ? state.active() : null));
  if (!profile) return <MeTabIcon {...props} />;
  const letters = lettersOf(profile.symbol);
  const shown = letters ?? initials(profile.name);
  const size = props.size * DISC_SCALE;
  const round = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: RING,
    borderColor: props.color,
    backgroundColor: pictureColours[profile.colour].fill,
  };
  return (
    <View
      testID="dial-me-profile"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.disc, round]}
    >
      {profile.symbol && letters === null ? (
        <EmojiFace symbol={profile.symbol} size={size * 0.55} />
      ) : (
        <Text
          style={[styles.initials, { fontSize: size * letterScale(shown) }]}
          allowFontScaling={false}
        >
          {shown}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, _type, fonts) => ({
  disc: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { color: colors.onPicture, fontFamily: fonts.semiBold },
}));
