// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dial over real navigators: what a lazily opened tab's navigation state looks like decides
 * whether a second-ring pick can find that tab's screen, which a hand-made state can't show.
 */
import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { NavDial } from '../../src/features/NavDial';
import {
  DialPageGemsProvider,
  dialTabLayout,
  useDialPageGems,
} from '../../src/features/dialPageGems';
import { TAB_GEMS, tabGems } from '../../src/features/tabGems';
import { tabLabel } from '../../src/features/tabBadges';
import type { TabName } from '../../src/features/tabBadges';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const NAMES: TabName[] = ['Log', 'Circles', 'Messages', 'Events', 'Me'];
const ROOTS: Record<TabName, string> = {
  Log: 'LogHome',
  Circles: 'CirclesList',
  Messages: 'MessagesHome',
  Events: 'EventsList',
  Me: 'MeHome',
};

const ran = jest.fn();
const nav = createNavigationContainerRef();

type StubNavigation = Parameters<typeof useDialPageGems>[0] & {
  navigate(name: string, params?: object): void;
};

/** A tab's first screen: its gems each go to a sub-screen that names them. */
function rootScreen(tab: TabName) {
  return function Root({ navigation }: { navigation: unknown }) {
    const at = navigation as StubNavigation;
    useDialPageGems(
      at,
      tabGems(
        tab,
        Object.fromEntries(
          TAB_GEMS[tab].map(gem => [
            gem.key,
            () => {
              ran(`${tab}:${gem.key}`);
              at.navigate('Sub', { from: `${tab}:${gem.key}` });
            },
          ]),
        ),
      ),
    );
    return <Text>{`root ${tab}`}</Text>;
  };
}

function Sub({ route }: { route: { params?: { from?: string } } }) {
  return <Text>{`sub ${route.params?.from ?? ''}`}</Text>;
}

/** A sub-screen with a gem of its own. */
function Deep({ navigation }: { navigation: unknown }) {
  useDialPageGems(navigation as StubNavigation, [
    {
      key: 'deep',
      label: 'Deep gem',
      Icon: TAB_GEMS.Log[0].Icon,
      onPress: () => ran('deep'),
    },
  ]);
  return <Text>deep</Text>;
}

/** A sub-screen with no gems, as a circle's chat has none. */
function Bare() {
  return <Text>bare</Text>;
}

const Stack = createNativeStackNavigator();
const stacks = Object.fromEntries(
  NAMES.map(tab => {
    const Root = rootScreen(tab);
    return [
      tab,
      function TabStack() {
        return (
          <Stack.Navigator>
            <Stack.Screen name={ROOTS[tab]} component={Root} />
            <Stack.Screen name="Sub" component={Sub} />
            <Stack.Screen name="Deep" component={Deep} />
            <Stack.Screen name="Bare" component={Bare} />
            <Stack.Screen name="Direct" component={Bare} />
          </Stack.Navigator>
        );
      },
    ];
  }),
) as Record<TabName, () => React.JSX.Element>;

const Tab = createBottomTabNavigator();

const renderDial = (props: BottomTabBarProps) => (
  <NavDial {...props} badges={{}} plays={{}} />
);

/** As in `App`: the container is up before the tabs mount. */
function App() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <GestureHandlerRootView>
      <NavigationContainer ref={nav}>
        {ready ? (
          <DialPageGemsProvider>
            <Tab.Navigator
              initialRouteName="Log"
              screenLayout={dialTabLayout}
              screenOptions={{ headerShown: false }}
              tabBar={renderDial}
            >
              {NAMES.map(tab => (
                <Tab.Screen key={tab} name={tab} component={stacks[tab]} />
              ))}
            </Tab.Navigator>
          </DialPageGemsProvider>
        ) : null}
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}

const settle = () => act(async () => {});

const go = (tab: string, params?: object) =>
  act(async () => {
    (nav.navigate as (...args: unknown[]) => void)(tab, params);
  });

const dialAction = (actionName: string) =>
  act(async () => {
    fireEvent(screen.getByLabelText('Pages'), 'accessibilityAction', {
      nativeEvent: { actionName },
    });
  });

const currentTab = () => {
  const state = nav.getRootState()!;
  return state.routes[state.index].name;
};

async function start() {
  await render(<App />);
  await settle();
}

/** Taps the dial open, holds `tab`'s gem until its sub-gems come out, and taps the one called `label`. */
async function pickLabel(tab: TabName, label: string) {
  await dialAction('activate');
  await act(async () => {
    fireEvent(screen.getByRole('button', { name: tabLabel(tab) }), 'longPress');
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: label }));
  });
  await settle();
}

/** The same, for gem `key` of the tab's base gems. */
const pick = (tab: TabName, key: string) =>
  pickLabel(tab, TAB_GEMS[tab].find(g => g.key === key)!.label);

function expectRan(tab: TabName, key: string) {
  expect(currentTab()).toBe(tab);
  expect(ran.mock.calls).toEqual([[`${tab}:${key}`]]);
  expect(screen.getByText(`sub ${tab}:${key}`)).toBeTruthy();
}

beforeEach(() => ran.mockClear());

const EVERY = NAMES.flatMap(tab =>
  TAB_GEMS[tab].map(gem => [tab, gem.key] as const),
);

test.each(EVERY.filter(([tab]) => tab !== 'Log'))(
  'right after launch, %s’s “%s” goes to the tab and then runs',
  async (tab, key) => {
    await start();
    await pick(tab, key);
    expectRan(tab, key);
  },
);

test.each(TAB_GEMS.Log.map(g => g.key))(
  'Log’s “%s” still runs from another tab straight after launch',
  async key => {
    await start();
    await go('Me');
    await pick('Log', key);
    expectRan('Log', key);
  },
);

test('a tab visited but never navigated inside still runs its gem', async () => {
  await start();
  await go('Circles');
  await go('Log');
  await pick('Circles', 'join');
  expectRan('Circles', 'join');
});

test('a tab left on a sub-screen offers that screen’s gems', async () => {
  await start();
  await go('Circles');
  await go('Circles', { screen: 'Deep' });
  await go('Log');
  await pickLabel('Circles', 'Deep gem');
  expect(currentTab()).toBe('Circles');
  expect(ran.mock.calls).toEqual([['deep']]);
});

test('a tab first opened straight onto a screen with no gems still runs its base gem', async () => {
  await start();
  await go('Circles', { screen: 'Bare' });
  await go('Log');
  await pick('Circles', 'create');
  expectRan('Circles', 'create');
});

test('the screen-reader actions go to a tab and then run its gem', async () => {
  await start();
  await dialAction('go Messages');
  await settle();
  await dialAction('gem compose');
  await settle();
  expectRan('Messages', 'compose');
});

const dial = () => screen.queryByLabelText('Pages');

test('the dial stays on the Messages list, and is hidden in a conversation', async () => {
  await start();
  await go('Messages');
  await settle();
  expect(dial()).not.toBeNull();
  await go('Messages', { screen: 'Direct' });
  await settle();
  expect(dial()).toBeNull();
  // A person's page opened from the conversation has its Message gem on the dial.
  await go('Messages', { screen: 'Deep' });
  await settle();
  expect(dial()).not.toBeNull();
  await act(async () => nav.goBack());
  await settle();
  expect(dial()).toBeNull();
  await act(async () => nav.goBack());
  await settle();
  expect(dial()).not.toBeNull();
});

test('a conversation opened from another tab, before Messages was, has no dial', async () => {
  await start();
  await go('Messages', { screen: 'Direct', initial: false });
  await settle();
  expect(dial()).toBeNull();
});

test('tapped open, a tab is chosen and its gems then rest round the dial and run', async () => {
  await start();
  await dialAction('activate');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Me' }));
  });
  await settle();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Your code' }));
  });
  await settle();
  expectRan('Me', 'code');
});

test('going back to a tab after a second-ring pick keeps the screen it was left on', async () => {
  await start();
  await pick('Circles', 'create');
  await dialAction('go Log');
  await settle();
  await dialAction('go Circles');
  await settle();
  expect(currentTab()).toBe('Circles');
  expect(screen.getByText('sub Circles:create')).toBeTruthy();
  const circles = nav.getRootState()!.routes.find(r => r.name === 'Circles')!;
  expect(circles.state!.routes.map(r => r.name)).toEqual([
    'CirclesList',
    'Sub',
  ]);
});
