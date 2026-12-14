// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { NO_NOTES } from '../../src/domain/sessionNotes';
import type { Session } from '../../src/domain/types';
import { HowWasItCard } from '../../src/features/log/HowWasItCard';
import { useHowWasIt } from '../../src/stores/howWasIt';
import { useLog } from '../../src/stores/log';

const mockGoTo = jest.fn();
jest.mock('../../src/features/navigationRef', () => ({
  goTo: (...args: unknown[]) => mockGoTo(...args),
}));

const session: Session = {
  id: 's1',
  startPage: 50,
  endPage: 80,
  minutes: 20,
  endedAt: 1,
  source: 'manual',
};
const notes = { ...NO_NOTES, quote: 'Fear is the mind-killer.', note: 'Tense' };

let edit: jest.Mock;
beforeEach(() => {
  mockGoTo.mockClear();
  edit = jest.fn(async () => {});
  useLog.setState({ edit });
  useHowWasIt.setState({ request: null });
});

async function ask(unlock = false) {
  await render(<HowWasItCard />);
  await act(() =>
    useHowWasIt.getState().ask({ bookId: 'b1', session, notes, unlock }),
  );
}

test('nothing shows until a session is saved', async () => {
  await render(<HowWasItCard />);
  expect(screen.queryByText('How was it?')).toBeNull();
});

test('Save merges into the saved notes, keeping the quote and thought', async () => {
  await ask();
  expect(screen.getByText('How was it?')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Calm')));
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Stopped at'), 'Chapter 3'),
  );
  await act(() => fireEvent.press(screen.getByText('Save')));
  expect(edit).toHaveBeenCalledWith('b1', session, {
    ...notes,
    feeling: 'calm',
    chapter: 'Chapter 3',
  });
  expect(useHowWasIt.getState().request).toBeNull();
});

test('Skip leaves the session as saved', async () => {
  await ask();
  await act(() => fireEvent.press(screen.getByText('Skip')));
  expect(edit).not.toHaveBeenCalled();
  expect(useHowWasIt.getState().request).toBeNull();
});

test('the unlock opens after the card, not before', async () => {
  await ask(true);
  expect(mockGoTo).not.toHaveBeenCalled();
  await act(() => fireEvent.press(screen.getByText('Skip')));
  expect(mockGoTo).toHaveBeenCalledWith('Log', 'Book', {
    id: 'b1',
    unlock: true,
  });
});
