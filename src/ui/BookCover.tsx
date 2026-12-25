// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useCallback, useEffect, useRef } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import type { TextStyle } from 'react-native';

import type { BindingName } from '../domain/bindings';
import { BindingFill } from './BindingFill';
import { coverTitleScale } from './coverTitle';
import { Skeleton } from './Skeleton';
import {
  bindings,
  bookShadeRoom,
  bookShadow,
  coverSizes,
  makeStyles,
  radius,
} from './theme';

const SIZES = coverSizes;

/**
 * Android blurs a `boxShadow` again for every frame drawn, which with a shelf of books took most of
 * the time there is. There the shadow is a view of its own that the phone keeps as a picture.
 */
const keepsShadow = () =>
  Platform.OS === 'android' && Number(Platform.Version) >= 28;

interface Props {
  /** Null while the circle's book hasn't synced: the cover shows as a skeleton. */
  binding: BindingName | null;
  size?: keyof typeof SIZES;
  /** Set on the cover in gilt. Only the `title` size has circle for it. */
  title?: string;
  /** A library book's real cover from the ISBN lookup, as a `data:` URI; it replaces the cloth. */
  image?: string;
  /** The cover has drawn: its picture loaded (or failed), or at once for a cloth cover. */
  onLoad?: () => void;
  /**
   * The soft shadow; on by default. Off for a cover that moves or scales (a flight), since iOS
   * works a shadow out again every frame and it flickers.
   */
  shadow?: boolean;
}

/**
 * A book in its circle's cloth binding, or in its own cover when the library has one: a tight
 * spine, a rounder fore-edge and one soft shadow.
 */
export function BookCover({
  binding,
  size = 'row',
  title,
  image,
  onLoad,
  shadow = true,
}: Props) {
  const styles = useStyles();
  const box = SIZES[size];
  const kept = shadow && keepsShadow();
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;
  const drawn = useRef(false);
  const markDrawn = useCallback(() => {
    if (drawn.current) return;
    drawn.current = true;
    onLoadRef.current?.();
  }, []);
  const cloth = Boolean(binding) && !image;
  useEffect(() => {
    if (cloth) markDrawn();
  }, [cloth, markDrawn]);
  if (!binding) {
    return (
      <Skeleton width={box.width} height={box.height} style={styles.shape} />
    );
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // Before Android 9 a shadow is only cast from a view with a background.
      style={[
        shadow && !kept && styles.shadow,
        styles.shape,
        box,
        { backgroundColor: bindings[binding].light },
      ]}
    >
      {kept ? (
        <View
          testID="kept-shadow"
          style={styles.kept}
          pointerEvents="none"
          collapsable={false}
          renderToHardwareTextureAndroid
        >
          <View style={[styles.shadow, styles.shape, box]} />
        </View>
      ) : null}
      <View style={[styles.shape, styles.clip, box]}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={box}
            resizeMode="cover"
            // Android fades a picture in over 300 ms by default, which reads as loading.
            fadeDuration={0}
            onLoad={markDrawn}
            onError={markDrawn}
            testID="cover-image"
          />
        ) : (
          <BindingFill binding={binding} />
        )}
        <View style={styles.spine} />
        {!image &&
        (size === 'title' ||
          size === 'shelf' ||
          size === 'menu' ||
          size === 'large') &&
        title ? (
          <View style={[styles.label, size === 'large' && styles.labelLarge]}>
            <Text
              style={[
                styles.title,
                size === 'large' && styles.titleLarge,
                fitted(title, box.width, size === 'large', styles),
              ]}
              numberOfLines={4}
            >
              {title}
            </Text>
            <View style={styles.rule} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Room for the title across the cover, inside the label's padding. */
const LABEL_SIDES = 12 + 8;
const LABEL_SIDES_LARGE = 24 + 16;

/** A smaller title when a word would otherwise break mid-word across lines. */
function fitted(
  title: string,
  width: number,
  large: boolean,
  styles: ReturnType<typeof useStyles>,
) {
  const base: TextStyle =
    StyleSheet.flatten(large ? styles.titleLarge : styles.title) ?? {};
  const fontSize = base.fontSize ?? 12;
  const scale = coverTitleScale(
    title,
    width - (large ? LABEL_SIDES_LARGE : LABEL_SIDES),
    fontSize,
  );
  if (scale === 1) return null;
  return {
    fontSize: fontSize * scale,
    lineHeight: base.lineHeight ? base.lineHeight * scale : undefined,
  };
}

const useStyles = makeStyles((colors, type) => ({
  shadow: bookShadow(colors),
  shape: {
    borderTopLeftRadius: radius.spine,
    borderBottomLeftRadius: radius.spine,
    borderTopRightRadius: radius.fore,
    borderBottomRightRadius: radius.fore,
  },
  clip: { overflow: 'hidden' },
  // A kept picture ends at its view's edge, so the view goes as far out as the shadow does.
  kept: {
    position: 'absolute',
    left: -bookShadeRoom,
    top: -bookShadeRoom,
    padding: bookShadeRoom,
  },
  spine: {
    position: 'absolute',
    left: 3,
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: colors.spineShade,
  },
  label: { paddingTop: 12, paddingLeft: 12, paddingRight: 8, gap: 8 },
  title: { ...type.coverTitle, color: colors.giltBright },
  labelLarge: { paddingTop: 28, paddingLeft: 24, paddingRight: 16, gap: 14 },
  titleLarge: { ...type.title3, color: colors.giltBright },
  rule: {
    height: 1,
    width: '70%',
    backgroundColor: colors.giltBright,
    opacity: 0.7,
  },
}));
