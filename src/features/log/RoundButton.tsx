// SPDX-License-Identifier: AGPL-3.0-or-later
/** The round pencil and tick under a page being made (1.2, F24). */
import React from 'react';
import { Pressable } from 'react-native';

import { haptics } from '../../ui/haptics';
import { CheckIcon, PencilIcon } from '../../ui/icons';
import {
  coverShadow,
  makeStyles,
  radius,
  sizes,
  useColors,
} from '../../ui/theme';

export function RoundButton({
  sign,
  label,
  small = false,
  onPress,
}: {
  sign: 'pencil' | 'tick';
  label: string;
  /** Beside other things, such as the page over the keyboard. */
  small?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const tick = sign === 'tick';
  const Sign = tick ? CheckIcon : PencilIcon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.choose();
        onPress();
      }}
      style={({ pressed }) => [
        styles.round,
        tick && styles.tick,
        small && styles.small,
        pressed && (tick ? styles.tickPressed : styles.pressed),
      ]}
    >
      <Sign
        color={tick ? colors.onAccent : colors.buckram}
        size={tick && !small ? 28 : sizes.rowIcon}
      />
    </Pressable>
  );
}

const useStyles = makeStyles(colors => ({
  round: {
    ...coverShadow,
    width: sizes.button,
    height: sizes.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  pressed: { backgroundColor: colors.pressed },
  tick: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    backgroundColor: colors.buckram,
  },
  small: { width: sizes.minTap, height: sizes.minTap },
  tickPressed: { backgroundColor: colors.buckramPressed },
}));
