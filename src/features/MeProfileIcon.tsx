// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me on the nav dial (0.11.1, at the user's request): the profile you're on, as its emoji on its
 * colour (or its initials), ringed in the dial's own colour for the slot, so each
 * profile feels like its own. Before profiles load it is the plain Me icon.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { EMOJI } from '../domain/profile';
import { useProfiles } from '../stores/profiles';
import { initials } from '../ui/format';
import { MeTabIcon } from '../ui/TabIcons';
import type { TabIconProps } from '../ui/TabIcons';
import { bindings, makeStyles } from '../ui/theme';

/** How much bigger than the line icons the disc is, so it reads as a face. */
const DISC_SCALE = 1.1;
const RING = 1.5;

export function MeProfileIcon(props: TabIconProps) {
  const styles = useStyles();
  const profile = useProfiles(state => (state.loaded ? state.active() : null));
  if (!profile) return <MeTabIcon {...props} />;
  const size = props.size * DISC_SCALE;
  const round = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: RING,
    borderColor: props.color,
    backgroundColor: bindings[profile.colour].light,
  };
  return (
    <View
      testID="dial-me-profile"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.disc, round]}
    >
      {profile.symbol ? (
        <Text style={{ fontSize: size * 0.55 }} allowFontScaling={false}>
          {EMOJI[profile.symbol]}
        </Text>
      ) : (
        <Text
          style={[styles.initials, { fontSize: size * 0.38 }]}
          allowFontScaling={false}
        >
          {initials(profile.name)}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, _type, fonts) => ({
  disc: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { color: colors.onBinding, fontFamily: fonts.semiBold },
}));
