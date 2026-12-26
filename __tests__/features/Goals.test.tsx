// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { BackHandler, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';

import { DIAL_ICON_MS, DIAL_YEAR_MS, NO_GOALS } from '../../src/domain/goals';
import { DialYearFace } from '../../src/features/goals/DialYearFace';
import { FOLD_MS, GoalsFlow } from '../../src/features/goals/GoalsFlow';
import { GOALS_ASK_MS, GoalsHost } from '../../src/features/goals/GoalsHost';
import { GoalsCard } from '../../src/features/goals/GoalsCard';
import { useTabSwipe } from '../../src/features/tabSwipe';
import { useDialYear } from '../../src/features/goals/useDialYear';
import { useCrashReport } from '../../src/stores/crashReport';
import { useGoalsPage } from '../../src/stores/goalsPage';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useSetupAgain } from '../../src/stores/setupAgain';
import { useLogPage } from '../../src/stores/logPage';
import { configureServices } from '../../src/stores/services';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { haptics } from '../../src/ui/haptics';
import { NUMBER_STEP } from '../../src/ui/NumberWheel';
import { migratedMemoryDb } from '../../test-support/memoryDb';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const NOW = new Date(2027, 0, 5, 12).getTime();

beforeEach(async () => {
  const db = await migratedMemoryDb();
  configureServices({ mesh: {} as never, db: Promise.resolve(db) });
  jest.useFakeTimers({ now: NOW });
  useGoalsPage.setState({
    visible: false,
    loaded: true,
    handledFor: null,
    finishedFor: null,
  });
  useLibrary.setState({
    books: [],
    reads: [],
    sessions: [],
    goals: NO_GOALS,
    loaded: true,
  });
  useWalkthroughs.setState({ ...NEW_MEMORY, loaded: true, active: null });
  useIdentity.setState({ onboardedThisLaunch: false });
  useCrashReport.setState({ report: null });
  useSetupAgain.setState({
    loaded: true,
    seen: 1,
    taking: null,
    inviting: false,
    invited: false,
  });
  useLogPage.setState({ open: null });
});
afterEach(() => jest.useRealTimers());

const pass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const press = (label: string) =>
  act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: label }));
  });
const land = (id: string, index: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId(id), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 0, y: index * NUMBER_STEP } },
    });
  });

describe('the questions', () => {
  const onDone = jest.fn();
  const onLeave = jest.fn();
  const show = (initial = NO_GOALS) =>
    render(
      <GoalsFlow
        year={2027}
        initial={initial}
        onDone={onDone}
        onLeave={onLeave}
      />,
    );
  beforeEach(() => {
    onDone.mockClear();
    onLeave.mockClear();
  });

  test('a number is dragged to, with its line and a tick in the hand', async () => {
    const dial = jest.spyOn(haptics, 'dial');
    await show();
    expect(screen.getByText('How many books in 2027?')).toBeTruthy();
    expect(
      screen.getByText('One a month. The calendar approves.'),
    ).toBeTruthy();
    await land('goals-books', 39);
    expect(
      screen.getByText('Shakespeare has asked to be introduced.'),
    ).toBeTruthy();
    expect(dial).toHaveBeenLastCalledWith('ten');
    await land('goals-books', 0);
    expect(dial).toHaveBeenLastCalledWith('edge');
    dial.mockRestore();
  });

  test('each is answered or skipped, and the tick keeps them', async () => {
    await show();
    await land('goals-books', 23);
    await press('Next');
    expect(screen.getByText('How many new authors in 2027?')).toBeTruthy();
    expect(screen.getByLabelText('Question 2 of 4')).toBeTruthy();
    await press('Skip this one');
    await press('Next');
    await press('Next');
    expect(screen.queryByLabelText(/^Question/)).toBeNull();
    expect(screen.getByText('That is 2027, then.')).toBeTruthy();
    expect(screen.getByText('books in 2027')).toBeTruthy();
    expect(screen.queryByText('new authors in 2027')).toBeNull();
    await press('Done');
    await press('Done');
    await pass(FOLD_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({
      books: 24,
      authors: null,
      days: 4,
      minutes: 20,
    });
  });

  test('all skipped is a fine answer, and clears what was set', async () => {
    await show({ books: 24, authors: 7, days: 5, minutes: 30 });
    for (let i = 0; i < 4; i++) await press('Skip this one');
    expect(screen.getByText('No goals, then.')).toBeTruthy();
    await press('Done');
    await pass(FOLD_MS);
    expect(onDone).toHaveBeenCalledWith(NO_GOALS);
  });

  test('Back goes a question back with its number, then leaves', async () => {
    const back = jest.spyOn(BackHandler, 'addEventListener');
    await show();
    await land('goals-books', 23);
    await press('Next');
    await press('Back');
    expect(
      screen.getByRole('adjustable', { name: 'How many books in 2027?' }).props
        .accessibilityValue.text,
    ).toMatch(/^24 books in 2027/);
    const phone = back.mock.calls[0]![1];
    await act(async () => {
      expect(phone({} as never)).toBe(true);
    });
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    back.mockRestore();
  });

  test('a swipe in from the left edge goes a question back, then leaves', async () => {
    await show();
    await press('Next');
    expect(screen.getByLabelText('Question 2 of 4')).toBeTruthy();
    await swipeBack('goals-flow');
    expect(screen.getByLabelText('Question 1 of 4')).toBeTruthy();
    await swipeBack('goals-flow');
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  test('a tap on an answered gem goes back to its question, also from the end', async () => {
    await show();
    await land('goals-books', 23);
    await press('Next');
    await press('Next');
    expect(screen.queryByRole('button', { name: /How many days/ })).toBeNull();
    await press('Back to: How many books in 2027?');
    expect(
      screen.getByRole('adjustable', { name: 'How many books in 2027?' }).props
        .accessibilityValue.text,
    ).toMatch(/^24 books in 2027/);
    for (let i = 0; i < 4; i++) await press('Next');
    await press('Back to: How many new authors in 2027?');
    expect(screen.getByLabelText('Question 2 of 4')).toBeTruthy();
  });

  test('a screen reader moves the number one at a time', async () => {
    await show();
    const wheel = screen.getByRole('adjustable');
    await act(async () => {
      await fireEvent(wheel, 'accessibilityAction', {
        nativeEvent: { actionName: 'increment' },
      });
    });
    expect(
      screen.getByRole('adjustable').props.accessibilityValue.text,
    ).toMatch(/^13 books/);
  });
});

describe('opening by themselves', () => {
  const visible = () => useGoalsPage.getState().visible;

  test('once, and never again that year', async () => {
    const view = await render(<GoalsHost wait={false} />);
    await pass(GOALS_ASK_MS);
    expect(visible()).toBe(true);
    expect(useGoalsPage.getState().handledFor).toBe(2027);
    await press('Back');
    await view.unmount();
    await act(() => useGoalsPage.getState().load());
    await render(<GoalsHost wait={false} />);
    await pass(60_000);
    expect(visible()).toBe(false);
  });

  test('with the goal a reader has', async () => {
    useLibrary.setState({ goals: { ...NO_GOALS, books: 31 } });
    await render(<GoalsHost wait={false} />);
    await pass(GOALS_ASK_MS);
    expect(
      screen.getByRole('adjustable').props.accessibilityValue.text,
    ).toMatch(/^31 books in 2027/);
  });

  test('not over the launch, a walkthrough, Log reading, setup or a crash', async () => {
    const view = await render(<GoalsHost wait />);
    await pass(10_000);
    expect(visible()).toBe(false);
    await act(() => useLogPage.setState({ open: {} as never }));
    await view.rerender(<GoalsHost wait={false} />);
    await pass(10_000);
    expect(visible()).toBe(false);
    await act(() => {
      useLogPage.setState({ open: null });
      useIdentity.setState({ onboardedThisLaunch: true });
    });
    await pass(10_000);
    expect(visible()).toBe(false);
    await act(() => {
      useIdentity.setState({ onboardedThisLaunch: false });
      useCrashReport.setState({ report: 'x' });
    });
    await pass(10_000);
    // Nor once that is answered: one question a launch is enough.
    await act(() => useCrashReport.setState({ report: null }));
    await pass(10_000);
    expect(visible()).toBe(false);
  });

  test('not in the launch that invites to the new setup', async () => {
    useSetupAgain.setState({ seen: 0 });
    await render(<GoalsHost wait={false} />);
    await pass(10_000);
    expect(visible()).toBe(false);
    await act(() => useSetupAgain.setState({ seen: 1, invited: true }));
    await pass(10_000);
    expect(visible()).toBe(false);
  });

  test('the tick saves the goals and closes', async () => {
    useGoalsPage.setState({ handledFor: 2027 });
    await render(<GoalsHost wait={false} />);
    await act(() => useGoalsPage.getState().show());
    for (let i = 0; i < 4; i++) await press('Next');
    await press('Done');
    await pass(FOLD_MS + 1000);
    expect(useLibrary.getState().goals).toEqual({
      books: 12,
      authors: 6,
      days: 4,
      minutes: 20,
    });
    expect(visible()).toBe(false);
  });
});

test('Me’s card shows a ring for each goal set, and opens the questions', async () => {
  useLibrary.setState({
    goals: { ...NO_GOALS, minutes: 30 },
    sessions: [{ bookId: 'b', minutes: 18, endedAt: NOW - 60_000 } as never],
  });
  await render(
    <NavigationContainer>
      <GoalsCard />
    </NavigationContainer>,
  );
  expect(screen.getByText('27')).toBeTruthy();
  expect(screen.getByText('18')).toBeTruthy();
  expect(screen.getByText('of 30')).toBeTruthy();
  expect(screen.queryByText('Books')).toBeNull();
  await press('Reading goals. Minutes today: 18 of 30');
  expect(useGoalsPage.getState().visible).toBe(true);
  await act(() => useLibrary.setState({ goals: NO_GOALS }));
  expect(screen.getByText('Set a reading goal')).toBeTruthy();
});

/** The year on the dial, as it takes turns. */
function Probe({ ready }: { ready?: boolean }) {
  const turn = useDialYear(ready);
  return (
    <>
      <Text testID="turn">{JSON.stringify(turn)}</Text>
      <DialYearFace year={turn?.showing ? turn.year : null}>
        <Text>icon</Text>
      </DialYearFace>
    </>
  );
}
const turnNow = () => JSON.parse(screen.getByTestId('turn').props.children);

test('once the year’s questions are finished, the dial no longer shows the year', async () => {
  // Last year's goals, not yet looked at for this one.
  useLibrary.setState({ goals: { ...NO_GOALS, books: 12 } });
  useGoalsPage.setState({ loaded: true, handledFor: 2026, finishedFor: 2026 });
  await render(<Probe />);
  expect(turnNow()).toEqual({ year: 2027, showing: true });
  // Opened, and left before the end: it still shows.
  await act(() => useGoalsPage.getState().handled());
  await act(() => useLibrary.setState({ goals: NO_GOALS }));
  expect(turnNow()).toEqual({ year: 2027, showing: true });
  // Finished with everything skipped counts too.
  await act(() => useGoalsPage.getState().save(NO_GOALS));
  expect(turnNow()).toBeNull();
  await pass(DIAL_YEAR_MS + DIAL_ICON_MS);
  expect(turnNow()).toBeNull();
  // Still so when Stoddle opens again.
  useGoalsPage.setState({ handledFor: null, finishedFor: null });
  await act(() => useGoalsPage.getState().load());
  expect(turnNow()).toBeNull();
});

test('the year shows for 3 seconds and the icon for 27, until February', async () => {
  useGoalsPage.setState({ loaded: true });
  await render(<Probe />);
  expect(turnNow()).toEqual({ year: 2027, showing: true });
  expect(screen.getByText('27')).toBeTruthy();
  await pass(3000);
  expect(turnNow().showing).toBe(false);
  await pass(1000);
  expect(screen.queryByText('27')).toBeNull();
  await pass(25_900);
  expect(turnNow().showing).toBe(false);
  await pass(200);
  expect(turnNow().showing).toBe(true);
  jest.setSystemTime(new Date(2027, 1, 1, 0, 1));
  await pass(3000);
  expect(turnNow()).toBeNull();
});

test('its 3 seconds start once the dial can be seen', async () => {
  useGoalsPage.setState({ loaded: true });
  await render(<Probe ready={false} />);
  await pass(10_000);
  expect(turnNow().showing).toBe(false);
  await screen.rerender(<Probe ready />);
  expect(turnNow().showing).toBe(true);
});

test('a swipe to another tab ends the year’s turn, and the icon has its 27 seconds', async () => {
  useGoalsPage.setState({ loaded: true });
  await render(<Probe />);
  await pass(1000);
  await act(() =>
    useTabSwipe.setState({
      slide: { from: 'Log', to: 'Messages', edge: 'right' },
    }),
  );
  expect(turnNow().showing).toBe(false);
  await pass(26_900);
  expect(turnNow().showing).toBe(false);
  await pass(200);
  expect(turnNow().showing).toBe(true);
  useTabSwipe.setState({ slide: null });
});
