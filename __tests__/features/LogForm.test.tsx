// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import { Alert, Text, TextInput } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import { NO_NOTES } from '../../src/domain/sessionNotes';
import { LogForm } from '../../src/features/log/LogForm';
import type { LogFormProps } from '../../src/features/log/LogForm';
import { sizes } from '../../src/ui/theme';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    default: actual.default,
    useReducedMotion: () => mockReduced,
  };
});

async function show(props: Partial<LogFormProps> = {}) {
  const onSave = jest.fn(async () => {});
  const onBack = jest.fn();
  const onDiscard = jest.fn();
  await render(
    <GestureHandlerRootView>
      <LogForm
        title="Log reading"
        totalPages={300}
        initial={{ startPage: 50 }}
        onSave={onSave}
        onBack={onBack}
        onDiscard={onDiscard}
        {...props}
      />
    </GestureHandlerRootView>,
  );
  return { onSave, onBack, onDiscard };
}

const type = async (label: string, value: string) =>
  await fireEvent.changeText(screen.getByLabelText(label), value);
const pageRing = () => screen.getByLabelText(/^Page you reached, \d+ of/);
const minutesRing = () => screen.getByLabelText(/^Minutes, /);
const ringValue = (ring: typeof pageRing) =>
  ring().props.accessibilityValue.now as number;
/** Turns a ring of the disc to `value`, a stop at a time, as a screen reader does. */
async function turn(ring: typeof pageRing, value: number) {
  while (ringValue(ring) !== value) {
    const actionName = ringValue(ring) < value ? 'increment' : 'decrement';
    await fireEvent(ring(), 'accessibilityAction', {
      nativeEvent: { actionName },
    });
  }
}
const typePage = async (value: string) => turn(pageRing, Number(value));
const save = async () => await fireEvent.press(screen.getByLabelText('Done'));

test('one step: turn the disc and Done; it starts from your page, 15 minutes', async () => {
  const { onSave } = await show();
  expect(screen.getByText(/From page 50/)).toBeTruthy();
  expect(ringValue(pageRing)).toBe(50);
  expect(ringValue(minutesRing)).toBe(15);
  await typePage('80');
  await save();
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith(
      { startPage: 50, endPage: 80, minutes: 15, notes: NO_NOTES },
      false,
    ),
  );
});

test('the page count opens a prompt from the disc', async () => {
  await show();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Total pages, 300' }),
  );
  expect(screen.getByLabelText('Total pages').props.value).toBe('300');
});

test('a new page count is saved at once, and its refusal shows', async () => {
  const onTotalPages = jest.fn(async () => "The book can't be shorter.");
  const { onSave } = await show({ onTotalPages });
  await typePage('80');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Total pages, 300' }),
  );
  await type('Total pages', '40');
  await fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(onTotalPages).toHaveBeenCalledWith(40));
  expect(screen.getByText("The book can't be shorter.")).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});

test('a book without its page count asks for it', async () => {
  await show({ totalPages: 0, initial: { startPage: 0 } });
  expect(screen.getByLabelText('Total pages')).toBeTruthy();
});

test('Done stays dim until a page is turned', async () => {
  const { onSave } = await show();
  expect(screen.getByLabelText('Done').props.accessibilityState).toMatchObject({
    disabled: true,
  });
  await save();
  expect(onSave).not.toHaveBeenCalled();
});

test('the page ring runs from where you started to the last page', async () => {
  await show();
  await fireEvent(pageRing(), 'accessibilityAction', {
    nativeEvent: { actionName: 'decrement' },
  });
  expect(ringValue(pageRing)).toBe(50);
  expect(pageRing().props.accessibilityValue).toMatchObject({
    min: 50,
    max: 300,
  });
});

test('the start page can be changed', async () => {
  const { onSave } = await show();
  await fireEvent.press(screen.getByLabelText('Started on page 50'));
  await type('Started on page', '60');
  await fireEvent.press(screen.getByText('Save'));
  await typePage('80');
  await turn(minutesRing, 45);
  await save();
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith(
      { startPage: 60, endPage: 80, minutes: 45, notes: NO_NOTES },
      false,
    ),
  );
});

test('while the timer runs it turns the minutes ring, and Done takes its time', async () => {
  const takeTimerMinutes = jest.fn(() => 33);
  const { onSave } = await show({
    takeTimerMinutes,
    clock: { elapsedMs: 32 * 60_000 + 40_000, running: true },
  });
  expect(ringValue(minutesRing)).toBe(32);
  expect(screen.getByText('32:40')).toBeTruthy();
  await typePage('80');
  await save();
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith(
      {
        startPage: 50,
        endPage: 80,
        minutes: 33,
        notes: NO_NOTES,
        timedMinutes: 33,
      },
      true,
    ),
  );
});

test('the timer’s minutes can be changed after it stops, and what it measured is kept', async () => {
  const { onSave } = await show({ timerMinutes: { minutes: 25, at: 1 } });
  expect(ringValue(minutesRing)).toBe(25);
  await turn(minutesRing, 45);
  await typePage('80');
  await save();
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith(
      {
        startPage: 50,
        endPage: 80,
        minutes: 45,
        notes: NO_NOTES,
        timedMinutes: 25,
      },
      false,
    ),
  );
});

test('the title and author wait in the bar until the cover scrolls away', async () => {
  await show({ bookTitle: 'Dune', author: 'Frank Herbert' });
  const bar = () =>
    screen.getByTestId('log-bar-title', { includeHiddenElements: true });
  expect(bar().props.accessibilityElementsHidden).toBe(true);
  await fireEvent.scroll(screen.getByText(/From page 50/), {
    nativeEvent: { contentOffset: { y: 400 } },
  });
  expect(bar().props.accessibilityElementsHidden).toBe(false);
});

test('over 150 pages an hour asks before saving', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { onSave } = await show();
  await fireEvent.press(screen.getByLabelText('Type the page, 50'));
  await type('Page you reached', '250');
  await fireEvent.press(screen.getByText('Save'));
  await fireEvent.press(screen.getByLabelText('Type the minutes, 15'));
  await type('Minutes', '30');
  await fireEvent.press(screen.getByText('Save'));
  await save();
  expect(alert).toHaveBeenCalledWith(
    'Save this session?',
    'That was 200 pages in 30 minutes. Is that right?',
    expect.any(Array),
  );
  expect(onSave).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2] as {
    text: string;
    onPress?: () => void;
  }[];
  buttons.find(b => b.text === 'Save')?.onPress?.();
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  alert.mockRestore();
});

test('deleting a session asks first', async () => {
  const onDelete = jest.fn(async () => {});
  await show({ onDelete });
  await fireEvent.press(screen.getByText('Delete session'));
  expect(
    screen.getByText(
      'This session will be deleted. Your page and weekly totals change to match.',
    ),
  ).toBeTruthy();
  expect(onDelete).not.toHaveBeenCalled();
  await fireEvent.press(screen.getAllByText('Delete session').at(-1)!);
  expect(onDelete).toHaveBeenCalled();
});

const openTab = async (name: string) =>
  await fireEvent.press(screen.getByRole('tab', { name }));

test('notes and quotes wait in their tabs, and are saved with the session', async () => {
  const { onSave } = await show({ words: <Text>the words</Text> });
  expect(screen.getByRole('tab', { name: 'Words' })).toBeSelected();
  expect(screen.getByText('the words')).toBeTruthy();
  expect(screen.queryByLabelText('A thought')).toBeNull();
  await typePage('80');
  await openTab('Notes');
  // A new session asks where you stopped and how it felt after Done.
  expect(screen.queryByLabelText('Stopped at')).toBeNull();
  await type('A thought', 'Paul tested');
  await openTab('Quotes');
  await type('A quote', 'Fear is the mind-killer.');
  await type('Quote page', '400');
  // The refusal sits above the disc, so it shows whichever tab is open.
  await openTab('Words');
  await save();
  expect(
    screen.getByText("The quote's page needs to be from 0 to 300."),
  ).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
  await openTab('Quotes');
  expect(screen.getByLabelText('A quote').props.value).toBe(
    'Fear is the mind-killer.',
  );
  await type('Quote page', '72');
  await save();
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith(
      {
        startPage: 50,
        endPage: 80,
        minutes: 15,
        notes: {
          chapter: null,
          feeling: null,
          note: 'Paul tested',
          quote: 'Fear is the mind-killer.',
          quotePage: 72,
        },
      },
      false,
    ),
  );
});

test('an edited session opens with its pages, minutes and notes, and keeps how it felt in Notes', async () => {
  await show({
    title: 'Edit session',
    editing: true,
    initial: {
      startPage: 50,
      endPage: 80,
      minutes: 37,
      notes: { ...NO_NOTES, note: 'Slow middle' },
    },
  });
  expect(ringValue(pageRing)).toBe(80);
  expect(ringValue(minutesRing)).toBe(37);
  await openTab('Notes');
  expect(screen.getByLabelText('A thought').props.value).toBe('Slow middle');
  expect(screen.getByLabelText('Stopped at')).toBeTruthy();
  expect(screen.getByText('Gripped')).toBeTruthy();
});

test('Back is always there; Discard only once something would be lost', async () => {
  const { onBack, onDiscard } = await show();
  expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
  await typePage('80');
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(onDiscard).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
  expect(onDiscard).toHaveBeenCalledTimes(1);
});

test('Discard also shows for a timer or a session brought back', async () => {
  await show({ holding: true });
  expect(screen.getByRole('button', { name: 'Discard' })).toBeTruthy();
});

test('shows the edition and the pace when given', async () => {
  await show({
    edition: 'Ace · 1965',
    pace: 'About 40 pages an hour · about 6 h left',
  });
  expect(screen.getByText('Ace · 1965')).toBeTruthy();
  expect(
    screen.getByText('About 40 pages an hour · about 6 h left'),
  ).toBeTruthy();
});

test("the disc's Quote opens its tab; earlier quotes sit under the field, read only", async () => {
  await show({
    openNote: { field: 'quote', at: 1 },
    past: {
      quotes: [{ sessionId: 's1', endedAt: 1, title: '“Old”', detail: 'p. 7' }],
      notes: [],
    },
  });
  expect(screen.getByRole('tab', { name: 'Quotes' })).toBeSelected();
  expect(screen.getByText('From this book')).toBeTruthy();
  expect(screen.getByText('“Old”')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Old/ })).toBeNull();
  await openTab('Notes');
  expect(screen.getByText('Notes you made earlier show here.')).toBeTruthy();
});

test('Enter or Add quote keeps a quote and clears the field for the next', async () => {
  const onAddQuote = jest.fn(async () => null);
  await show({ onAddQuote, openNote: { field: 'quote', at: 1 } });
  expect(screen.queryByRole('button', { name: 'Add quote' })).toBeNull();
  await type('A quote', 'First');
  await type('Quote page', '72');
  expect(screen.getByLabelText('A quote').props.submitBehavior).toBe('submit');
  await fireEvent(screen.getByLabelText('A quote'), 'submitEditing');
  expect(onAddQuote).toHaveBeenLastCalledWith({ text: 'First', page: 72 }, 300);
  await waitFor(() =>
    expect(screen.getByLabelText('A quote').props.value).toBe(''),
  );
  await type('A quote', 'Second');
  expect(screen.getByLabelText('Quote page').props.value).toBe('');
  await fireEvent.press(screen.getByRole('button', { name: 'Add quote' }));
  expect(onAddQuote).toHaveBeenLastCalledWith(
    { text: 'Second', page: null },
    300,
  );
  await fireEvent(screen.getByLabelText('A quote'), 'submitEditing');
  expect(onAddQuote).toHaveBeenCalledTimes(2);
});

test('a quote that cannot be kept stays in the field, with why', async () => {
  const onAddQuote = jest.fn(async () => 'The page needs to be from 1 to 300.');
  await show({ onAddQuote, openNote: { field: 'quote', at: 1 } });
  await type('A quote', 'First');
  await type('Quote page', '400');
  await fireEvent.press(screen.getByRole('button', { name: 'Add quote' }));
  expect(
    await screen.findByText('The page needs to be from 1 to 300.'),
  ).toBeTruthy();
  expect(screen.getByLabelText('A quote').props.value).toBe('First');
});

/** Stands in for the Words list: something only it holds, like a half-typed word. */
function Draft() {
  const [value, setValue] = React.useState('');
  return (
    <TextInput
      accessibilityLabel="Draft"
      value={value}
      onChangeText={setValue}
    />
  );
}

test('what the Words tab holds survives a switch to Quotes and back', async () => {
  await show({ words: <Draft /> });
  await type('Draft', 'kanly');
  await openTab('Quotes');
  expect(screen.queryByLabelText('Draft')).toBeNull();
  await openTab('Words');
  expect(screen.getByLabelText('Draft').props.value).toBe('kanly');
});

test('with Reduce Motion the disc is the whole slice, fading in, so Done can be reached', async () => {
  mockReduced = true;
  try {
    await show();
    const grow = StyleSheet.flatten(
      screen.getByTestId('log-disc-grow').props.style,
    );
    expect(grow.width).toBeGreaterThan(sizes.dial);
    expect(grow.height).toBeGreaterThan(sizes.dial);
    expect(grow.borderRadius).toBe(0);
  } finally {
    mockReduced = false;
  }
});

test('a scanned page turns the disc, and one before your start is refused', async () => {
  const onSave = jest.fn(async () => {});
  const form = (scanned: LogFormProps['scanned']) => (
    <GestureHandlerRootView>
      <LogForm
        title="Log reading"
        totalPages={300}
        initial={{ startPage: 50 }}
        onSave={onSave}
        onBack={jest.fn()}
        onDiscard={jest.fn()}
        scanned={scanned}
      />
    </GestureHandlerRootView>
  );
  const view = await render(form(null));
  await view.rerender(form({ page: 84, at: 1 }));
  expect(ringValue(pageRing)).toBe(84);
  await view.rerender(form({ page: 12, at: 2 }));
  expect(ringValue(pageRing)).toBe(84);
  expect(screen.getByText(/Page 12 is before page 50/)).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});

test('Quotes has Scan a page, which starts on the disc’s page', async () => {
  const onScan = jest.fn();
  await show({ onScan, initial: { startPage: 50, tab: 'quotes' } });
  await typePage('53');
  await fireEvent.press(screen.getByText('Scan a page'));
  expect(onScan).toHaveBeenCalledWith(53);
});
