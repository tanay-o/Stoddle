// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Photos of a member's own copy, for a circle's book (2026-12-30, user's decision): every copy is
 * different, so a copy's front, spine and back go nowhere but with a loan, or to a circle when its
 * admin adds the book and says yes, or a member suggests it (F18). Their member doc says what there
 * is, by attachment hash. Phones ask for a suggested book's bytes by themselves, and for an admin's
 * only when the reader taps.
 */
import { MAX_ATTACHMENT_BYTES } from './circleCoverPick';
import { COPY_SIDES } from './bookCopy';
import type { CopySide } from './bookCopy';
import { asJson, collection, isObject } from './docJson';

/** By circle book id, in the sharer's member doc. */
export const COPY_PHOTOS_COLLECTION = 'copyPhotos';
/** The same photos as the SDK's attachment references, by `<book>.<side>`. */
export const COPY_PHOTO_REFS_COLLECTION = 'copyPhotoRefs';

export interface SharedPhoto {
  hash: string;
  size: number;
  mime: 'image/jpeg' | 'image/png';
}

export interface SharedCopy {
  /** Whose copy it is. */
  by: string;
  at: number;
  /** The book it was for (`circleBookKey`): an edited book drops it. */
  of: string;
  sides: Partial<Record<CopySide, SharedPhoto>>;
}

function photoIn(value: unknown): SharedPhoto | null {
  if (!isObject(value)) return null;
  const { hash, size, mime } = value;
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return null;
  if (typeof size !== 'number' || !(size > 0 && size <= MAX_ATTACHMENT_BYTES))
    return null;
  if (mime !== 'image/jpeg' && mime !== 'image/png') return null;
  return { hash, size, mime };
}

/** What one member's doc says they share, by circle book id. */
export function sharedCopiesFromDoc(
  doc: unknown,
  by: string,
): Record<string, SharedCopy> {
  const held = collection(doc, COPY_PHOTOS_COLLECTION);
  const out: Record<string, SharedCopy> = {};
  if (!isObject(held)) return out;
  for (const [book, raw] of Object.entries(held)) {
    const value = asJson(raw);
    if (!isObject(value) || !isObject(value.sides)) continue;
    const { at, of } = value;
    if (typeof at !== 'number' || !Number.isFinite(at)) continue;
    if (typeof of !== 'string' || of === '') continue;
    const sides: SharedCopy['sides'] = {};
    for (const side of COPY_SIDES) {
      const photo = photoIn(value.sides[side]);
      if (photo) sides[side] = photo;
    }
    // A front alone is the circle's cover, which every member has already.
    if (sides.spine || sides.back) out[book] = { by, at, of, sides };
  }
  return out;
}

/**
 * The copy a book shows: for the book as it is now, the one shared last by an admin or, for a book
 * a member suggested, by that member (`from`).
 */
export function pickSharedCopy(
  copies: readonly SharedCopy[],
  from: ReadonlySet<string>,
  of: string,
): SharedCopy | null {
  return copies
    .filter(copy => from.has(copy.by) && copy.of === of)
    .reduce<SharedCopy | null>(
      (best, copy) =>
        !best || copy.at > best.at || (copy.at === best.at && copy.by < best.by)
          ? copy
          : best,
      null,
    );
}

/** How many bytes are still to come, given the hashes on this phone. */
export const bytesToCome = (
  copy: SharedCopy,
  have: ReadonlySet<string>,
): number =>
  Object.values(copy.sides).reduce(
    (sum, photo) => sum + (have.has(photo.hash) ? 0 : photo.size),
    0,
  );

/** "480 KB", "1.2 MB". */
export function sizeSaid(bytes: number): string {
  if (bytes >= 1_000_000) return `${Math.round(bytes / 100_000) / 10} MB`;
  return `${Math.max(1, Math.round(bytes / 1000 / 10) * 10 || 1)} KB`;
}
