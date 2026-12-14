// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A link into a tab nothing has opened yet must keep that tab's first page underneath. Without it
 * the linked page is the tab's only one: no back arrow, and only a restart gets out.
 */
import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { goTo, navigationRef } from '../../src/features/navigationRef';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const page = (name: string) => () => <Text>{`page ${name}`}</Text>;
const Home = page('MeHome');
const Bloom = page('Bloom');
const Log = page('Log');

const Me = () => (
  <Stack.Navigator>
    <Stack.Screen name="MeHome" component={Home} />
    <Stack.Screen name="Bloom" component={Bloom} />
  </Stack.Navigator>
);

const app = () =>
  render(
    <NavigationContainer ref={navigationRef}>
      <Tab.Navigator>
        <Tab.Screen name="Log" component={Log} />
        <Tab.Screen name="Me" component={Me} />
      </Tab.Navigator>
    </NavigationContainer>,
  );

/** The Me tab's stack, as screen names. */
const meStack = () =>
  navigationRef
    .getRootState()!
    .routes.find(r => r.name === 'Me')
    ?.state?.routes.map(r => r.name);

test('a link into an unopened tab keeps its first page underneath', async () => {
  await app();
  await act(async () => goTo('Me', 'Bloom'));
  expect(meStack()).toEqual(['MeHome', 'Bloom']);
  await act(async () => navigationRef.goBack());
  expect(meStack()).toEqual(['MeHome']);
  expect(screen.getByText('page MeHome')).toBeTruthy();
});

test('a link to an unopened tab’s first page adds it once', async () => {
  await app();
  await act(async () => goTo('Me', 'MeHome'));
  expect(meStack()).toEqual(['MeHome']);
});

// The app's TypeScript has no Node types; this test only needs these.
declare const __dirname: string;
const fs = require('fs') as {
  readdirSync(
    dir: string,
    options: { withFileTypes: true },
  ): { name: string; isDirectory(): boolean }[];
  readFileSync(file: string, encoding: 'utf8'): string;
};

/** Every source file under `dir`. */
function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const at = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sources(at);
    return /\.tsx?$/.test(entry.name) ? [at] : [];
  });
}

test('every jump into a tab goes through nested()', () => {
  const raw = /navigate\(\s*'(Log|Circles|People|Events|Me)',\s*\{\s*screen:/;
  const found = sources(`${__dirname}/../../src`).filter(file =>
    raw.test(fs.readFileSync(file, 'utf8')),
  );
  expect(found).toEqual([]);
});
