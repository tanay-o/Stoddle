// SPDX-License-Identifier: AGPL-3.0-or-later
/** The dial's part in the walkthroughs: its targets, its fan, its resting gems, and the intro. */
import React, { useEffect } from 'react';
import { ScrollView } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { INTRO, REST_MS } from '../../src/domain/dial';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { NavDial, resetDialIntro } from '../../src/features/NavDial';
import {
  DialPageGemsProvider,
  useDialPageGems,
} from '../../src/features/dialPageGems';
import { tabGems } from '../../src/features/tabGems';
import type { TabName } from '../../src/features/tabBadges';
import {
  WalkthroughTargetsProvider,
  useWalkthroughTargets,
} from '../../src/features/walkthrough/targets';
import type { TargetRegistry } from '../../src/features/walkthrough/targets';
import {
  WalkthroughWait,
  resetWalkthroughIntro,
  useIntroWait,
  useWalkthroughVisit,
} from '../../src/features/walkthrough/useWalkthroughVisit';
import { useWalkthroughs } from '../../src/stores/walkthroughs';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const NAMES: TabName[] = ['Log', 'Circles', 'Messages', 'Events', 'Me'];

/** Log's first screen: its base gems round the dial, and its visit. */
function LogHome() {
  useDialPageGems(
    { addListener: () => () => {} },
    tabGems('Log', { scan: () => {}, add: () => {} }),
  );
  useWalkthroughVisit('LogHome');
  return <ScrollView />;
}

let registry: TargetRegistry | null = null;
function Probe() {
  const found = useWalkthroughTargets();
  useEffect(() => {
    registry = found;
  }, [found]);
  return null;
}

function Tabs({ intro }: { intro: boolean }) {
  const { wait, introShown } = useIntroWait(true, intro);
  const routes = NAMES.map(name => ({ key: `${name}-key`, name }));
  const props = {
    state: {
      key: 'tabs-key',
      index: 0,
      routes,
      routeNames: NAMES,
      type: 'tab',
      stale: false,
      history: [],
      preloadedRouteKeys: [],
    },
    navigation: {
      emit: jest.fn(() => ({ defaultPrevented: false })),
      dispatch: jest.fn(),
    },
    descriptors: Object.fromEntries(routes.map(r => [r.key, { options: {} }])),
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as BottomTabBarProps;
  return (
    <WalkthroughWait.Provider value={wait}>
      <LogHome />
      <NavDial
        {...props}
        badges={{}}
        plays={{}}
        intro={intro}
        onIntroShown={introShown}
      />
    </WalkthroughWait.Provider>
  );
}

async function setup(intro = false) {
  await render(
    <GestureHandlerRootView>
      <DialPageGemsProvider>
        <WalkthroughTargetsProvider>
          <Probe />
          <Tabs intro={intro} />
        </WalkthroughTargetsProvider>
      </DialPageGemsProvider>
    </GestureHandlerRootView>,
  );
  await act(async () => {});
}

beforeEach(() => {
  resetDialIntro();
  resetWalkthroughIntro();
  registry = null;
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({ ...NEW_MEMORY, loaded: true });
});

afterEach(() => {
  jest.useRealTimers();
});

test('the dial registers dial, gems.scan and gems.add rectangles', async () => {
  await setup();
  const rects = registry!.rects;
  for (const id of ['dial', 'fan', 'gems.page', 'gems.scan', 'gems.add']) {
    expect(rects.get(id)).toEqual(
      expect.objectContaining({
        width: expect.any(Number),
        height: expect.any(Number),
      }),
    );
  }
  const dial = rects.get('dial')!;
  const page = rects.get('gems.page')!;
  const scan = rects.get('gems.scan')!;
  // The gems sit above the dial, inside the box round them all.
  expect(scan.y).toBeLessThan(dial.y);
  expect(scan.x).toBeGreaterThanOrEqual(page.x);
  expect(scan.y + scan.height).toBeLessThanOrEqual(page.y + page.height);
});

test('basics waits for the launch intro and starts once it ends', async () => {
  jest.useFakeTimers();
  await setup(true);
  expect(useWalkthroughs.getState().active).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(INTRO.fanAt + 100);
  });
  expect(useWalkthroughs.getState().active).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(INTRO.doneAt);
  });
  expect(useWalkthroughs.getState().active).toBe('basics');
});

test('without an intro, basics starts at once', async () => {
  await setup(false);
  expect(useWalkthroughs.getState().active).toBe('basics');
});

test('a fan step opens the fan and leaving it closes it', async () => {
  await setup();
  expect(registry!.fan).not.toBeNull();
  await act(async () => {
    registry!.fan!(true);
  });
  const dim = () => screen.getByTestId('nav-dial-dim').props.pointerEvents;
  expect(dim()).toBe('auto');
  await act(async () => {
    registry!.fan!(false);
  });
  expect(dim()).toBe('none');
});

test("resting gems don't fade while a walkthrough shows", async () => {
  jest.useFakeTimers();
  await setup();
  expect(useWalkthroughs.getState().active).toBe('basics');
  await act(async () => {
    jest.advanceTimersByTime(REST_MS + 10);
  });
  expect(screen.getByRole('button', { name: 'Scan a book' })).toBeTruthy();
  // Once it ends, they rest as usual and then fade.
  await act(async () => {
    useWalkthroughs.setState({ active: null });
  });
  await act(async () => {
    jest.advanceTimersByTime(REST_MS + 10);
  });
  expect(screen.queryByRole('button', { name: 'Scan a book' })).toBeNull();
});
