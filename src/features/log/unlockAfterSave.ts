// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * After a save: if it paid this book a reading milestone, there is Bloom enough to open a cover and
 * the book has one left, the book view opens, where the plus is. Streak and meetup Bloom never
 * interrupt.
 */
import { coverLeft, opensToUnlock } from '../../domain/unlocks';
import { useAppearance } from '../../stores/appearance';
import { useBloom } from '../../stores/bloom';
import { lastEarnedReading, useLibrary } from '../../stores/library';
import { useUnlocks } from '../../stores/unlocks';

export function shouldOpenUnlock(bookId: string): boolean {
  // A borrowed book keeps its lender's cover (1.2).
  if (useLibrary.getState().books.find(b => b.id === bookId)?.borrowed)
    return false;
  const { editions, unlocks, ahead } = useUnlocks.getState();
  const covers = {
    ready: new Set(ahead.ready[bookId] ?? []),
    tried: new Set([...ahead.downloaded, ...ahead.missing]),
  };
  const lookups = useAppearance.getState().internet !== 'never';
  return opensToUnlock(
    bookId,
    lastEarnedReading(),
    useBloom.getState().balance,
    (editions[bookId] ?? []).filter(e => coverLeft([e], covers, lookups)),
    unlocks.filter(u => u.bookId === bookId).map(u => u.coverId),
  );
}

/**
 * Read straight after the save: anything saved after it (such as How was it?) overwrites what the
 * library knows of the last reading earned.
 */
export function unlockAfterSave(
  bookId: string,
  navigate: (screen: 'Book', params: { id: string }) => void,
): boolean {
  const open = shouldOpenUnlock(bookId);
  if (open) navigate('Book', { id: bookId });
  return open;
}
