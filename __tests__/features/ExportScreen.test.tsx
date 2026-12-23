// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ExportScreen } from '../../src/features/me/ExportScreen';
import { exportData } from '../../src/stores/exportData';
import { useLibrary } from '../../src/stores/library';
import { useLists } from '../../src/stores/lists';
import { useProfiles } from '../../src/stores/profiles';
import { useWords } from '../../src/stores/words';

jest.mock('../../src/stores/exportData', () => ({
  exportData: jest.fn(),
}));

const run = exportData as jest.Mock;

const profile = (id: string, label: string, name: string) =>
  ({ id, label, name, handle: id, colour: 'oxblood' } as never);

beforeEach(() => {
  jest.clearAllMocks();
  useLibrary.setState({
    books: [{ id: 'b', status: 'finished' } as never],
    reads: [],
    sessions: [{ id: 's' } as never],
  });
  useLists.setState({ lists: [], loaded: true });
  useWords.setState({ words: [], loaded: true });
  useProfiles.setState({
    profiles: [profile('p1', 'Me', 'Asha'), profile('p2', 'Book club', 'A.')],
    activeId: 'p1',
  });
});

async function press(text: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
}

test('exports a Stoddle file with the active profile by default', async () => {
  run.mockResolvedValue('saved');
  await render(<ExportScreen />);
  expect(screen.getByText('Me · Asha')).toBeTruthy();
  expect(
    screen.getByText(
      'Circles, chats, messages and friends stay on this phone.',
    ),
  ).toBeTruthy();
  await press('Export');
  expect(run).toHaveBeenCalledWith('stoddle', ['p1']);
  expect(screen.getByText('Saved.')).toBeTruthy();
});

test('a CSV format hides the profiles and sends none', async () => {
  run.mockResolvedValue('cancelled');
  await render(<ExportScreen />);
  await press('Goodreads');
  expect(screen.queryByText('Me · Asha')).toBeNull();
  await press('Export');
  expect(run).toHaveBeenCalledWith('goodreads', []);
  expect(screen.queryByText('Saved.')).toBeNull();
});

test('a failed export offers to try again', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  run.mockRejectedValue(new Error('Disk full'));
  await render(<ExportScreen />);
  await press('Export');
  expect(alert.mock.calls[0][0]).toBe("Your file wasn't saved");
  expect(alert.mock.calls[0][1]).toBe(
    'Nothing on your shelf changed. Try again.',
  );
  expect(alert.mock.calls[0][2]!.map(b => b.text)).toEqual([
    'Cancel',
    'Try again',
  ]);
});
