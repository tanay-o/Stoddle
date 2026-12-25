// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import {
  AccessibilityInfo,
  Dimensions,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { trigger } from 'react-native-haptic-feedback';

import { INTRO, REST_MS, SUB_GEM_HOLD_MS } from '../../src/domain/dial';
import {
  NavDial,
  dialSceneStyle,
  dialSpace,
  resetDialIntro,
} from '../../src/features/NavDial';
import type { TabBadge, TabName } from '../../src/features/tabBadges';
import {
  DialPageGemsProvider,
  useDialPageGems,
  useDialScroll,
} from '../../src/features/dialPageGems';
import type { PageGem } from '../../src/features/dialPageGems';
import { PencilIcon, PlusIcon } from '../../src/ui/icons';
import { useLibrary } from '../../src/stores/library';
import { useLog } from '../../src/stores/log';
import { useGoalsPage } from '../../src/stores/goalsPage';
import { useLogPage } from '../../src/stores/logPage';

/** A screen that hands the dial its own gems. */
function GemScreen({ gems }: { gems: PageGem[] }) {
  useDialPageGems({ addListener: () => () => {} }, gems, ['#aa0000']);
  const onScroll = useDialScroll();
  return <ScrollView testID="gem-screen-scroll" onScroll={onScroll} />;
}

/** Scrolls the test screen to `y`. */
const scrollTo = (y: number) =>
  act(async () => {
    fireEvent.scroll(screen.getByTestId('gem-screen-scroll'), {
      nativeEvent: { contentOffset: { x: 0, y } },
    });
  });

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const NAMES: TabName[] = ['Circles', 'Log', 'Events', 'Me'];

function setup({
  index = 0,
  badges = {},
  prevented = false,
  options = {},
  intro = false,
  gems,
  fresh,
  pageGems,
  year,
}: {
  year?: { year: number; showing: boolean };
  pageGems?: PageGem[];
  intro?: boolean;
  gems?: TabName[];
  fresh?: TabName[];
  index?: number;
  badges?: Partial<Record<TabName, TabBadge>>;
  prevented?: boolean;
  options?: object;
} = {}) {
  const routes = NAMES.map(name => ({ key: `${name}-key`, name }));
  const emit = jest.fn(() => ({ defaultPrevented: prevented }));
  const dispatch = jest.fn();
  const descriptors = Object.fromEntries(
    routes.map(route => [route.key, { options }]),
  );
  const props = {
    state: {
      key: 'tabs-key',
      index,
      routes,
      routeNames: NAMES,
      type: 'tab',
      stale: false,
      history: [],
      preloadedRouteKeys: [],
    },
    navigation: { emit, dispatch },
    descriptors,
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as BottomTabBarProps;
  const tree = () => (
    <GestureHandlerRootView>
      <DialPageGemsProvider>
        {pageGems ? <GemScreen gems={pageGems} /> : null}
        <NavDial
          {...props}
          badges={badges}
          plays={{}}
          intro={intro}
          gems={gems}
          fresh={fresh}
          year={year}
        />
      </DialPageGemsProvider>
    </GestureHandlerRootView>
  );
  return {
    emit,
    dispatch,
    view: render(tree()),
    /** Draws it again: Jest's Reanimated reads values only on a render. */
    again: () => screen.rerender(tree()),
  };
}

const act$ = (actionName: string) =>
  act(() =>
    fireEvent(screen.getByLabelText('Pages'), 'accessibilityAction', {
      nativeEvent: { actionName },
    }),
  );

/** Long-presses a tab's gem in the tapped-open fan, which brings out its sub-gems. */
const longPress = (name: string) =>
  act(() => fireEvent(screen.getByRole('button', { name }), 'longPress'));

const haptics = () => jest.mocked(trigger).mock.calls.map(call => call[0]);

beforeEach(() => jest.mocked(trigger).mockClear());

test('the dial says which tab is open, and which other tabs have something waiting', async () => {
  const { view } = setup({
    index: 1,
    badges: {
      Circles: { count: 3, spoken: '3 unread', dot: null },
      Log: { count: 0, spoken: '', dot: 'timer running' },
    },
  });
  await view;
  expect(screen.getByLabelText('Pages').props.accessibilityValue).toEqual({
    text: 'Shelf, timer running. Circles, 3 unread',
  });
});

test('swiping up moves to the next tab the way a tab bar would', async () => {
  const { view, emit, dispatch } = setup({ index: 0 });
  await view;
  await act$('increment');
  expect(emit).toHaveBeenCalledWith({
    type: 'tabPress',
    target: 'Log-key',
    canPreventDefault: true,
  });
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'NAVIGATE',
      target: 'tabs-key',
      payload: expect.objectContaining({ name: 'Log' }),
    }),
  );
  expect(trigger).toHaveBeenCalledWith('selection', expect.anything());
});

test('swiping down on the first tab stays put', async () => {
  const { view, emit, dispatch } = setup({ index: 0 });
  await view;
  await act$('decrement');
  expect(emit).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
});

test('a named action goes straight to that tab', async () => {
  const { view, dispatch } = setup();
  await view;
  await act$('go Events');
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({ name: 'Events' }),
    }),
  );
});

test('a listener that prevents the press keeps the tab', async () => {
  const { view, emit, dispatch } = setup({ prevented: true });
  await view;
  await act$('go Me');
  expect(emit).toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
});

test('choosing the open tab only sends the press, so its stack goes back to the start', async () => {
  const { view, emit, dispatch } = setup({ index: 2 });
  await view;
  await act$('go Events');
  expect(emit).toHaveBeenCalledWith(
    expect.objectContaining({ target: 'Events-key' }),
  );
  expect(dispatch).not.toHaveBeenCalled();
});

test('opening the fan offers each tab as a button, and choosing one goes there', async () => {
  const { view, dispatch } = setup({
    badges: { Circles: { count: 120, spoken: '120 unread', dot: null } },
  });
  await view;
  expect(screen.queryByRole('button', { name: 'Shelf' })).toBeNull();

  await act$('activate');
  expect(trigger).toHaveBeenCalledWith('impactMedium', expect.anything());
  expect(
    screen.getByRole('button', { name: 'Circles, 120 unread' }),
  ).toBeTruthy();
  expect(screen.getByText('99+')).toBeTruthy();

  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Shelf' })),
  );
  expect(trigger).toHaveBeenCalledWith('impactLight', expect.anything());
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({ name: 'Log' }),
    }),
  );
  expect(screen.queryByRole('button', { name: 'Shelf' })).toBeNull();
});

test('tapping outside the open fan closes it', async () => {
  const { view, dispatch } = setup();
  await view;
  await act$('activate');
  await act(() => fireEvent.press(screen.getByLabelText('Close pages')));
  expect(screen.queryByRole('button', { name: 'Shelf' })).toBeNull();
  expect(dispatch).not.toHaveBeenCalled();
});

test('Chat hides the dial', async () => {
  const { view } = setup({ options: { tabBarStyle: { display: 'none' } } });
  await view;
  expect(screen.queryByLabelText('Pages')).toBeNull();
  expect(
    screen.queryByTestId('dial-mist', { includeHiddenElements: true }),
  ).toBeNull();
});

test('the mist sits behind the dial, under its dim', async () => {
  const { view } = setup();
  await view;
  const layer = screen.getByTestId('nav-dial-layer');
  expect(layer.children[0]).toBe(
    screen.getByTestId('dial-mist', { includeHiddenElements: true }),
  );
});

test('the dial keeps its space clear above the home indicator', () => {
  // 34 inset + 4 gap below, 64 dial, 8 above.
  expect(dialSpace(34)).toBe(110);
  // No inset: 8 + 4 below.
  expect(dialSpace(0)).toBe(84);
});

test('the dial floats: no bar or strip behind it, and the tabs run the full height', async () => {
  const { view } = setup();
  await view;
  for (const id of ['nav-dial-layer', 'nav-dial-dock']) {
    const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(style.backgroundColor).toBeUndefined();
  }
  // Each tab's scene is plain paper, with no space cut out at the bottom.
  const scene = dialSceneStyle('#EFE6D2');
  expect(scene).toEqual({ backgroundColor: '#EFE6D2' });
  expect(scene.paddingBottom).toBeUndefined();
});

/** A hold at the dial's centre, a turn through each point, then a lift at the last one. */
function holdAndTurn(...points: { x: number; y: number }[]) {
  const centre = { x: 32, y: 32 };
  const last = points[points.length - 1] ?? centre;
  fireGestureHandler(getByGestureTestId('nav-dial-hold'), [
    { state: State.BEGAN, ...centre },
    { state: State.ACTIVE, ...centre },
    ...points.map(point => ({ state: State.ACTIVE, ...point })),
    { state: State.END, ...last },
  ]);
}

test('hold, turn to a tab and lift: the fan ticks on each tab and goes to the last', async () => {
  const { view, dispatch } = setup();
  await view;
  // From the centre (32, 32): far to the left is Circles, then up and a little left is Log.
  await act(async () => holdAndTurn({ x: -80, y: -20 }, { x: 20, y: -60 }));
  const kinds = jest.mocked(trigger).mock.calls.map(call => call[0]);
  expect(kinds).toEqual([
    'impactMedium',
    'selection',
    'selection',
    'impactLight',
  ]);
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({ name: 'Log' }),
    }),
  );
});

test('lifting back at the centre cancels', async () => {
  const { view, dispatch } = setup();
  await view;
  await act(async () => holdAndTurn({ x: 32, y: -60 }, { x: 36, y: 30 }));
  const kinds = jest.mocked(trigger).mock.calls.map(call => call[0]);
  expect(kinds).toEqual(['impactMedium', 'selection', 'soft']);
  expect(dispatch).not.toHaveBeenCalled();
});

test('a quick tap leaves the fan open, and a second tap folds it away', async () => {
  const { view } = setup();
  await view;
  const tap = () =>
    act(async () =>
      fireGestureHandler(getByGestureTestId('nav-dial-tap'), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );
  await tap();
  expect(screen.getByRole('button', { name: 'Events' })).toBeTruthy();
  await tap();
  expect(screen.queryByRole('button', { name: 'Events' })).toBeNull();
});

/** A sideways flick on the closed dial, ending `dx` points away at `vx` points a second. */
function flick(dx: number, vx: number, dy = 0) {
  fireGestureHandler(getByGestureTestId('nav-dial-flick'), [
    { state: State.BEGAN, translationX: 0, translationY: 0, velocityX: 0 },
    {
      state: State.ACTIVE,
      translationX: dx / 2,
      translationY: dy / 2,
      velocityX: vx,
    },
    { state: State.END, translationX: dx, translationY: dy, velocityX: vx },
  ]);
}

test('a flick to the right goes to the next tab, and to the left the one before', async () => {
  const { view, dispatch } = setup({ index: 1 });
  await view;
  await act(async () => flick(40, 600));
  expect(dispatch).toHaveBeenLastCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({ name: 'Events' }),
    }),
  );
  await act(async () => flick(-40, -600));
  expect(dispatch).toHaveBeenLastCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({ name: 'Circles' }),
    }),
  );
  expect(jest.mocked(trigger).mock.calls.map(call => call[0])).toEqual([
    'selection',
    'selection',
  ]);
});

test('a slow or short slide is not a flick, and a flick past the last tab stays put', async () => {
  const { view, dispatch } = setup({ index: 3 });
  await view;
  await act(async () => flick(-40, -100));
  await act(async () => flick(-10, -900));
  await act(async () => flick(40, 900));
  expect(dispatch).not.toHaveBeenCalled();
});

describe('the launch intro', () => {
  /** A tap on the dial, through the same handler a screen reader's activate uses. */
  const tapDial = () => act$('activate');
  /** True once the tabs are offered as buttons: a tap opened the fan from rest. */
  const fanOpen = () =>
    screen.queryByRole('button', { name: 'Events' }) !== null;

  beforeEach(() => {
    resetDialIntro();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  test('it plays through without a buzz, and leaves the dial at rest', async () => {
    const { view } = setup({ intro: true });
    await view;
    await act(() => jest.advanceTimersByTime(INTRO.doneAt + 1));
    expect(trigger).not.toHaveBeenCalled();
    // At rest, a tap opens the fan as usual.
    await tapDial();
    expect(fanOpen()).toBe(true);
  });

  test('a tap on the dial while the tabs are out folds them away at once', async () => {
    const { view } = setup({ intro: true });
    await view;
    await act(() => jest.advanceTimersByTime(INTRO.fanAt + 100));
    await tapDial();
    expect(fanOpen()).toBe(false);
    // Nothing of the intro comes back afterwards.
    await act(() => jest.advanceTimersByTime(INTRO.doneAt));
    await tapDial();
    expect(fanOpen()).toBe(true);
  });

  test('it plays once per launch, not each time the tabs mount', async () => {
    const first = setup({ intro: true });
    const rendered = await first.view;
    await act(() => jest.advanceTimersByTime(INTRO.doneAt + 1));
    await act(() => rendered.unmount());

    const second = setup({ intro: true });
    await second.view;
    await tapDial();
    expect(fanOpen()).toBe(true);
  });

  test('switched off, nothing plays', async () => {
    const { view } = setup({ intro: false });
    await view;
    await tapDial();
    expect(fanOpen()).toBe(true);
  });
});

describe('gems', () => {
  test('only the gems on the dial are offered, in their order', async () => {
    const { view, dispatch } = setup({
      index: 1,
      gems: ['Me', 'Log', 'Circles'],
    });
    await view;
    const labels = screen
      .getByLabelText('Pages')
      .props.accessibilityActions.map((a: { label?: string }) => a.label)
      .filter(Boolean);
    expect(labels).toEqual([
      'Show all pages',
      'Go to Me',
      'Go to Shelf',
      'Go to Circles',
    ]);
    // Swiping up from Log goes to the next gem on the dial, Circles, not the next tab.
    await act$('increment');
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ name: 'Circles' }),
      }),
    );
  });

  test('a new gem is named on the half-page during the intro', async () => {
    resetDialIntro();
    jest.useFakeTimers();
    const { view } = setup({
      intro: true,
      gems: ['Circles', 'Log', 'Events', 'Me'],
      fresh: ['Events'],
    });
    await view;
    await act(() => jest.advanceTimersByTime(INTRO.fanAt + 100));
    expect(
      screen.getByText('New on your dial: Events', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    await act(() => jest.advanceTimersByTime(INTRO.doneAt));
    expect(
      screen.queryByText('New on your dial: Events', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    jest.useRealTimers();
  });
});

test('the dial glows at rest and opens over a full-screen dim, with no half-page', async () => {
  const { view } = setup({ index: 0 });
  await view;
  expect(screen.getByTestId('nav-dial-glow')).toBeTruthy();
  expect(screen.queryByTestId('nav-dial-plate')).toBeNull();
  expect(screen.getByTestId('nav-dial-dim')).toBeTruthy();
});

describe("a screen's own gems", () => {
  const log = jest.fn();
  const edit = jest.fn();
  const pageGems: PageGem[] = [
    { key: 'log', label: 'Log reading', Icon: PlusIcon, onPress: log },
    { key: 'edit', label: 'Edit Dune', Icon: PencilIcon, onPress: edit },
  ];

  test('they rest round the dial as buttons, and a tap runs them', async () => {
    const { view, dispatch } = setup({ pageGems });
    await view;
    expect(screen.getAllByTestId('page-gem')).toHaveLength(2);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Edit Dune' })),
    );
    expect(edit).toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    // The centre button is still the tabs' dial.
    expect(screen.getByLabelText('Pages')).toBeTruthy();
  });

  test('opening the dial puts the resting gems away and shows no outer ring until a gem is held', async () => {
    const { view } = setup({ pageGems });
    await view;
    expect(screen.getAllByTestId('page-gem')).toHaveLength(2);
    await act$('activate');
    // The resting ones give way, and the outer ring waits for a hold.
    expect(screen.queryAllByTestId('outer-gem')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Edit Dune' })).toBeNull();
    await longPress('Circles');
    // The open tab's gems come out on the outer ring, as buttons beside the tabs, with a buzz.
    expect(haptics()).toEqual(['impactMedium', 'impactMedium']);
    expect(screen.getAllByTestId('outer-gem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Shelf' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Edit Dune' })).toHaveLength(
      1,
    );
    await act(() => fireEvent.press(screen.getByLabelText('Close pages')));
    expect(screen.queryAllByTestId('outer-gem')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Edit Dune' })).toBeNull();
  });

  test('a tap on the outer ring runs the gem and closes the dial', async () => {
    edit.mockClear();
    const { view, dispatch } = setup({ pageGems });
    await view;
    await act$('activate');
    await longPress('Circles');
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Edit Dune' })),
    );
    expect(edit).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId('outer-gem')).toHaveLength(0);
  });

  test('resting gems fade after five seconds and stop taking taps', async () => {
    jest.useFakeTimers();
    const { view } = setup({ pageGems });
    await view;
    expect(screen.getByRole('button', { name: 'Edit Dune' })).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(REST_MS + 10);
    });
    expect(screen.queryByRole('button', { name: 'Edit Dune' })).toBeNull();
    jest.useRealTimers();
  });

  test('scrolling down hides them, and scrolling back up shows them for another rest', async () => {
    jest.useFakeTimers();
    const { view } = setup({ pageGems });
    await view;
    expect(screen.getByRole('button', { name: 'Edit Dune' })).toBeTruthy();
    await scrollTo(100);
    expect(screen.queryByRole('button', { name: 'Edit Dune' })).toBeNull();
    await scrollTo(60);
    expect(screen.getByRole('button', { name: 'Edit Dune' })).toBeTruthy();
    // A new rest: almost five seconds on, they are still there.
    await act(async () => {
      jest.advanceTimersByTime(REST_MS - 100);
    });
    expect(screen.getByRole('button', { name: 'Edit Dune' })).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(200);
    });
    expect(screen.queryByRole('button', { name: 'Edit Dune' })).toBeNull();
    jest.useRealTimers();
  });

  test('after they fade, scrolling up brings them back', async () => {
    jest.useFakeTimers();
    const { view } = setup({ pageGems });
    await view;
    await scrollTo(300);
    await act(async () => {
      jest.advanceTimersByTime(REST_MS + 10);
    });
    expect(screen.queryByRole('button', { name: 'Edit Dune' })).toBeNull();
    await scrollTo(0);
    expect(screen.getByRole('button', { name: 'Edit Dune' })).toBeTruthy();
    jest.useRealTimers();
  });

  test('with a screen reader, scrolling never hides them', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
      .mockResolvedValueOnce(true);
    const { view } = setup({ pageGems });
    await view;
    await scrollTo(400);
    expect(screen.getByRole('button', { name: 'Edit Dune' })).toBeTruthy();
  });

  test('a screen reader keeps them resting', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
      .mockResolvedValueOnce(true);
    jest.useFakeTimers();
    const { view } = setup({ pageGems });
    await view;
    await act(async () => {
      jest.advanceTimersByTime(REST_MS + 10);
    });
    expect(screen.getByRole('button', { name: 'Edit Dune' })).toBeTruthy();
    jest.useRealTimers();
  });

  test('the dial offers each gem as an action', async () => {
    edit.mockClear();
    const { view } = setup({ pageGems });
    await view;
    await act$('gem edit');
    expect(edit).toHaveBeenCalledTimes(1);
  });

  test('held over a tab, no ring shows, and lifting far out still picks the tab', async () => {
    const { view, dispatch } = setup({ index: 1, pageGems });
    await view;
    // Circles, far left, then further out where its Join a circle would be (134 degrees, 172
    // points out): with no hold there is no ring, so it is still Circles.
    await act(async () => holdAndTurn({ x: -80, y: -20 }, { x: -87, y: -92 }));
    expect(screen.queryAllByTestId('outer-gem')).toHaveLength(0);
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ name: 'Circles' }),
      }),
    );
    // Open, Circles, then the choice: no reveal.
    expect(haptics()).toEqual(['impactMedium', 'selection', 'impactLight']);
  });

  test('a hold that ends before the timer leaves nothing behind', async () => {
    jest.useFakeTimers();
    const { view } = setup({ index: 1, pageGems });
    await view;
    await act(async () => holdAndTurn({ x: -80, y: -20 }));
    await act(async () => {
      jest.advanceTimersByTime(SUB_GEM_HOLD_MS + 10);
    });
    expect(screen.queryAllByTestId('outer-gem')).toHaveLength(0);
    expect(haptics().filter(kind => kind === 'impactMedium')).toHaveLength(1);
    jest.useRealTimers();
  });

  test('tapped open, a long-press on another tab shows its base gems; a tap on one goes there', async () => {
    const { view, dispatch } = setup({ index: 1, pageGems });
    await view;
    await act$('activate');
    await longPress('Circles');
    const labels = screen
      .getAllByTestId('outer-gem')
      .map(gem => gem.props.accessibilityLabel);
    expect(labels).toEqual(['Create a circle', 'Join a circle']);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Join a circle' })),
    );
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ name: 'Circles' }),
      }),
    );
    // Open, the reveal, then the choice.
    expect(haptics()).toEqual(['impactMedium', 'impactMedium', 'impactLight']);
  });

  test('a plain tap on a tab gem goes there and reveals nothing', async () => {
    const { view, dispatch } = setup({ index: 1, pageGems });
    await view;
    await act$('activate');
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Circles' })),
    );
    expect(dispatch).toHaveBeenCalled();
    expect(haptics()).toEqual(['impactMedium', 'impactLight']);
    expect(screen.queryAllByTestId('outer-gem')).toHaveLength(0);
  });

  test('a tab gem offers its sub-gems to a screen reader', async () => {
    const { view } = setup({ index: 1, pageGems });
    await view;
    await act$('activate');
    const circles = screen.getByRole('button', { name: 'Circles' });
    expect(circles.props.accessibilityActions).toEqual([
      { name: 'longpress', label: 'Show Circles gems' },
    ]);
    await act(() =>
      fireEvent(circles, 'accessibilityAction', {
        nativeEvent: { actionName: 'longpress' },
      }),
    );
    expect(screen.getAllByTestId('outer-gem')).toHaveLength(2);
  });

  test('tapped open on Circles, holding its gem shows the open screen’s gems', async () => {
    const { view } = setup({ index: 0, pageGems });
    await view;
    await act$('activate');
    await longPress('Circles');
    const labels = screen
      .getAllByTestId('outer-gem')
      .map(gem => gem.props.accessibilityLabel);
    expect(labels).toEqual(['Log reading', 'Edit Dune']);
  });

  test('a gem with a count shows it and says it', async () => {
    const { view } = setup({
      pageGems: [
        {
          key: 'bell',
          label: 'Notifications',
          Icon: PlusIcon,
          onPress: () => {},
          badge: 3,
        },
        {
          key: 'quiet',
          label: 'Quiet',
          Icon: PencilIcon,
          onPress: () => {},
          badge: 0,
        },
      ],
    });
    await view;
    expect(
      screen.getByRole('button', { name: 'Notifications, 3 waiting' }),
    ).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quiet' })).toBeTruthy();
  });
});

describe('the arc and the glow', () => {
  const hidden = { includeHiddenElements: true };
  const log: PageGem = {
    key: 'log',
    label: 'Log reading',
    Icon: PlusIcon,
    onPress: () => {},
  };

  test('both tracks render, each with its lit stretch', async () => {
    const { view } = setup({ pageGems: [log] });
    await view;
    await act$('activate');
    expect(screen.queryByTestId('nav-dial-outer-track', hidden)).toBeNull();
    await longPress('Circles');
    expect(screen.getByTestId('nav-dial-track', hidden)).toBeTruthy();
    expect(screen.getByTestId('nav-dial-outer-track', hidden)).toBeTruthy();
    expect(screen.getByTestId('nav-dial-track-lit', hidden)).toBeTruthy();
    expect(screen.getByTestId('nav-dial-outer-track-lit', hidden)).toBeTruthy();
  });

  test('each half of a track fades to nothing at its tip', async () => {
    const { view } = setup();
    await view;
    const halves = screen.getAllByTestId('nav-dial-track-half', hidden);
    expect(halves).toHaveLength(2);
    expect(halves.map(half => half.props.stroke)).not.toContain(undefined);
  });

  test('every tab and outer gem has a glow, dark until it is lit', async () => {
    const { view } = setup({ pageGems: [log] });
    await view;
    await act$('activate');
    await longPress('Circles');
    const glows = screen.getAllByTestId('nav-dial-gem-glow', hidden);
    // Four tabs and one gem on the outer ring; the resting gems have none.
    expect(glows).toHaveLength(5);
    for (const glow of glows) {
      expect(StyleSheet.flatten(glow.props.style).opacity).toBe(0);
    }
  });
});

describe('the year on the dial (F22)', () => {
  const gesture = (id: string) =>
    act(async () =>
      fireGestureHandler(getByGestureTestId(id), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );
  const tabsOpen = () =>
    screen.queryByRole('button', { name: 'Events' }) !== null;
  const goalsOpen = () => useGoalsPage.getState().visible;
  beforeEach(() => useGoalsPage.setState({ visible: false }));
  afterEach(() => useGoalsPage.setState({ visible: false }));

  test('a tap on the year opens the goals', async () => {
    await setup({ year: { year: 2027, showing: true } }).view;
    expect(screen.getByText('27')).toBeTruthy();
    await gesture('nav-dial-tap');
    expect(goalsOpen()).toBe(true);
    expect(tabsOpen()).toBe(false);
  });

  test('a tap on the icon opens the tabs', async () => {
    await setup({ year: { year: 2027, showing: false } }).view;
    expect(screen.queryByText('27')).toBeNull();
    await gesture('nav-dial-tap');
    expect(goalsOpen()).toBe(false);
    expect(tabsOpen()).toBe(true);
  });

  test('a screen reader opens the tabs whatever it shows, and the goals by name', async () => {
    await setup({ year: { year: 2027, showing: true } }).view;
    expect(
      screen.getByLabelText('Pages').props.accessibilityActions,
    ).toContainEqual({ name: 'goals', label: 'Your goals for 2027' });
    await act$('goals');
    expect(goalsOpen()).toBe(true);
    useGoalsPage.setState({ visible: false });
    await act$('activate');
    expect(goalsOpen()).toBe(false);
    expect(tabsOpen()).toBe(true);
  });

  test('a session that waits comes before the year', async () => {
    useLog.setState({
      timer: { bookId: 'b1', runningSince: null, accumulatedMs: 60_000 },
    });
    await setup({ year: { year: 2027, showing: true } }).view;
    expect(screen.queryByText('27')).toBeNull();
    await act(async () => useLog.setState({ timer: null }));
  });
});

describe('a reading session waiting (1.0.0)', () => {
  const request = {
    bookId: 'b1',
    as: { mode: 'new' as const },
    from: null,
    at: 1,
  };
  const tapDial = () =>
    act(async () =>
      fireGestureHandler(getByGestureTestId('nav-dial-tap'), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );

  beforeEach(() => {
    useLog.setState({ timer: null });
    useLibrary.setState({ select: () => {} } as never);
    useLogPage.setState({
      open: request,
      minimized: true,
      holds: () => true,
      discShown: false,
    });
  });
  afterEach(() => {
    useLog.setState({ timer: null });
    useLogPage.setState({
      open: null,
      minimized: false,
      holds: null,
      discShown: false,
    });
  });

  test('the dial says a session is paused, and a tap goes back to it', async () => {
    const { view } = setup();
    await view;
    expect(screen.getByLabelText('Pages. Your session is paused')).toBeTruthy();
    await tapDial();
    expect(useLogPage.getState().minimized).toBe(false);
    expect(screen.queryByRole('button', { name: 'Events' })).toBeNull();
  });

  test('a saved timer with no page open also waits on the dial', async () => {
    useLogPage.setState({ open: null, minimized: false, holds: null });
    useLog.setState({
      timer: { bookId: 'b1', runningSince: null, accumulatedMs: 60_000 },
    });
    const { view } = setup();
    await view;
    expect(screen.getByLabelText('Pages. Your session is paused')).toBeTruthy();
  });

  test('holding still opens the tabs', async () => {
    const { view } = setup();
    await view;
    await act(async () =>
      fireGestureHandler(getByGestureTestId('nav-dial-hold'), [
        { state: State.BEGAN },
        { state: State.ACTIVE, x: 32, y: 32 },
      ]),
    );
    expect(useLogPage.getState().minimized).toBe(true);
  });

  test('while the disc shows, the dial steps aside', async () => {
    useLogPage.setState({ minimized: false, discShown: true });
    const { view } = setup();
    await view;
    expect(screen.queryByLabelText(/^Tabs/)).toBeNull();
  });
});

describe('a number follows the path down the dial', () => {
  const hidden = { includeHiddenElements: true };
  const one: TabBadge = {
    count: 1,
    spoken: '1 waiting',
    dot: null,
    gems: { notifications: 1 },
  };
  const bell: PageGem = {
    key: 'notifications',
    label: 'Notifications',
    Icon: PlusIcon,
    onPress: () => {},
    badge: 1,
  };
  const button = (name: string) => screen.queryByRole('button', { name });

  test('from Shelf to its bell, before Shelf has been opened, and back', async () => {
    const { view } = setup({ badges: { Log: one } });
    await view;
    await act$('activate');
    expect(button('Shelf, 1 waiting')).toBeTruthy();
    await longPress('Shelf, 1 waiting');
    expect(button('Shelf')).toBeTruthy();
    expect(button('Notifications, 1 waiting')).toBeTruthy();
    expect(screen.getAllByText('1', hidden)).toHaveLength(1);
    // Another tab's gems come out: the number is Shelf's again.
    await longPress('Me');
    expect(button('Shelf, 1 waiting')).toBeTruthy();
    expect(button('Notifications, 1 waiting')).toBeNull();
  });

  test('on Shelf itself, with the bell its screen set', async () => {
    const { view } = setup({
      index: 1,
      badges: { Log: one },
      pageGems: [bell],
    });
    await view;
    // At rest the bell has it, so the dial doesn't say it too.
    expect(button('Notifications, 1 waiting')).toBeTruthy();
    expect(screen.getByLabelText('Pages').props.accessibilityValue).toEqual({
      text: 'Shelf',
    });
    await act$('activate');
    await longPress('Shelf, 1 waiting');
    expect(button('Shelf')).toBeTruthy();
    expect(button('Notifications, 1 waiting')).toBeTruthy();
  });

  test('it stays on the tab when none of its gems hold it', async () => {
    const { view } = setup({
      badges: { Me: { count: 2, spoken: '2 friends to review', dot: null } },
    });
    await view;
    await act$('activate');
    await longPress('Me, 2 friends to review');
    expect(button('Settings')).toBeTruthy();
    expect(button('Me, 2 friends to review')).toBeTruthy();
  });

  test('the timer’s dot is back on Shelf once the bell has the number', async () => {
    const { view } = setup({
      badges: { Log: { ...one, dot: 'timer running' } },
    });
    await view;
    await act$('activate');
    await longPress('Shelf, 1 waiting, timer running');
    expect(button('Shelf, timer running')).toBeTruthy();
  });

  test('the closed dial shows a dot once the bell has tucked away', async () => {
    jest.useFakeTimers();
    const { view } = setup({
      index: 1,
      badges: { Log: one },
      pageGems: [bell],
    });
    await view;
    expect(screen.queryByTestId('nav-dial-dot', hidden)).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(REST_MS + 10);
    });
    expect(screen.getByTestId('nav-dial-dot', hidden)).toBeTruthy();
    jest.useRealTimers();
  });
});

test.each([320, 430])(
  'on a %i pt wide phone the name sits over the tabs, and over the outer ring once it is out',
  async width => {
    const { window, screen: device } = {
      window: Dimensions.get('window'),
      screen: Dimensions.get('screen'),
    };
    Dimensions.set({
      window: { ...window, width, height: 900 },
      screen: device,
    });
    try {
      const { view, again } = setup({ index: 1 });
      await view;
      const hidden = { includeHiddenElements: true };
      /** How far up the name's foot is. */
      const foot = async () => {
        await again();
        const style = StyleSheet.flatten(
          screen.getByTestId('nav-dial-readout', hidden).props.style,
        );
        return Number(style.bottom) - Number(style.transform[0].translateY);
      };
      await act$('activate');
      const overTabs = await foot();
      await longPress('Circles');
      const track = StyleSheet.flatten(
        screen.getByTestId('nav-dial-outer-track', hidden).props.style,
      );
      // The track's box ends a gem's half and 16 pt past the ring; a lit gem reaches 4 pt out.
      const ring = Number(track.bottom) + Number(track.height) - 16 - 26;
      expect(await foot()).toBeGreaterThanOrEqual(ring + 30);
      // A ring's width lower without it.
      expect(overTabs).toBe((await foot()) - 60);
      expect(screen.getByTestId('dial-readout-name', hidden)).toHaveTextContent(
        'Circles',
      );
    } finally {
      Dimensions.set({ window, screen: device });
    }
  },
);

test('the mist rises behind the name while the dial is open, higher for the outer ring', async () => {
  const { view, again } = setup({ index: 1 });
  await view;
  const hidden = { includeHiddenElements: true };
  const tall = async () => {
    await again();
    return screen.getByTestId('skia-shader', hidden).props.uniforms.value
      .size[1];
  };
  const canvas = () =>
    StyleSheet.flatten(screen.getByTestId('dial-mist', hidden).props.style)
      .height;
  const rest = await tall();
  const size = canvas();
  await act$('activate');
  const open = await tall();
  expect(open).toBeGreaterThan(rest);
  await longPress('Circles');
  expect(await tall()).toBeGreaterThan(open);
  // Its canvas never changes size, so nothing can flash as the dial opens.
  expect(canvas()).toBe(size);
});
