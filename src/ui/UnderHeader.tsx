// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lines about the whole screen (Bluetooth is off) under a see-through header, with the page below
 * them. While there are any, they make the room the header needs, so the page's `PageScroll` is
 * told that nothing covers it. The page stays mounted as lines come and go.
 */
import React, { useContext } from 'react';
import { View } from 'react-native';
import { HeaderHeightContext } from '@react-navigation/elements';

export function UnderHeader({
  shown,
  lines,
  children,
}: {
  /** Whether `lines` draws anything now. */
  shown: boolean;
  lines: React.ReactNode;
  children: React.ReactNode;
}) {
  const header = useContext(HeaderHeightContext) ?? 0;
  const room = { paddingTop: shown ? header : 0 };
  return (
    <HeaderHeightContext.Provider value={shown ? 0 : header}>
      <View testID="under-header" style={room}>
        {lines}
      </View>
      {children}
    </HeaderHeightContext.Provider>
  );
}
