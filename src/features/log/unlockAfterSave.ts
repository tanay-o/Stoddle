// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * After a save: if it paid this book a reading milestone, there is Bloom enough for an unlock and
 * a downloaded cover is left to unlock, the book view opens on the nearest locked card. Streak and meetup
 * Bloom never interrupt.
 */
import { opensToUnlock } from '../../domain/unlocks';
import { useBloom } from '../../stores/bloom';
import { lastEarnedReading, useLibrary } from '../../stores/library';
import { useUnlocks } from '../../stores/unlocks';

export function shouldOpenUnlock(bookId: string): boolean {
  // A borrowed book keeps its lender's cover (1.2).
  if (useLibrary.getState().books.find(b => b.id === bookId)?.borrowed)
    return false;
  const { editions, unlocks, ahead } = useUnlocks.getState();
  // Only covers already on the phone can be opened (2026-12-16).
  const ready = new Set(ahead.ready[bookId] ?? []);
  return opensToUnlock(
    bookId,
    lastEarnedReading(),
    useBloom.getState().balance,
    (editions[bookId] ?? []).filter(e => ready.has(e.coverId)),
    unlocks.filter(u => u.bookId === bookId).map(u => u.coverId),
  );
}

/**
 * Read straight after the save: anything saved after it (such as How was it?) overwrites what the
 * library knows of the last reading earned.
 */
export function unlockAfterSave(
  bookId: string,
  navigate: (screen: 'Book', params: { id: string; unlock: true }) => void,
): boolean {
  const open = shouldOpenUnlock(bookId);
  if (open) navigate('Book', { id: bookId, unlock: true });
  return open;
}
