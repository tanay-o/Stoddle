// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view is a modal, and every screen pushed after a modal is one too
 * (`getModalRouteKeys` in native-stack). On iPhone such a screen's native header has no back
 * button, so a screen the book opens needs a way back of its own.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  BLOOM_OPTIONS,
  OVER_THE_BOOK,
  bloomListOptions,
} from '../../src/features/me/bloom/bloomOptions';
import {
  BOOK_VIEW_OPTIONS,
  EDIT_BOOK_OPTIONS,
} from '../../src/features/log/bookViewOptions';
import { BackBar } from '../../src/ui/BackButton';
import { useNavigationStyles } from '../../src/ui/navigation';
import { spacing } from '../../src/ui/theme';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

test('Bloom draws its own header, and opens over the book as the book view does', () => {
  expect(BLOOM_OPTIONS.headerShown).toBe(false);
  expect(
    bloomListOptions({ route: { params: { list: 'earn' } } }).headerShown,
  ).toBe(false);
  expect(OVER_THE_BOOK.presentation).toBe('containedTransparentModal');
});

test('Edit book draws its own header, and opens over the book as the book view does', () => {
  // A sheet left to native-stack covers the dial on iPhone, and its header had no way back.
  expect(EDIT_BOOK_OPTIONS.headerShown).toBe(false);
  expect(EDIT_BOOK_OPTIONS.presentation).toBe(OVER_THE_BOOK.presentation);
});

const Stack = createNativeStackNavigator<{ Book: undefined; Lend: undefined }>();

function Over() {
  const { stackScreenOptions, solidHeader } = useNavigationStyles();
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="Book" options={BOOK_VIEW_OPTIONS}>
        {({ navigation }) => (
          <Text onPress={() => navigation.navigate('Lend')}>Lend it</Text>
        )}
      </Stack.Screen>
      <Stack.Screen name="Lend" options={{ ...solidHeader, title: 'Lend' }}>
        {() => <Text>Lend page</Text>}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

test('a page pushed over the book view has the arrow, back to the book', async () => {
  await render(
    <NavigationContainer>
      <Over />
    </NavigationContainer>,
  );
  await act(async () => fireEvent.press(screen.getByText('Lend it')));
  expect(screen.getByText('Lend page')).toBeTruthy();
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(screen.queryByText('Lend page')).toBeNull();
  expect(screen.getByText('Lend it')).toBeTruthy();
});

test('a page’s own bar sits under the status bar, and can wait', async () => {
  const onPress = jest.fn();
  const { rerender } = await render(<BackBar top={47} onPress={onPress} />);
  expect(
    StyleSheet.flatten(screen.getByTestId('back-bar').props.style),
  ).toMatchObject({ paddingTop: 47, paddingHorizontal: spacing.md });
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(onPress).toHaveBeenCalledTimes(1);
  await rerender(<BackBar onPress={onPress} disabled />);
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
});
