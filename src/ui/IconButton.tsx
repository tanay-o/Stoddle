// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A round button that shows only an icon (0.11.0), for a choice the screen makes plain, such as
 * Use this cover or Keep current. Its label is read out and shown as a caption under it.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptics } from './haptics';
import type { IconProps } from './icons';
import { makeStyles, sizes, spacing, useColors } from './theme';

export function IconButton({
  label,
  icon: Icon,
  flip = false,
  onPress,
  variant = 'primary',
}: {
  /** Read out, and shown small under the button. */
  label: string;
  icon: React.ComponentType<IconProps>;
  /** Turned half round, such as a chevron that points back. */
  flip?: boolean;
  onPress: () => void;
  variant?: 'primary' | 'plain';
}) {
  const styles = useStyles();
  const colors = useColors();
  const primary = variant === 'primary';
  const tint = primary ? colors.onAccent : colors.buckram;
  return (
    <View style={styles.column}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => {
          haptics.choose();
          onPress();
        }}
        hitSlop={spacing.sm}
        style={({ pressed }) => [
          styles.round,
          {
            backgroundColor: primary
              ? pressed
                ? colors.buckramPressed
                : colors.buckram
              : pressed
              ? colors.buckramSoftPressed
              : colors.buckramSoft,
          },
        ]}
      >
        <View style={flip && styles.flip}>
          <Icon color={tint} size={sizes.rowIcon} />
        </View>
      </Pressable>
      <Text style={styles.caption} importantForAccessibility="no">
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  column: { alignItems: 'center', gap: spacing.xs },
  round: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: sizes.iconButton / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flip: { transform: [{ rotate: '180deg' }] },
  caption: { ...type.caption, color: colors.faded },
}));
