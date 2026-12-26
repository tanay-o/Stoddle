// SPDX-License-Identifier: AGPL-3.0-or-later
/** The three sides of a copy (1.2, F27): each its photo, or a dashed place for one. */
import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { COPY_SIDES, SIDE_NAMES } from '../../domain/bookCopy';
import type { CopySide } from '../../domain/bookCopy';
import { CameraIcon, PlusIcon } from '../../ui/icons';
import {
  copySide,
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';

export function SideTiles({
  images,
  photo,
  shaped = false,
  onPress,
}: {
  images: Partial<Record<CopySide, string | null>>;
  /** Whether the picture there is the reader's own photo. */
  photo: (side: CopySide) => boolean;
  /** The empty places in each side's own shape, with a camera: for a book just scanned. */
  shaped?: boolean;
  onPress: (side: CopySide) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.sides}>
      {COPY_SIDES.map(side => (
        <Side
          key={side}
          side={side}
          image={images[side] ?? null}
          photo={photo(side)}
          shaped={shaped}
          onPress={() => onPress(side)}
        />
      ))}
    </View>
  );
}

function Side({
  side,
  image,
  photo,
  shaped,
  onPress,
}: {
  side: CopySide;
  image: string | null;
  photo: boolean;
  shaped: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const box = side === 'spine' ? copySide.spine : copySide.cover;
  const state = photo
    ? 'photographed'
    : image
    ? "Stoddle's best guess"
    : 'not photographed yet';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${SIDE_NAMES[side]}, ${state}`}
      onPress={onPress}
      style={styles.side}
    >
      <View style={styles.tile}>
        {image ? (
          <View style={styles.photo}>
            <Image
              source={{ uri: image }}
              style={box}
              resizeMode="cover"
              fadeDuration={0}
            />
          </View>
        ) : (
          <View style={[styles.empty, shaped ? box : copySide.cover]}>
            {!shaped ? (
              <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
            ) : side === 'spine' ? null : (
              <CameraIcon color={colors.buckram} size={sizes.rowIcon} />
            )}
          </View>
        )}
      </View>
      <Text style={styles.sideName}>{SIDE_NAMES[side]}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  sides: { flexDirection: 'row', gap: spacing.sm },
  side: { flex: 1, alignItems: 'center', gap: spacing.xs },
  tile: {
    alignSelf: 'stretch',
    height: copySide.tile,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { ...coverShadow, backgroundColor: colors.leaf },
  empty: {
    borderWidth: copySide.edge,
    borderStyle: 'dashed',
    borderColor: colors.faded,
    borderRadius: radius.spine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideName: { ...type.footnote, color: colors.faded },
}));
