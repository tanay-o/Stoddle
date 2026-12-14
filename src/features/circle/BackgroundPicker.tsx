// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Picks a circle's background (0.11.0): None, then the bundled paintings in a row that scrolls
 * sideways, each with its title. The chosen one has the accent ring. Only bundled paintings can be
 * chosen; a photo of your own can't (the user's decision).
 */
import React from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';

import { CIRCLE_BACKGROUNDS } from '../../domain/circleBackground';
import { backgroundPicture } from '../../ui/circleBackgrounds';
import { haptics } from '../../ui/haptics';
import { makeStyles, radius, spacing } from '../../ui/theme';

const THUMB = { width: 128, height: 84 };

export function BackgroundPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const styles = useStyles();
  const choose = (id: number | null) => {
    haptics.choose();
    onChange(id);
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="radiogroup"
      testID="background-picker"
    >
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel="No background"
        accessibilityState={{ selected: value === null }}
        onPress={() => choose(null)}
        style={styles.option}
      >
        <View style={[styles.ring, value === null && styles.ringPicked]}>
          <View style={[styles.thumb, styles.none]} />
        </View>
        <Text style={styles.caption} numberOfLines={1}>
          None
        </Text>
      </Pressable>
      {CIRCLE_BACKGROUNDS.map(b => {
        const picture = backgroundPicture(b.id);
        return picture ? (
          <Pressable
            key={b.id}
            accessibilityRole="radio"
            accessibilityLabel={`${b.title}, ${b.artist}`}
            accessibilityState={{ selected: value === b.id }}
            onPress={() => choose(b.id)}
            style={styles.option}
          >
            <View style={[styles.ring, value === b.id && styles.ringPicked]}>
              <Image source={picture} style={styles.thumb} resizeMode="cover" />
            </View>
            <Text style={styles.caption} numberOfLines={1}>
              {b.title}
            </Text>
          </Pressable>
        ) : null;
      })}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  option: { width: THUMB.width + 6, gap: spacing.xs },
  ring: {
    padding: 1,
    borderWidth: 2,
    borderColor: colors.none,
    borderRadius: radius.sm + 3,
  },
  ringPicked: { borderColor: colors.buckram },
  thumb: { ...THUMB, borderRadius: radius.sm },
  none: { backgroundColor: colors.leaf },
  caption: { ...type.caption, color: colors.faded, textAlign: 'center' },
}));
