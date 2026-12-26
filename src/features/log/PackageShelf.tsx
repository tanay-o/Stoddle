// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The stationery to add to a page (1.2, F24; the user's design, 2026-12-26): its packages side by side
 * under the page, in a list that scrolls sideways. A tap opens the store at that package. They are as
 * tall as the room left, and still, so nothing is drawn after the first time.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  Canvas,
  Picture,
  Skia,
  createPicture,
} from '@shopify/react-native-skia';

import { STATIONERY_PACKAGES } from '../../domain/stationery';
import { packageSpot } from '../../domain/stationeryStore';
import { drawPackage } from '../../ui/stationeryScene';
import { makeStationerySkin } from '../../ui/stationerySkin';
import type { StationerySkin } from '../../ui/stationerySkin';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';

/** The room a package takes, in the store's points, with where its middle is. */
const TILE = { width: 196, height: 196, middle: 88 };
/** They are never larger than in the store. */
const LARGEST = 1;

export function PackageShelf({ onOpen }: { onOpen: (i: number) => void }) {
  const styles = useStyles();
  const [room, setRoom] = useState(0);
  const skin = useMemo(makeStationerySkin, []);
  const scale = Math.min(LARGEST, room / TILE.height);
  const width = Math.max(sizes.minTap, TILE.width * scale);
  return (
    <View
      style={styles.all}
      onLayout={({ nativeEvent: { layout } }) => setRoom(layout.height)}
      testID="package-shelf"
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {STATIONERY_PACKAGES.map(({ id, name, holds }, i) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${holds}`}
            onPress={() => onOpen(i)}
            style={({ pressed }) => [
              { width, height: TILE.height * scale },
              pressed && styles.pressed,
            ]}
          >
            {scale > 0 && <Package skin={skin} i={i} scale={scale} />}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function Package({
  skin,
  i,
  scale,
}: {
  skin: StationerySkin;
  i: number;
  scale: number;
}) {
  const colors = useColors();
  const picture = useMemo(() => {
    const page = Array.from(Skia.Color(colors.paper));
    return createPicture(
      canvas => {
        canvas.scale(scale, scale);
        canvas.translate(TILE.width / 2, TILE.middle);
        drawPackage(canvas, skin, i, packageSpot(i, i, 0, i), page, 0);
      },
      { width: TILE.width * scale, height: TILE.height * scale },
    );
  }, [skin, i, scale, colors.paper]);
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  );
}

const useStyles = makeStyles(() => ({
  all: { flex: 1, minHeight: sizes.minTap, justifyContent: 'center' },
  // In the middle while they fit, from the left once they scroll.
  row: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  pressed: { opacity: 0.7 },
}));
