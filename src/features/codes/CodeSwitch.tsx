// SPDX-License-Identifier: AGPL-3.0-or-later
/** The switch at the foot of `CodesScreen`: My code, or Scan. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptics } from '../../ui/haptics';
import { CameraIcon, QrCodeIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

export type CodeSide = 'mine' | 'scan';

const SIDES = [
  { side: 'mine', title: 'My code', Icon: QrCodeIcon },
  { side: 'scan', title: 'Scan', Icon: CameraIcon },
] as const;

export function CodeSwitch({
  side,
  onChange,
}: {
  side: CodeSide;
  onChange: (side: CodeSide) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {SIDES.map(({ side: one, title, Icon }) => {
        const on = one === side;
        return (
          <Pressable
            key={one}
            accessibilityRole="tab"
            accessibilityLabel={title}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              haptics.choose();
              onChange(one);
            }}
            style={[styles.side, on && styles.on]}
          >
            <Icon
              color={on ? colors.onAccent : colors.faded}
              size={sizes.searchIcon}
            />
            <Text
              style={[styles.title, on && styles.titleOn]}
              maxFontSizeMultiplier={1.4}
            >
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.rule,
    borderRadius: radius.chip,
    padding: spacing.xs,
  },
  side: {
    flex: 1,
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.chip,
  },
  on: { backgroundColor: colors.buckram },
  title: { ...type.headline, color: colors.faded },
  titleOn: { color: colors.onAccent },
}));
