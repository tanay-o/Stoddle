// SPDX-License-Identifier: AGPL-3.0-or-later
/** Changing tabs with a swipe in from the screen's edge (1.2, F19), over real navigators. */
import React, { useEffect, useState } from 'react';
import { Animated, Platform, Text } from 'react-native';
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
import { tabMotion, useTabSwipe } from '../../src/features/tabSwipe';
import type { Slide } from '../../src/features/tabSwipe';
import { useSlide } from '../../src/features/useSlide';
import { useLogPage } from '../../src/stores/logPage';
import { haptics } from '../../src/ui/haptics';
import { TAB_FADE } from '../../src/ui/navigation';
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
  const slide = useSlide();
  return (
    <Tab.Navigator
      initialRouteName="Log"
      screenLayout={dialTabLayout}
      screenOptions={({ route }) => ({
        ...tabMotion(slide, route.name, 390, false),
        headerShown: false,
      })}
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

describe('how the pages move', () => {
  const x = (slide: Slide, tab: string, progress: number) => {
    const { sceneStyleInterpolator } = tabMotion(slide, tab, 390, false);
    const { sceneStyle } = sceneStyleInterpolator!({
      current: { progress: new Animated.Value(progress) },
    });
    const [{ translateX }] = (
      sceneStyle as unknown as {
        transform: [{ translateX: { __getValue(): number } }];
      }
    ).transform;
    return translateX.__getValue();
  };
  const pairs = NAMES.flatMap(from =>
    NAMES.filter(to => to !== from).map(to => [from, to] as const),
  );

  test.each(pairs)(
    '%s to %s: the new page comes from the side of the swipe, whichever comes first in the navigator',
    (from, to) => {
      for (const edge of ['left', 'right'] as const) {
        const side = edge === 'right' ? 390 : -390;
        for (const end of [-1, 1]) {
          expect(x({ from, to, edge }, to, end)).toBe(side);
          expect(x({ from, to, edge }, from, end)).toBe(-side);
        }
        expect(x({ from, to, edge }, to, 0)).toBe(0);
      }
    },
  );

  test('a tab chosen on the dial fades as before, and so do the others', () => {
    expect(tabMotion(null, 'Log', 390, false)).toBe(TAB_FADE);
    const slide: Slide = { from: 'Log', to: 'Me', edge: 'right' };
    expect(tabMotion(slide, 'Events', 390, false)).toBe(TAB_FADE);
    expect(tabMotion(slide, 'Me', 390, true).animation).toBe('fade');
  });
});
