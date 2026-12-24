// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The tabs and strips that stick out of a book on Shelf (1.2), behind its flat cover. They are where
 * the 3D book has them, so nothing jumps as it flies.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { BookTab } from '../domain/bookTabs';
import { flatTabs } from '../domain/bookTabs';
import { stationeryColour } from '../domain/stationery';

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
      {flatTabs(tabs, { width, height }).map(tab => (
        <View
          key={tab.key}
          style={[
            styles.tab,
            {
              left: tab.left,
              top: tab.top,
              width: tab.width,
              height: tab.height,
              borderRadius: Math.min(tab.width, tab.height) * ROUND,
              backgroundColor: stationeryColour(tab.item.colour).hex,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ tab: { position: 'absolute' } });
