// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Members suggest a book (F18): suggesting one, taking it back, and an admin adding or declining it,
 * in any circle. The rules are `domain/bookSuggestions.ts`.
 */
import { ulid } from 'ulid';

import { getCopy } from '../data/bookCopies';
import { deleteCircleCover, putCircleCover } from '../data/circleCovers';
import {
  DECLINED_COLLECTION,
  SUGGESTED_COLLECTION,
  clearedBook,
  suggestionProblem,
} from '../domain/bookSuggestions';
import type { BookSuggestion, SuggestError } from '../domain/bookSuggestions';
import {
  COVER_HOLDS_COLLECTION,
  COVER_REFS_COLLECTION,
  circleBookKey,
} from '../domain/circleCoverPick';
import { COPY_PHOTOS_COLLECTION } from '../domain/circlePhotos';
import { CIRCLE_DOC, ownMemberDoc, toJsonValue } from '../domain/docs';
import type { BookMeta } from '../domain/types';
import { validateCircleBook } from '../domain/validate';
import type { CircleBookError, CircleBookInput } from '../domain/validate';
import { MeshError } from '../mesh/MeshError';
import { requireAdmin } from './admin';
import { librarySize } from './bookSizes';
import { addCircleBook, useCircle } from './circle';
import { syncMeshCovers } from './circleCoverSync';
import { useCirclePhotos } from './circlePhotos';
import { useEvents } from './events';
import { meshReady } from './identity';
import { useLibrary } from './library';
import { services } from './services';
import { tidyShared } from './sharedItems';
import { readSuggestions } from './suggestedBooks';

const warn = (error: unknown) => console.warn('[suggest]', error);

/** Shows what changed: the open circle, and what waits in every circle. */
async function show(circle: string): Promise<void> {
  if (useCircle.getState().circleId === circle)
    await useCircle.getState().load(circle);
  await useEvents.getState().refresh(circle).catch(warn);
}

function ownDoc(): { me: string; doc: string } {
  const me = services().mesh.address();
  if (!me) throw new MeshError('SESSION_NOT_READY', 'Syncing has not started');
  return { me, doc: ownMemberDoc(me, me) };
}

/**
 * Keeps the reader's own cover as the suggestion's, so the circle gets it from this phone and nobody
 * looks it up. A friend's copy lent to them is the friend's, and a Stoddle pick is never shared.
 * Returns whether the copy is the reader's own, so its photos may go too.
 */
async function giveCover(
  circle: string,
  id: string,
  book: BookMeta,
  libraryBookId: string | null | undefined,
): Promise<boolean> {
  const { books, covers } = useLibrary.getState();
  const mine = books.find(b => b.id === libraryBookId);
  if (!mine || mine.borrowed || mine.stoddle) return false;
  const db = await services().db;
  const front = mine.owned ? (await getCopy(db, mine.id))?.front : null;
  const image = front ?? covers[mine.id];
  if (image)
    await putCircleCover(db, circle, id, { isbn: circleBookKey(book), image });
  return mine.owned === true;
}

/** Suggests a book to a circle, with the photos of the reader's own copy when they own it. */
export async function suggestBook(
  circle: string,
  input: CircleBookInput,
): Promise<{ ok: true; id: string } | { ok: false; errors: SuggestError[] }> {
  const errors = validateCircleBook(input);
  if (errors.length > 0) return { ok: false, errors };
  await meshReady();
  const { mesh } = services();
  const { me, doc } = ownDoc();
  const book = clearedBook(input);
  const { books, suggestions } = await readSuggestions(circle);
  const problem = suggestionProblem(book, me, books, suggestions);
  if (problem) return { ok: false, errors: [problem] };
  // React Native has no crypto source for ulid's default.
  const id = ulid(Date.now(), Math.random);
  const own = await giveCover(circle, id, book, input.libraryBookId).catch(
    error => {
      warn(error);
      return false;
    },
  );
  const size = librarySize(input.libraryBookId);
  await mesh.mapSet(
    circle,
    doc,
    SUGGESTED_COLLECTION,
    id,
    toJsonValue({ book, at: Date.now(), ...(size ? { size } : {}) }),
  );
  // It is suggested by now: a cover or photo that fails is no reason to suggest it twice. That this
  // phone has the cover is said with it, before anyone looks it up.
  await syncMeshCovers(circle).catch(warn);
  if (own && input.libraryBookId)
    await useCirclePhotos
      .getState()
      .share(circle, id, input.libraryBookId)
      .catch(warn);
  mesh.flush(circle, doc, true);
  tidyShared(circle).catch(warn);
  await show(circle);
  return { ok: true, id };
}

/** Takes back a suggestion of the reader's own, or clears one that was declined. */
export async function takeSuggestionBack(
  circle: string,
  id: string,
): Promise<void> {
  await meshReady();
  const { mesh } = services();
  const { doc } = ownDoc();
  await mesh.mapDelete(circle, doc, SUGGESTED_COLLECTION, id);
  for (const held of [COVER_HOLDS_COLLECTION, COVER_REFS_COLLECTION])
    if ((await mesh.mapGet(circle, doc, held, id)) !== null)
      await mesh.mapDelete(circle, doc, held, id);
  if ((await mesh.mapGet(circle, doc, COPY_PHOTOS_COLLECTION, id)) !== null)
    await useCirclePhotos.getState().unshare(circle, id);
  mesh.flush(circle, doc, true);
  await deleteCircleCover(await services().db, circle, id);
  await show(circle);
}

/** Admins only: adds a suggested book, as it is or as the admin changed it (`input`). */
export async function addSuggestion(
  circle: string,
  id: string,
  input?: CircleBookInput,
  /** Whose it was, for a form that opened before they took it back. */
  by?: string,
): Promise<{ ok: true; id: string } | { ok: false; errors: CircleBookError[] }> {
  await meshReady();
  await requireAdmin(circle);
  const { books, suggestions } = await readSuggestions(circle);
  const found = suggestions.find(s => s.id === id);
  const from = found?.by ?? by;
  const what = input ?? found?.book;
  if (!what || !from) {
    // Another admin added it, or it was taken back: there is nothing left to do.
    if (!books.some(b => b.id === id))
      throw new MeshError('UNKNOWN', 'That suggestion is gone');
    await show(circle);
    return { ok: true, id };
  }
  const made = await addCircleBook(circle, what, {
    id,
    by: from,
    size: found?.size,
  });
  if (made.ok) await show(circle);
  return made;
}

/** Admins only. The suggester sees that it was not added, until they clear it. */
export async function declineSuggestion(
  circle: string,
  id: string,
): Promise<void> {
  await meshReady();
  await requireAdmin(circle);
  const { mesh } = services();
  await mesh.mapSet(circle, CIRCLE_DOC, DECLINED_COLLECTION, id, {
    kind: 'int',
    value: Date.now(),
  });
  mesh.flush(circle, CIRCLE_DOC, true);
  await show(circle);
}

/** The reader's own suggestions that joined the circle leave their document. */
export async function clearAdded(circle: string): Promise<void> {
  const { mesh } = services();
  const me = mesh.address();
  if (!me) return;
  const doc = ownMemberDoc(me, me);
  const { books } = await readSuggestions(circle);
  let cleared = false;
  for (const { id, suggestedBy } of books) {
    if (suggestedBy !== me) continue;
    if ((await mesh.mapGet(circle, doc, SUGGESTED_COLLECTION, id)) === null)
      continue;
    await mesh.mapDelete(circle, doc, SUGGESTED_COLLECTION, id);
    cleared = true;
  }
  if (cleared) mesh.flush(circle, doc);
}

/** Call once, before the mesh starts. */
export function attachSuggestions(): () => void {
  return services().mesh.on('doc_changed', e => {
    if (e.doc === CIRCLE_DOC) clearAdded(e.circle).catch(() => {});
  });
}

export type { BookSuggestion };
