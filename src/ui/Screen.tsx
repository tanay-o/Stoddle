// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Edge } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';

import { makeStyles } from './theme';

interface Props {
  children: ReactNode;
  /** Screens without a header or tab bar need the top and bottom kept clear of the notch and home bar. */
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  background?: string;
}

/** A full screen that stays inside the phone's safe area on both platforms. */
export function Screen({
  children,
  edges = ['top', 'bottom', 'left', 'right'],
  style,
  background,
}: Props) {
  const styles = useStyles();
  return (
    <SafeAreaView
      edges={edges}
      style={[
        styles.screen,
        background ? { backgroundColor: background } : null,
        style,
      ]}
    >
      {children}
    </SafeAreaView>
  );
}

const useStyles = makeStyles(colors => ({
  screen: { flex: 1, backgroundColor: colors.paper },
}));
