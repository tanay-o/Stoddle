// SPDX-License-Identifier: AGPL-3.0-or-later
/** Changing tabs with a swipe in from the screen's edge (1.2, F19), over real navigators. */
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import * as Reanimated from 'react-native-reanimated';

import { NavDial } from '../../src/features/NavDial';
import {
  DialPageGemsProvider,
  dialTabLayout,
} from '../../src/features/dialPageGems';
import { TAB_ROOTS } from '../../src/features/tabGems';
import type { TabName } from '../../src/features/tabBadges';
import {
  TAB_SCENES,
  sweepLeft,
  tabMove,
  useTabSwipe,
} from '../../src/features/tabSwipe';
import type { Slide } from '../../src/features/tabSwipe';
import { useSlide } from '../../src/features/useSlide';
import { useLogPage } from '../../src/stores/logPage';
import { haptics } from '../../src/ui/haptics';
import type { Edge } from '../../src/domain/edgeSwipe';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

/** The navigator's own order, which is not the dial's. */
const NAMES: TabName[] = ['Log', 'Circles', 'Messages', 'Events', 'Me'];
const DIAL: TabName[] = ['Log', 'Messages', 'Circles', 'Events', 'Me'];

const nav = createNavigationContainerRef();
const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const stacks = Object.fromEntries(
  NAMES.map(tab => [
    tab,
    () => (
      <Stack.Navigator>
        <Stack.Screen name={TAB_ROOTS[tab]}>
          {() => <Text>{`root ${tab}`}</Text>}
        </Stack.Screen>
        <Stack.Screen name="Sub">{() => <Text>sub</Text>}</Stack.Screen>
      </Stack.Navigator>
    ),
  ]),
) as Record<TabName, () => React.JSX.Element>;

const pressed = jest.fn();

function Tabs({ gems }: { gems: TabName[] }) {
  useSlide();
  return (
    <Tab.Navigator
      initialRouteName="Log"
      screenLayout={dialTabLayout}
      screenOptions={{ ...TAB_SCENES, headerShown: false }}
      screenListeners={({ route }) => ({
        tabPress: () => pressed(route.name),
      })}
      // eslint-disable-next-line react/no-unstable-nested-components
      tabBar={(props: BottomTabBarProps) => (
        <NavDial {...props} gems={gems} badges={{}} plays={{}} />
      )}
    >
      {NAMES.map(tab => (
        <Tab.Screen key={tab} name={tab} component={stacks[tab]} />
      ))}
    </Tab.Navigator>
  );
}

function App({ gems = DIAL }: { gems?: TabName[] }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <GestureHandlerRootView>
      <NavigationContainer ref={nav}>
        {ready ? (
          <DialPageGemsProvider>
            <Tabs gems={gems} />
          </DialPageGemsProvider>
        ) : null}
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}

const settle = () => act(async () => {});
const currentTab = () => {
  const state = nav.getRootState()!;
  return state.routes[state.index].name;
};

async function start(gems?: TabName[]) {
  await render(<App gems={gems} />);
  await settle();
}

async function swipe(
  from: Edge,
  { moved = 300, end = State.END }: { moved?: number; end?: State } = {},
) {
  const way = from === 'left' ? 1 : -1;
  await act(async () => {
    fireGestureHandler(getByGestureTestId(`tab-${currentTab()}-${from}`), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: way * 8 },
      { state: State.ACTIVE, translationX: way * moved },
      { state: end, translationX: way * moved, velocityX: 0 },
    ]);
  });
  await settle();
}

beforeEach(() => {
  pressed.mockClear();
  sweepLeft.value = '';
  useTabSwipe.setState({ around: null, slide: null, sweep: null });
  useLogPage.setState({ open: null, minimized: false, leave: null });
});
afterEach(() => jest.restoreAllMocks());

test('the right edge goes to the next tab on the dial and the left edge to the one before', async () => {
  await start();
  const seen = [currentTab()];
  for (let i = 0; i < 4; i++) {
    await swipe('right');
    seen.push(currentTab());
  }
  expect(seen).toEqual(DIAL);
  for (let i = 0; i < 4; i++) {
    await swipe('left');
    seen.push(currentTab());
  }
  expect(seen.slice(5)).toEqual(['Events', 'Circles', 'Messages', 'Log']);
});

test('it follows your own order, and leaves out a tab that is not on the dial', async () => {
  await start(['Me', 'Log', 'Events']);
  await swipe('right');
  expect(currentTab()).toBe('Events');
  await swipe('left');
  await swipe('left');
  expect(currentTab()).toBe('Me');
});

test('it is a tab press, as on the dial', async () => {
  await start();
  await swipe('right');
  expect(pressed.mock.calls).toEqual([['Messages']]);
});

test('at both ends nothing changes, with a light tap in the hand', async () => {
  const tap = jest.spyOn(haptics, 'swipe').mockImplementation(() => {});
  await start(['Log', 'Me']);
  await swipe('left');
  expect(currentTab()).toBe('Log');
  expect(tap).toHaveBeenCalledTimes(1);
  await swipe('right');
  await swipe('right');
  expect(currentTab()).toBe('Me');
  expect(tap).toHaveBeenCalledTimes(2);
  expect(useTabSwipe.getState().sweep).toBeNull();
});

test('a short, slow swipe changes nothing', async () => {
  await start();
  await swipe('right', { moved: 30 });
  expect(currentTab()).toBe('Log');
  expect(useTabSwipe.getState().slide).toBeNull();
});

test('a touch the system takes away never counts, however far it went', async () => {
  await start();
  await swipe('right', { end: State.CANCELLED });
  expect(currentTab()).toBe('Log');
});

test('not on a page you opened, which has its own way back', async () => {
  await start();
  await act(async () => {
    (nav.navigate as (...args: unknown[]) => void)('Log', { screen: 'Sub' });
  });
  await settle();
  await swipe('right');
  expect(currentTab()).toBe('Log');
  await act(async () => nav.goBack());
  await settle();
  await swipe('right');
  expect(currentTab()).toBe('Messages');
});

test('not while the dial is open', async () => {
  await start();
  await act(async () => {
    fireEvent(screen.getByLabelText('Pages'), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
  });
  expect(useTabSwipe.getState().around).toBeNull();
  await swipe('right');
  expect(currentTab()).toBe('Log');
});

test('a reading session put away goes first, as from the dial', async () => {
  await start();
  const leave = jest.fn((proceed: () => void) => proceed());
  useLogPage.setState({ leave });
  await swipe('right');
  expect(leave).toHaveBeenCalledTimes(1);
  expect(currentTab()).toBe('Messages');
});

test('off on Android until it is tried on a phone', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await start();
  await swipe('right');
  expect(currentTab()).toBe('Log');
});

test('with Reduce Motion the tab changes, and the dial has no colours', async () => {
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
  const sweeps = jest.spyOn(useTabSwipe.getState(), 'setSweep');
  await start();
  await swipe('right');
  expect(currentTab()).toBe('Messages');
  expect(sweeps).not.toHaveBeenCalledWith(expect.anything());
});

test('the button never keeps a swipe’s logos once another tab is reached on the dial', async () => {
  await start();
  await act(async () =>
    useTabSwipe.setState({
      sweep: { id: -1, from: 'Log', to: 'Messages', closing: true },
    }),
  );
  await act(async () => (nav.navigate as (n: string) => void)('Me'));
  await settle();
  expect(useTabSwipe.getState().sweep).toBeNull();
  expect(screen.queryByTestId('dial-swipe')).toBeNull();
});

test('nor when Log reading asks first and you stay, then swipe again', async () => {
  await start();
  useLogPage.setState({ leave: jest.fn() });
  await swipe('right');
  expect(currentTab()).toBe('Log');
  expect(useTabSwipe.getState().sweep).toBeNull();
  useLogPage.setState({ leave: null });
  for (const tab of ['Messages', 'Circles']) {
    await swipe('right');
    expect(currentTab()).toBe(tab);
    expect(useTabSwipe.getState().sweep).toBeNull();
  }
});

test('nor after a quick left and right, ending in one called off', async () => {
  await start();
  await swipe('right');
  await swipe('left');
  await swipe('right', { moved: 30 });
  await swipe('right');
  await swipe('right', { moved: 30 });
  await screen.rerender(<App />);
  await settle();
  expect(currentTab()).toBe('Messages');
  expect(screen.queryByTestId('dial-swipe')).toBeNull();
});

describe('how the pages move', () => {
  const pairs = NAMES.flatMap(from =>
    NAMES.filter(to => to !== from).map(to => [from, to] as const),
  );

  test.each(pairs)(
    '%s to %s: the new page comes from the side of the swipe, whichever comes first in the navigator',
    (from, to) => {
      for (const edge of ['left', 'right'] as const) {
        const side = edge === 'right' ? 1 : -1;
        const slide: Slide = { from, to, edge };
        expect(tabMove(slide, to, true, false)).toMatchObject({
          from: side,
          to: 0,
          fades: false,
        });
        const goes = tabMove(slide, from, false, false);
        expect(goes).toMatchObject({ to: -side, fades: false });
        expect(goes.from).toBe(0);
      }
    },
  );

  test('a tab chosen on the dial fades, and so does a swipe with Reduce Motion', () => {
    const slide: Slide = { from: 'Log', to: 'Me', edge: 'right' };
    expect(tabMove(null, 'Log', true, false).fades).toBe(true);
    // Going back by the dial just after a swipe: Me leaves, though the slide says it comes.
    expect(tabMove(slide, 'Me', false, false).fades).toBe(true);
    const quick = tabMove(slide, 'Me', true, true);
    expect(quick.fades).toBe(true);
    expect(quick.ms).toBeLessThan(tabMove(null, 'Me', true, false).ms);
  });

  test('the navigator itself never hides or moves a page', () => {
    expect(TAB_SCENES.sceneStyleInterpolator()).toEqual({ sceneStyle: {} });
  });

  /** Where each opened tab's page is, once drawn again. */
  async function places() {
    await screen.rerender(<App />);
    await settle();
    return Object.fromEntries(
      NAMES.flatMap(tab => {
        const page = screen.queryByTestId(`tab-scene-${tab}`, {
          includeHiddenElements: true,
        });
        if (!page) return [];
        const { opacity, transform } = StyleSheet.flatten(page.props.style);
        return [[tab, { opacity, x: transform[0].translateX }]];
      }),
    );
  }

  test('the page in front is always fully shown and in its place, by swipe and by dial', async () => {
    await start();
    const check = async () => {
      const now = await places();
      const { [currentTab()]: front, ...others } = now;
      expect(front).toEqual({ opacity: 1, x: 0 });
      for (const other of Object.values(others)) expect(other.opacity).toBe(0);
    };
    await check();
    for (const edge of ['right', 'right', 'left', 'right', 'right'] as const) {
      await swipe(edge);
      await check();
    }
    for (const tab of ['Log', 'Messages', 'Me'] as const) {
      useTabSwipe.setState({ slide: null });
      await act(async () => (nav.navigate as (n: string) => void)(tab));
      await settle();
      await check();
    }
    await swipe('left');
    await check();
  });
});
