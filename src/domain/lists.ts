// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lists you make yourself (0.10.0), beside the five piles: a name and the books on it. A book can
 * be on any number of lists and stays in its pile; a list holds no books of its own, so deleting
 * one never deletes a book. On the phone only.
 */
import { BOOK_STATUSES } from './library';
import type { BookStatus } from './library';

export const LIST_NAME_MAX = 40;

export interface BookList {
  id: string;
  name: string;
  createdAt: number;
  /** Its place among the lists, from 0. */
  position: number;
}

/** A list name, trimmed with its spaces folded, or null when empty or longer than 40. */
export function cleanListName(name: string): string | null {
  const clean = name.replace(/\s+/g, ' ').trim();
  return clean.length > 0 && clean.length <= LIST_NAME_MAX ? clean : null;
}

/** One stop on Me's shelf wheel: a pile or a list. */
export type ShelfEntry =
  | { kind: 'pile'; status: BookStatus }
  | { kind: 'list'; id: string };

/** The shelf wheel's stops: the five piles in their order, then the lists by position. */
export function shelfEntries(lists: BookList[]): ShelfEntry[] {
  return [
    ...BOOK_STATUSES.map(status => ({ kind: 'pile' as const, status })),
    ...[...lists]
      .sort((a, b) => a.position - b.position)
      .map(l => ({ kind: 'list' as const, id: l.id })),
  ];
}
