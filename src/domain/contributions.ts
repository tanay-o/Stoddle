// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a reader gives a circle about one of its books (0.11.0, the user's request): a quote, a
 * thought from a session, or the Open Library cover id of the cover they wear. Only text and a
 * number travel, in the giver's own member doc (`p.<address>`, collection `shared`), so no image
 * goes over the mesh. Each member's phone keeps what it receives, even after the giver leaves:
 * what is shared is the circle's for good.
 */
import { asJson, collection, isObject } from './docJson';
import type { DataValue } from './types';

export const SHARED_COLLECTION = 'shared';
/** The most a quote or thought may hold. */
export const SHARED_TEXT_MAX = 2000;

export type Contribution =
  | {
      book: string;
      kind: 'quote' | 'thought';
      text: string;
      page?: number;
      at: number;
    }
  | { book: string; kind: 'cover'; coverId: number; at: number };

export type ReceivedContribution = Contribution & {
  /** Its key in the giver's `shared` collection. */
  key: string;
  /** The giver's address. */
  by: string;
};

export function contributionValue(item: Contribution): DataValue {
  return { kind: 'text', value: JSON.stringify(item) };
}

function parse(value: unknown): Contribution | null {
  if (!isObject(value)) return null;
  const { book, kind, at } = value;
  if (typeof book !== 'string' || book === '' || typeof at !== 'number')
    return null;
  if (kind === 'cover') {
    const id = value.coverId;
    return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
      ? { book, kind, coverId: id, at }
      : null;
  }
  if (kind !== 'quote' && kind !== 'thought') return null;
  const text = value.text;
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (trimmed === '' || trimmed.length > SHARED_TEXT_MAX) return null;
  const page = value.page;
  return {
    book,
    kind,
    text: trimmed,
    ...(typeof page === 'number' && Number.isInteger(page) && page >= 0
      ? { page }
      : {}),
    at,
  };
}

/** What one member has shared, from their member doc, oldest first. Bad entries are left out. */
export function contributionsFromDoc(
  doc: unknown,
  by: string,
): ReceivedContribution[] {
  const shared = collection(doc, SHARED_COLLECTION);
  if (!isObject(shared)) return [];
  const out: ReceivedContribution[] = [];
  for (const [key, raw] of Object.entries(shared)) {
    const item = parse(asJson(raw));
    if (item) out.push({ key, by, ...item });
  }
  return out.sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1));
}
