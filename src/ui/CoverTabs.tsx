// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What sticks out of a book on Shelf (1.2), behind its flat cover: tabs, strips, and notes in their
 * own shape. They are where the 3D book has them, so nothing jumps as it flies.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { BookTab } from '../domain/bookTabs';
import { flatTabs } from '../domain/bookTabs';
import { NOTE_SHAPES, stationeryColour } from '../domain/stationery';

const ROUND = 0.2;

export function CoverTabs({
  tabs,
  width,
  height,
}: {
  tabs: readonly BookTab[];
  width: number;
  height: number;
}) {
  return (
    <View
      testID="cover-tabs"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {flatTabs(tabs, { width, height }).map(tab => {
        const { hex } = stationeryColour(tab.item.colour);
        const place = {
          left: tab.left,
          top: tab.top,
          width: tab.width,
          height: tab.height,
        };
        return tab.item.kind === 'note' && tab.view ? (
          <View key={tab.key} style={[styles.tab, place]}>
            <Svg
              width={tab.width}
              height={tab.height}
              viewBox={tab.view.join(' ')}
              preserveAspectRatio="none"
            >
              <Path
                testID="cover-note"
                d={NOTE_SHAPES[tab.item.shape].path}
                fill={hex}
              />
            </Svg>
          </View>
        ) : (
          <View
            key={tab.key}
            style={[
              styles.tab,
              place,
              {
                borderRadius: Math.min(tab.width, tab.height) * ROUND,
                backgroundColor: hex,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({ tab: { position: 'absolute' } });
