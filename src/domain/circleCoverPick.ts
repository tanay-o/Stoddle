// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Circle covers over the mesh (2026-12-05, user's decision): each member's doc says which circle
 * books' covers it holds, by the SDK's attachment hash. Every phone picks the same cover for a
 * book from those, and asks a member who holds it for the bytes.
 */
import { asJson, collection, isObject } from './docJson';

/** The member doc collection listing the covers a member holds, by circle book id. */
export const COVER_HOLDS_COLLECTION = 'coverHolds';
/** The member doc collection with the same covers as SDK attachment references. */
export const COVER_REFS_COLLECTION = 'covers';
/** The SDK's cap for one attachment fetched from a group member. */
export const MAX_ATTACHMENT_BYTES = 1024 * 1024;

/**
 * One member holding one book's cover. `at` is when that cover was first chosen for the circle;
 * `of` is the book it was for (`circleBookKey`), so an edited book drops it.
 */
export interface PublishedCover {
  book: string;
  by: string;
  hash: string;
  size: number;
  mime: string;
  at: number;
  of: string;
}

/** What a member writes under `coverHolds`, as JSON text. */
export interface CoverHold {
  hash: string;
  size: number;
  mime: string;
  at: number;
  of: string;
}

/** What a circle book is, the same on every phone: its ISBN, else its title and author. */
export function circleBookKey(book: {
  isbn?: string;
  title: string;
  author: string;
}): string {
  return book.isbn ?? `title:${book.title.trim()}/${book.author.trim()}`;
}

function parseHold(value: unknown): CoverHold | null {
  if (!isObject(value)) return null;
  const { hash, size, mime, at, of } = value;
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return null;
  if (typeof size !== 'number' || size <= 0 || size > MAX_ATTACHMENT_BYTES)
    return null;
  if (mime !== 'image/jpeg' && mime !== 'image/png') return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  if (typeof of !== 'string' || of === '') return null;
  return { hash, size, mime, at, of };
}

/** The covers one member's doc says it holds. */
export function coverHoldsFromDoc(doc: unknown, by: string): PublishedCover[] {
  const holds = collection(doc, COVER_HOLDS_COLLECTION);
  if (!isObject(holds)) return [];
  const out: PublishedCover[] = [];
  for (const [book, raw] of Object.entries(holds)) {
    const hold = parseHold(asJson(raw));
    if (hold) out.push({ book, by, ...hold });
  }
  return out;
}

/**
 * The cover every phone shows for one book: the one chosen last (newest `at`), so a cover a member
 * shares on purpose takes over; on a tie an admin's, then the lower hash. Null when nobody holds one.
 */
export function pickCircleCover(
  published: PublishedCover[],
  book: string,
  admins: ReadonlySet<string>,
  of?: string,
): PublishedCover | null {
  let best: PublishedCover | null = null;
  for (const cover of published) {
    if (cover.book !== book) continue;
    if (of !== undefined && cover.of !== of) continue;
    if (
      !best ||
      cover.at > best.at ||
      (cover.at === best.at &&
        (admins.has(cover.by) && !admins.has(best.by)
          ? true
          : admins.has(cover.by) === admins.has(best.by) &&
            cover.hash < best.hash))
    )
      best = cover;
  }
  return best;
}

/** Who to ask for a cover's bytes: members nearby first, then the rest, never this phone. */
export function holdersOf(
  published: PublishedCover[],
  book: string,
  hash: string,
  me: string | null,
  nearby: ReadonlySet<string>,
): string[] {
  const holders = [
    ...new Set(
      published
        .filter(c => c.book === book && c.hash === hash && c.by !== me)
        .map(c => c.by),
    ),
  ];
  return [
    ...holders.filter(a => nearby.has(a)),
    ...holders.filter(a => !nearby.has(a)),
  ];
}

/** The picture type of base64 bytes, from their first bytes; null for anything but JPEG or PNG. */
export function imageMime(base64: string): 'image/jpeg' | 'image/png' | null {
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  return null;
}

/** The byte length of base64 text. */
export function base64Size(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/** A `data:` URI's base64 bytes and type, or null when it isn't a JPEG or PNG one. */
export function splitDataUri(
  uri: string,
): { base64: string; mime: 'image/jpeg' | 'image/png' } | null {
  const match = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(uri);
  if (!match) return null;
  return { base64: match[2], mime: match[1] as 'image/jpeg' | 'image/png' };
}
