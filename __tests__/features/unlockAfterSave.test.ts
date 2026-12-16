// SPDX-License-Identifier: AGPL-3.0-or-later
import * as library from '../../src/stores/library';
import { unlockAfterSave } from '../../src/features/log/unlockAfterSave';
import { useBloom } from '../../src/stores/bloom';
import { useUnlocks } from '../../src/stores/unlocks';

const q50 = {
  kind: 'reading' as const,
  bookId: 'b',
  readNumber: 1,
  milestone: 'q50' as const,
};

beforeEach(() => {
  useUnlocks.setState({
    editions: { b: [{ editionKey: 'e1', coverId: 1, year: null }] },
    ahead: { downloaded: [1], missing: [], ready: { b: [1] } },
    unlocks: [],
  });
  useBloom.setState({ balance: 60 });
});

test('a save that crossed a quarter opens the book on its locked card', () => {
  jest.spyOn(library, 'lastEarnedReading').mockReturnValue([q50]);
  const navigate = jest.fn();
  expect(unlockAfterSave('b', navigate)).toBe(true);
  expect(navigate).toHaveBeenCalledWith('Book', { id: 'b', unlock: true });
});

test('a save that earned nothing stays on Log', () => {
  jest.spyOn(library, 'lastEarnedReading').mockReturnValue([]);
  const navigate = jest.fn();
  expect(unlockAfterSave('b', navigate)).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
});

test('a save that crossed a quarter with less than 20 Bloom stays on Log', () => {
  jest.spyOn(library, 'lastEarnedReading').mockReturnValue([q50]);
  useBloom.setState({ balance: 19 });
  const navigate = jest.fn();
  expect(unlockAfterSave('b', navigate)).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
});

test('a save with no locked cover on the phone stays on Log (2026-12-16)', () => {
  jest.spyOn(library, 'lastEarnedReading').mockReturnValue([q50]);
  useUnlocks.setState({ ahead: { downloaded: [], missing: [], ready: {} } });
  const navigate = jest.fn();
  expect(unlockAfterSave('b', navigate)).toBe(false);
});
