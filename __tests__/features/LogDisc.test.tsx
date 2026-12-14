// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Dimensions } from 'react-native';
import {
  act as rtlAct,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { DISC } from '../../src/domain/disc';
import { LogDisc } from '../../src/features/log/LogDisc';
import type { LogDiscProps } from '../../src/features/log/LogDisc';
import { haptics } from '../../src/ui/haptics';

type Frame = (info: { timeSincePreviousFrame: number | null }) => void;
/** Every useFrameCallback call, in order: the page ring's, then the minutes ring's, per render. */
const mockFrames: { cb: Frame; autostart: boolean; setActive: jest.Mock }[] =
  [];
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    default: actual.default,
    useFrameCallback: (cb: Frame, autostart = true) => {
      const setActive = jest.fn();
      mockFrames.push({ cb, autostart, setActive });
      return { setActive, isActive: autostart, callbackId: 1 };
    },
  };
});
jest.mock('../../src/ui/haptics', () => ({
  haptics: { dial: jest.fn(), tick: jest.fn() },
}));

beforeEach(() => {
  mockFrames.length = 0;
  jest.mocked(haptics.dial).mockClear();
});

/** The page ring's (0) or minutes ring's (1) frame callback from the last render. */
const lastFrame = (ring: 0 | 1) => mockFrames[mockFrames.length - 2 + ring];

async function renderDisc(over: Partial<LogDiscProps> = {}) {
  const props: LogDiscProps = {
    page: 142,
    startPage: 120,
    totalPages: 310,
    minutes: 15,
    clock: null,
    hub: 'start',
    canDone: true,
    busy: false,
    onPage: jest.fn(),
    onMinutes: jest.fn(),
    onHub: jest.fn(),
    onTotal: jest.fn(),
    onTypePage: jest.fn(),
    onTypeMinutes: jest.fn(),
    onLookUp: jest.fn(),
    onQuote: jest.fn(),
    onNote: jest.fn(),
    onDone: jest.fn(),
    ...over,
  };
  const view = await render(
    <GestureHandlerRootView>
      <LogDisc {...props} />
    </GestureHandlerRootView>,
  );
  const rerender = (more: Partial<LogDiscProps>) =>
    view.rerender(
      <GestureHandlerRootView>
        <LogDisc {...props} {...more} />
      </GestureHandlerRootView>,
    );
  return Object.assign(props, { rerender });
}

/** A ring's pan handlers; fireGestureHandler always lifts the thumb, and these hold it down. */
type PanConfig = {
  onActivate: (e: object) => void;
  onUpdate: (e: { translationX: number }) => void;
  onFinalize: (e: object) => void;
};
const pan = (ring: string) =>
  (getByGestureTestId(`${ring}-pan`) as unknown as { config: PanConfig })
    .config;
/** Puts the thumb down on a ring and moves it `x` points sideways, holding it there. */
const hold = (ring: string, x: number) =>
  rtlAct(async () => {
    pan(ring).onActivate({});
    pan(ring).onUpdate({ translationX: x });
  });
const frames = (ring: 0 | 1, count: number, dt = 100) =>
  rtlAct(async () => {
    for (let i = 0; i < count; i++)
      lastFrame(ring).cb({ timeSincePreviousFrame: dt });
  });

const act = (label: string, actionName: string) =>
  fireEvent(screen.getByLabelText(label), 'accessibilityAction', {
    nativeEvent: { actionName },
  });

test('the page ring turns one page with a swipe up', async () => {
  const props = await renderDisc();
  await act('Page you reached, 142 of 310', 'increment');
  expect(props.onPage).toHaveBeenCalledWith(143);
});

test('the page ring stops at the start page', async () => {
  const props = await renderDisc({ page: 120 });
  await act('Page you reached, 120 of 310', 'decrement');
  expect(props.onPage).not.toHaveBeenCalled();
});

test('plus ten stops at the last page', async () => {
  const props = await renderDisc({ page: 305 });
  await act('Page you reached, 305 of 310', 'plus ten');
  expect(props.onPage).toHaveBeenCalledWith(310);
});

test('the minutes ring turns by hand', async () => {
  const props = await renderDisc();
  await act('Minutes, 15', 'increment');
  expect(props.onMinutes).toHaveBeenCalledWith(16);
});

test('the hub starts reading', async () => {
  const props = await renderDisc();
  expect(screen.getByText('Start reading')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Start reading'));
  expect(props.onHub).toHaveBeenCalled();
});

test('a running timer shows its time and pauses from the hub', async () => {
  const props = await renderDisc({
    hub: 'pause',
    clock: { elapsedMs: (14 * 60 + 32) * 1000, running: true },
  });
  expect(screen.getByText('14:32')).toBeTruthy();
  expect(screen.queryByText('Start reading')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Pause timer'));
  expect(props.onHub).toHaveBeenCalled();
});

test('editing has no hub', async () => {
  await renderDisc({ hub: null });
  expect(screen.queryByLabelText('Start reading')).toBeNull();
  expect(screen.queryByLabelText('Pause timer')).toBeNull();
});

test('Done is dim until a page is turned', async () => {
  const props = await renderDisc({ canDone: false });
  const done = screen.getByLabelText('Done');
  expect(done.props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(done);
  expect(props.onDone).not.toHaveBeenCalled();
});

test('the gems and the page count', async () => {
  const props = await renderDisc();
  await fireEvent.press(screen.getByLabelText('Look up a word'));
  await fireEvent.press(screen.getByLabelText('Add a quote'));
  await fireEvent.press(screen.getByLabelText('Add a note'));
  await fireEvent.press(screen.getByLabelText('Done'));
  await fireEvent.press(screen.getByLabelText('Total pages, 310'));
  expect(props.onLookUp).toHaveBeenCalled();
  expect(props.onQuote).toHaveBeenCalled();
  expect(props.onNote).toHaveBeenCalled();
  expect(props.onDone).toHaveBeenCalled();
  expect(props.onTotal).toHaveBeenCalled();
});

describe('turning by hand (review fixes)', () => {
  test('the rings only run a frame loop while a thumb is on them', async () => {
    await renderDisc();
    expect(mockFrames.every(f => !f.autostart)).toBe(true);
    await hold('page-reached', 50);
    expect(lastFrame(0).setActive).toHaveBeenCalledWith(true);
    await rtlAct(async () => pan('page-reached').onFinalize({}));
    expect(lastFrame(0).setActive).toHaveBeenLastCalledWith(false);
  });

  test('the frame loop stays the same across renders, so no frame is lost', async () => {
    const props = await renderDisc();
    const first = lastFrame(0).cb;
    await props.rerender({ page: 150, minutes: 16 });
    expect(lastFrame(0).cb).toBe(first);
  });

  test('held against the last page, the end knocks once, even when the page catches up late', async () => {
    const props = await renderDisc({ page: 308 });
    await hold('page-reached', 300);
    await frames(0, 3);
    expect(props.onPage).toHaveBeenLastCalledWith(310);
    // The page shows 309 a moment late, while the thumb is still held out.
    await props.rerender({ page: 309 });
    await frames(0, 3);
    const edges = jest
      .mocked(haptics.dial)
      .mock.calls.filter(([feel]) => feel === 'edge');
    expect(edges).toHaveLength(1);
    expect(props.onPage).toHaveBeenCalledTimes(1);
  });

  test('in the first minute, touching the minutes ring changes nothing', async () => {
    const props = await renderDisc({ minutes: 0 });
    await rtlAct(async () =>
      fireEvent(screen.getByLabelText('Minutes, 0'), 'accessibilityAction', {
        nativeEvent: { actionName: 'decrement' },
      }),
    );
    await hold('minutes', 2);
    await frames(1, 1);
    expect(props.onMinutes).not.toHaveBeenCalled();
  });
});

test('a drag that starts on the numbers turns the ring under them', async () => {
  await renderDisc();
  const pages = screen.getByTestId('page-reached-grab');
  expect(within(pages).getByLabelText('Type the page, 142')).toBeTruthy();
  expect(within(pages).getByLabelText('Total pages, 310')).toBeTruthy();
  expect(
    within(screen.getByTestId('minutes-grab')).getByLabelText(
      'Type the minutes, 15',
    ),
  ).toBeTruthy();
});

/** Every host element of one kind in the rendered tree. */
const hosts = (type: string) => {
  const found: any[] = [];
  const walk = (node: any) => {
    if (!node || typeof node === 'string') return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (node.type === type) found.push(node);
    node.children?.forEach(walk);
  };
  walk(screen.toJSON());
  return found;
};

// Android draws each Svg into a bitmap its own size, and kills the app past 100 MB (a ring as
// big as the disc's whole circle did, on a phone turned sideways).
test('no drawing on the disc is much bigger than the disc', async () => {
  await renderDisc();
  const { width, height } = Dimensions.get('window');
  // Everything bigger than a button's icon.
  const svgs = hosts('RNSVGSvgView').filter(svg => svg.props.bbWidth > 24);
  // The disc and its two rings' marks.
  expect(svgs).toHaveLength(3);
  for (const svg of svgs) {
    expect(Number(svg.props.bbWidth)).toBeLessThanOrEqual(
      width + 2 * DISC.markSpill,
    );
    expect(Number(svg.props.bbHeight)).toBeLessThanOrEqual(height / 2);
  }
});

test('each ring shows numbers by fives, clear of the readout', async () => {
  await renderDisc();
  const numbers = hosts('RNSVGTSpan').map(span => span.props.content);
  expect(numbers).toContain('150');
  expect(numbers).toContain('25');
  // 140 is two stops from 142, under the readout.
  expect(numbers).not.toContain('140');
});
