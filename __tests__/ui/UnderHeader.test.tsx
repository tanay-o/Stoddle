// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { HeaderHeightContext } from '@react-navigation/elements';
import { render, screen } from '@testing-library/react-native';

import { PageScroll } from '../../src/ui/PageScroll';
import { UnderHeader } from '../../src/ui/UnderHeader';

const HEADER = 88;
const mounted = jest.fn();

function Page() {
  React.useEffect(() => mounted(), []);
  return <PageScroll testID="page" contentContainerStyle={{ padding: 16 }} />;
}
const view = (shown: boolean) => (
  <HeaderHeightContext.Provider value={HEADER}>
    <UnderHeader
      shown={shown}
      lines={shown ? <Text>Bluetooth is off</Text> : null}
    >
      <Page />
    </UnderHeader>
  </HeaderHeightContext.Provider>
);
const above = (id: string, prop: 'style' | 'contentContainerStyle') =>
  StyleSheet.flatten(screen.getByTestId(id).props[prop]).paddingTop;

afterEach(() => jest.restoreAllMocks());

test('a line starts below the header, and the page under it adds no second room', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(view(false));
  expect(above('under-header', 'style')).toBe(0);
  expect(above('page', 'contentContainerStyle')).toBe(16 + HEADER);

  await screen.rerender(view(true));
  expect(above('under-header', 'style')).toBe(HEADER);
  expect(above('page', 'contentContainerStyle')).toBeUndefined();
  // The page is the same one, so it keeps its place.
  expect(mounted).toHaveBeenCalledTimes(1);
});
