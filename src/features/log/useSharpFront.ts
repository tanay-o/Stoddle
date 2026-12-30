// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The front a 3D book wears on its own page (2026-12-30): Open Library's large picture once it is
 * on the phone. A front the reader photographed is theirs, and nothing is fetched for it.
 */
import { useEffect } from 'react';

import type { BookCopy } from '../../domain/bookCopy';
import { sharpOf, useSharpFronts } from '../../stores/sharpFronts';
import { samePicture } from '../../ui/bookPhoto';

export function useSharpFront(
  bookId: string,
  copy: BookCopy | null,
  /** False until the book has landed: a new front is painted again. */
  ready = true,
): string | null {
  const kept = useSharpFronts(state => state.fronts[bookId]);
  const front = copy?.front ?? null;
  const theirs = copy?.frontSource === 'photo';
  useEffect(() => {
    if (!front || theirs || !ready) return;
    useSharpFronts
      .getState()
      .fetch(bookId, front, samePicture)
      .catch(error => console.warn('[sharp front]', error));
  }, [bookId, front, theirs, ready]);
  return front && !theirs ? sharpOf(kept, front) : front;
}
