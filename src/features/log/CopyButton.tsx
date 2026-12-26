// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The round button at the corner of a cover that isn't your copy's own (1.2, F27): a little of
 * your copy's cover, which it puts on the book when tapped.
 */
import React from 'react';
import { Image, Pressable, View } from 'react-native';

import { CameraIcon } from '../../ui/icons';
import {
  copyButton,
  copyCamera,
  coverShadow,
  makeStyles,
  opacity,
  radius,
  useColors,
} from '../../ui/theme';

export function CopyButton({
  image,
  missing = false,
  onPress,
}: {
  /** Your copy's front. */
  image: string;
  /** A side of it isn't photographed yet: a small camera says so. */
  missing?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Put on your copy's cover"
      accessibilityHint={missing ? 'Some of its photos are missing' : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <View style={styles.window}>
        <Image
          source={{ uri: image }}
          style={styles.image}
          resizeMode="cover"
          fadeDuration={0}
        />
      </View>
      {missing ? (
        <View style={styles.camera} testID="copy-photos-missing">
          <CameraIcon size={copyCamera.icon} color={colors.onAccent} />
        </View>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles(colors => ({
  button: {
    ...coverShadow,
    position: 'absolute',
    top: -copyButton.over,
    right: -copyButton.over,
    width: copyButton.size,
    height: copyButton.size,
    borderRadius: radius.capsule,
    borderWidth: copyButton.rim,
    borderColor: colors.gilt,
    backgroundColor: colors.leaf,
    padding: copyButton.rim,
  },
  pressed: { opacity: opacity.struck },
  camera: {
    position: 'absolute',
    right: copyCamera.out,
    bottom: copyCamera.out,
    width: copyCamera.size,
    height: copyCamera.size,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckram,
    alignItems: 'center',
    justifyContent: 'center',
  },
  window: { flex: 1, borderRadius: radius.capsule, overflow: 'hidden' },
  // A cover's title is near its top, so the round shows that part.
  image: {
    position: 'absolute',
    top: copyButton.imageTop,
    left: 0,
    right: 0,
    aspectRatio: 2 / 3,
  },
}));
