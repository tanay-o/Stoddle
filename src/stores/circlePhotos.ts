// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Photos of a member's copy of a circle's book (2026-12-30): shared when an admin adds it and says
 * yes, or when a member suggests a book they own (F18). They come from that member's phone: a
 * suggested book's by themselves, an admin's when a member taps Get the photos. They go only to that
 * circle's members, phone to phone, and never touch a member's own copy of the book.
 */
import { create } from 'zustand';

import { getCopy } from '../data/bookCopies';
import { deleteCircleCover, listCircleCovers } from '../data/circleCovers';
import {
  deleteCirclePhotos,
  listCirclePhotos,
  photoCame,
  putCirclePhoto,
} from '../data/circlePhotos';
import type { KeptPhoto } from '../data/circlePhotos';
import { removedCircles } from '../data/circles';
import { COPY_SIDES, photographed } from '../domain/bookCopy';
import type { BookCopy, CopySide } from '../domain/bookCopy';
import {
  MAX_ATTACHMENT_BYTES,
  base64Size,
  circleBookKey,
  imageMime,
  splitDataUri,
} from '../domain/circleCoverPick';
import {
  COPY_PHOTOS_COLLECTION,
  COPY_PHOTO_REFS_COLLECTION,
  pickSharedCopy,
  sharedCopiesFromDoc,
} from '../domain/circlePhotos';
import type { SharedCopy, SharedPhoto } from '../domain/circlePhotos';
import { isObject } from '../domain/docJson';
import { CIRCLE_DOC, memberDocName } from '../domain/docs';
import { services } from './services';
import { readSuggestions } from './suggestedBooks';

const db = () => services().db;

interface CirclePhotosState {
  /** The circle these are of. */
  circle: string | null;
  /** The copy shared for each book, by circle book id. */
  copies: Record<string, SharedCopy>;
  /** Photos on this phone or asked for, by circle book id. */
  kept: Record<string, KeptPhoto[]>;
  load(circle: string): Promise<void>;
  /** Get the photos was tapped: they come now, or when that phone is near. */
  get(circle: string, book: string): Promise<void>;
  /** Shares the photos of this reader's own copy of a library book. */
  share(circle: string, book: string, libraryBookId: string): Promise<void>;
  /** The sharer takes them back. Members who have them keep them. */
  unshare(circle: string, book: string): Promise<void>;
}

/** The sides of a copy that can be shared: photographed, and small enough to send. */
export function shareableSides(
  copy: BookCopy | null,
): { side: CopySide; image: string; size: number }[] {
  const sides = COPY_SIDES.flatMap(side => {
    const image = copy?.[side];
    if (!image || !photographed(copy, side)) return [];
    const split = splitDataUri(image);
    const size = split ? base64Size(split.base64) : 0;
    return size > 0 && size <= MAX_ATTACHMENT_BYTES
      ? [{ side, image, size }]
      : [];
  });
  // The front alone goes to the circle already, as the book's cover.
  return sides.some(({ side }) => side !== 'front') ? sides : [];
}

/**
 * Every copy shared in a circle, by book, as each phone picks it: an admin's, or for a book a member
 * suggested, theirs (F18).
 */
async function readShared(circle: string): Promise<Record<string, SharedCopy>> {
  const { mesh } = services();
  const [{ books, suggestions }, roles] = await Promise.all([
    readSuggestions(circle),
    mesh.roles(circle).catch(() => ({} as Record<string, string>)),
  ]);
  const admins = Object.entries(roles)
    .filter(([, role]) => role === 'admin')
    .map(([address]) => address);
  const wanted = [
    ...books.map(b => ({ ...b, by: b.suggestedBy })),
    ...suggestions,
  ];
  const givers = new Set([...admins, ...wanted.flatMap(b => b.by ?? [])]);
  const docs = await Promise.all(
    [...givers].map(async by =>
      sharedCopiesFromDoc(
        await mesh.docJson(circle, memberDocName(by)).catch(() => null),
        by,
      ),
    ),
  );
  const copies: Record<string, SharedCopy> = {};
  for (const { id, book, by } of wanted) {
    const copy = pickSharedCopy(
      docs.flatMap(doc => doc[id] ?? []),
      new Set(by ? [...admins, by] : admins),
      circleBookKey(book),
    );
    if (copy) copies[id] = copy;
  }
  return copies;
}

export const useCirclePhotos = create<CirclePhotosState>()((set, get) => ({
  circle: null,
  copies: {},
  kept: {},

  async load(circle) {
    await bringSuggested(circle).catch(warn);
    const [copies, photos] = await Promise.all([
      readShared(circle),
      db().then(database => listCirclePhotos(database, circle)),
    ]);
    const kept: Record<string, KeptPhoto[]> = {};
    for (const photo of photos) (kept[photo.book] ??= []).push(photo);
    set({ circle, copies, kept });
  },

  async get(circle, book) {
    const copy = (await readShared(circle))[book];
    if (!copy) return;
    await want(circle, book, copy);
    await get().load(circle);
    await askForPhotos(circle);
  },

  async share(circle, book, libraryBookId) {
    const { mesh } = services();
    const me = mesh.address();
    const { books, suggestions } = await readSuggestions(circle);
    const meta = [...books, ...suggestions].find(one => one.id === book);
    const database = await db();
    const sides = shareableSides(await getCopy(database, libraryBookId));
    if (!me || !meta || sides.length === 0) return;
    const doc = memberDocName(me);
    const said: Partial<Record<CopySide, SharedPhoto>> = {};
    for (const { side, image, size } of sides) {
      const { base64, mime } = splitDataUri(image)!;
      const hash = await mesh.attachmentHash(base64);
      said[side] = { hash, size, mime };
      // Kept before it is said, so a phone that asks at once is answered.
      await putCirclePhoto(database, circle, { book, side, hash, image });
      await mesh.mapSet(
        circle,
        doc,
        COPY_PHOTO_REFS_COLLECTION,
        `${book}.${side}`,
        { kind: 'attachment', hash, size, mime },
      );
    }
    await mesh.mapSet(circle, doc, COPY_PHOTOS_COLLECTION, book, {
      kind: 'text',
      value: JSON.stringify({
        at: Date.now(),
        of: circleBookKey(meta.book),
        sides: said,
      }),
    });
    mesh.flush(circle, doc);
    await get().load(circle);
  },

  async unshare(circle, book) {
    const { mesh } = services();
    const me = mesh.address();
    if (!me) return;
    const doc = memberDocName(me);
    await mesh.mapDelete(circle, doc, COPY_PHOTOS_COLLECTION, book);
    for (const side of COPY_SIDES)
      await mesh.mapDelete(
        circle,
        doc,
        COPY_PHOTO_REFS_COLLECTION,
        `${book}.${side}`,
      );
    mesh.flush(circle, doc);
    await deleteCirclePhotos(await db(), circle, book);
    await get().load(circle);
  },
}));

/** Writes down that this phone wants a copy's photos, with those it holds already. */
async function want(
  circle: string,
  book: string,
  copy: SharedCopy,
): Promise<void> {
  const database = await db();
  const before = await listCirclePhotos(database, circle);
  // The front is often the circle's cover, which is here already.
  const cover = (await listCircleCovers(database, circle))[book];
  for (const side of COPY_SIDES) {
    const photo = copy.sides[side];
    if (!photo) continue;
    const here =
      before.find(kept => kept.hash === photo.hash)?.image ??
      (cover?.hash === photo.hash ? cover.image : null);
    await putCirclePhoto(database, circle, {
      book,
      side,
      hash: photo.hash,
      image: here,
    });
  }
}

/**
 * The photos of a book a member suggested come by themselves (F18, user's decision 2026-12-30),
 * also once it is added. Those of a suggestion that is gone leave this phone, with its cover.
 */
async function bringSuggested(circle: string): Promise<void> {
  const { mesh } = services();
  // Nothing is judged gone from a circle that can't be read, or hasn't synced yet.
  const room = await mesh.docJson(circle, CIRCLE_DOC);
  if (!isObject(room) || Object.keys(room).length === 0) return;
  if (!(await mesh.circleInfo(circle))) return;
  const { books, suggestions } = await readSuggestions(circle);
  const from = new Map<string, string>();
  for (const { id, suggestedBy } of books)
    if (suggestedBy) from.set(id, suggestedBy);
  for (const { id, by, state } of suggestions)
    if (state === 'waiting') from.set(id, by);

  const database = await db();
  const kept = await listCirclePhotos(database, circle);
  const known = new Set([...books, ...suggestions].map(one => one.id));
  // A circle's books are never taken out, so an id that is neither was a suggestion.
  for (const gone of new Set(kept.map(one => one.book)))
    if (!known.has(gone)) {
      await deleteCirclePhotos(database, circle, gone);
      await deleteCircleCover(database, circle, gone);
    }
  if (from.size === 0) return;

  const me = mesh.address();
  const copies = await readShared(circle);
  for (const [id, by] of from) {
    const copy = copies[id];
    if (!copy || copy.by !== by || by === me) continue;
    const noted = COPY_SIDES.every(
      side =>
        !copy.sides[side] ||
        kept.some(
          one =>
            one.book === id &&
            one.side === side &&
            one.hash === copy.sides[side]!.hash,
        ),
    );
    if (!noted) await want(circle, id, copy);
  }
  await askForPhotos(circle);
}

/** How long before the same photo is asked for again, and how often while that phone is near. */
export const PHOTO_AGAIN_MS = 60_000;
/** Phones in range now. */
const near = new Set<string>();
/** `circle/hash` → when it was last asked for. */
const asked = new Map<string, number>();
const again = new Map<string, ReturnType<typeof setTimeout>>();
/** Circles whose documents just changed. */
const changed = new Map<string, ReturnType<typeof setTimeout>>();
const SETTLE_MS = 1_000;

/** Asks the sharer's phone for each photo the reader wants and lacks. */
async function askForPhotos(circle: string): Promise<void> {
  const { mesh } = services();
  const wanted = (await listCirclePhotos(await db(), circle)).filter(
    photo => photo.image === null,
  );
  if (wanted.length === 0) return;
  const copies = await readShared(circle);
  for (const { book, hash } of wanted) {
    const copy = copies[book];
    // Taken back, or another copy since: nothing to ask for.
    if (!copy || !Object.values(copy.sides).some(one => one.hash === hash))
      continue;
    const key = `${circle}/${hash}`;
    if ((asked.get(key) ?? 0) + PHOTO_AGAIN_MS > Date.now()) {
      // Asked a moment ago, perhaps before that phone was near. One out of reach is asked when it
      // is seen, not every minute until then.
      if (near.has(copy.by)) later(circle);
      continue;
    }
    asked.set(key, Date.now());
    await mesh.fetchAttachmentFrom(circle, copy.by, hash).catch(error => {
      console.warn('[circle] photo request', error);
      if (near.has(copy.by)) later(circle);
    });
  }
}

/** Another try in a minute, for a photo whose transfer ended half way. */
function later(circle: string): void {
  if (again.has(circle)) return;
  again.set(
    circle,
    setTimeout(() => {
      again.delete(circle);
      askForPhotos(circle).catch(warn);
    }, PHOTO_AGAIN_MS),
  );
}
const warn = (error: unknown) => console.warn('[circle] photos', error);

/** Keeps the photos that arrive, and asks again when a member comes near. */
export function attachCirclePhotos(): void {
  const { mesh, db: ready } = services();
  mesh.on('attachment_received', e => {
    const mime = imageMime(e.base64);
    if (!mime || base64Size(e.base64) > MAX_ATTACHMENT_BYTES) return;
    (async () => {
      const database = await ready;
      const waits = (await listCirclePhotos(database, e.circle)).some(
        photo => photo.hash === e.hash && photo.image === null,
      );
      if (!waits) return;
      await photoCame(
        database,
        e.circle,
        e.hash,
        `data:${mime};base64,${e.base64}`,
      );
      if (useCirclePhotos.getState().circle === e.circle)
        await useCirclePhotos.getState().load(e.circle);
    })().catch(warn);
  });
  mesh.on('attachment_unavailable', e => {
    // Out of reach: `neighbor_seen` asks again. Otherwise it may work in a minute.
    if (asked.has(`${e.circle}/${e.hash}`) && near.has(e.from)) later(e.circle);
  });
  mesh.on('neighbor_lost', e => near.delete(e.address));
  mesh.on('neighbor_seen', e => {
    near.add(e.address);
    (async () => {
      const removed = await removedCircles(await ready);
      for (const circle of await mesh.listCircles())
        if (!removed.includes(circle)) {
          await bringSuggested(circle);
          await askForPhotos(circle);
        }
    })().catch(warn);
  });
  mesh.on('doc_changed', e => {
    if (useCirclePhotos.getState().circle === e.circle) {
      useCirclePhotos.getState().load(e.circle).catch(warn);
      return;
    }
    // Any other circle's suggested books: a burst of changes is looked at once.
    if (changed.has(e.circle)) return;
    changed.set(
      e.circle,
      setTimeout(() => {
        changed.delete(e.circle);
        bringSuggested(e.circle).catch(warn);
      }, SETTLE_MS),
    );
  });
}

/** Reset, and tests: nothing asked for. */
export function forgetPhotoRequests(): void {
  asked.clear();
  near.clear();
  again.forEach(clearTimeout);
  again.clear();
  changed.forEach(clearTimeout);
  changed.clear();
  useCirclePhotos.setState({ circle: null, copies: {}, kept: {} });
}
