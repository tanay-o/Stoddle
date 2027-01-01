// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reads a circle's books together with the ones members suggest (F18). A waiting suggestion has the
 * id its book will have, so its cover and photos travel as a circle book's do, and stay when it
 * is added.
 */
import { circleBooksFromDoc } from '../domain/circleBooks';
import type { CircleBook } from '../domain/circleBooks';
import { suggestionsFromDocs } from '../domain/bookSuggestions';
import type { BookSuggestion } from '../domain/bookSuggestions';
import { isDemoPerson } from '../domain/demo';
import { CIRCLE_DOC, memberDocName, memberOfDoc } from '../domain/docs';
import type { BookMeta } from '../domain/types';
import { services } from './services';

export async function readSuggestions(
  circle: string,
): Promise<{ books: CircleBook[]; suggestions: BookSuggestion[] }> {
  const { mesh } = services();
  const [room, info, docs] = await Promise.all([
    mesh.docJson(circle, CIRCLE_DOC).catch(() => null),
    mesh.circleInfo(circle).catch(() => null),
    mesh.listDocs(circle).catch(() => [] as string[]),
  ]);
  // The demo's people are in no circle: one of them suggests a book in the demo's.
  const made = docs.map(memberOfDoc).filter(a => a !== null && isDemoPerson(a));
  const members = await Promise.all(
    [...(info?.members ?? []), ...(made as string[])].map(async address => ({
      address,
      doc: await mesh
        .docJson(circle, memberDocName(address))
        .catch(() => null),
    })),
  );
  return {
    books: circleBooksFromDoc(room),
    suggestions: suggestionsFromDocs(room, members),
  };
}

/** Every book whose cover the circle's phones keep: its own, and those waiting to join. */
export async function coveredBooks(
  circle: string,
): Promise<{ id: string; book: BookMeta }[]> {
  const { books, suggestions } = await readSuggestions(circle);
  return [...books, ...suggestions.filter(s => s.state === 'waiting')];
}
