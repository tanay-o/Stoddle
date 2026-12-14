// SPDX-License-Identifier: AGPL-3.0-or-later
/** For screen tests (0.12.0): a screen's gems drawn as plain buttons, as the dial would show them. */
import React from 'react';
import { Text } from 'react-native';

import {
  DialPageGemsProvider,
  useCurrentPageGems,
} from '../src/features/dialPageGems';

function Gems() {
  const page = useCurrentPageGems();
  return (
    <>
      {page?.gems.map(g => (
        <Text
          key={g.key}
          accessibilityRole="button"
          accessibilityLabel={g.label}
          onPress={g.onPress}
        >
          {g.label}
        </Text>
      ))}
    </>
  );
}

/** Wraps a screen so its gems show beside it. */
export function WithGems({ children }: { children: React.ReactNode }) {
  return (
    <DialPageGemsProvider>
      {children}
      <Gems />
    </DialPageGemsProvider>
  );
}
