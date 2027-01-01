// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Circle covers over the mesh (2026-12-05, user's decision). Each member's doc says which of the
 * circle's book covers it holds (`coverHolds`, with the SDK attachment reference beside it under
 * `covers`). Every phone shows the same one per book (`pickCircleCover`), and a phone without it
 * asks a member who holds it, nearby first, one at a time: the SDK doesn't try members in turn.
 * The bytes go only to members of that circle; a phone with Internet set to Never still gets them.
 */
import type { CircleCover } from '../data/circleCovers';
import {
  circleCoverBytes,
  listCircleCovers,
  putCircleCover,
  setCircleCoverHash,
} from '../data/circleCovers';
import { circlePhotoBytes } from '../data/circlePhotos';
import { listShared } from '../data/circleShared';
import { removedCircles } from '../data/circles';
import { circleBooksFromDoc } from '../domain/circleBooks';
import {
  circleBookKey,
  COVER_HOLDS_COLLECTION,
  COVER_REFS_COLLECTION,
  MAX_ATTACHMENT_BYTES,
  base64Size,
  coverHoldsFromDoc,
  holdersOf,
  imageMime,
  pickCircleCover,
  splitDataUri,
} from '../domain/circleCoverPick';
import type { PublishedCover } from '../domain/circleCoverPick';
import type { ReceivedContribution } from '../domain/contributions';
import { CIRCLE_DOC, memberDocName } from '../domain/docs';
import type { BookMeta } from '../domain/types';
import { useLibrary } from './library';
import { services } from './services';

/**
 * What a circle book's cover is found by, newest rule first (2026-12-05): the newest cover id a
 * member shared (`cover:<id>`, 0.11.0); else this phone's own copy in the library (`mine`); else
 * its ISBN; else its title and author (`title:<title>/<author>`). Every book has one, so the
 * binding shows only when nothing has a cover.
 */
export function coverKeyFor(
  bookId: string,
  book: BookMeta,
  shared: ReceivedContribution[],
  hasOwnCover = false,
  winner: PublishedCover | null = null,
): string {
  const given = shared.filter(
    (c): c is Extract<ReceivedContribution, { kind: 'cover' }> =>
      c.kind === 'cover' && c.book === bookId,
  );
  const newest = given[given.length - 1];
  // The cover members hold over the mesh (2026-12-05) wins, unless a newer one was just shared.
  if (winner && !(newest && newest.at > winner.at)) return `mesh:${winner.hash}`;
  if (newest) return `cover:${newest.coverId}`;
  if (hasOwnCover) return 'mine';
  return circleBookKey(book);
}

/** Whether a kept cover is the one wanted: by its key, or for a mesh cover by its hash. */
export function satisfies(
  kept: { isbn: string; hash?: string | null } | undefined,
  want: string,
): boolean {
  if (!kept) return false;
  if (kept.isbn === want) return true;
  return want.startsWith('mesh:') && kept.hash === want.slice(5);
}

/** This phone's own library cover of a circle book it reads, if it has one. */
export function ownCoverOf(circle: string, circleBookId: string): string | null {
  const { links, covers } = useLibrary.getState();
  const link = links.find(
    l => l.circleId === circle && l.circleBookId === circleBookId,
  );
  return (link && covers[link.bookId]) || null;
}

/** How long doc changes settle before covers are checked again. */
export const DOC_SETTLE_MS = 1_000;

/** How long before the same member is asked for the same cover again. */
export const ASK_AGAIN_MS = 60_000;

/** `circle/hash/holder` → when that member was last asked. */
const asked = new Map<string, number>();
/** `circle/hash` → the books waiting for those bytes, while a request is out. */
const waiting = new Map<string, Set<string>>();
/** `circle/hash` → when its request went out. */
const waitingSince = new Map<string, number>();

/**
 * How long a request may go unanswered before the next holder is asked, or Open Library fills in
 * (2026-12-16). The SDK answers every request, with a timeout at worst: this is in case it can't.
 */
export const UNANSWERED_MS = 120_000;
/** `circle/book`: every holder was asked and none answered; Open Library may fill in meanwhile. */
const failed = new Set<string>();
/** Members in range now, asked first. */
const nearby = new Set<string>();
/** A cover check running per circle, and circles to check again when it ends. */
const running = new Map<string, Promise<void>>();
const dirty = new Set<string>();
/** A cover check running per circle, and circles to check again when it ends. */
/** For tests: forgets every request. */
export function resetCoverRequests(): void {
  asked.clear();
  waiting.clear();
  waitingSince.clear();
  failed.clear();
  nearby.clear();
  running.clear();
  dirty.clear();
}

/** Whether no member could hand over this book's cover lately. */
export function meshCoverFailed(circle: string, book: string): boolean {
  return failed.has(`${circle}/${book}`);
}

/** Every member's covers held, and who the admins are. */
export async function readCoverHolds(
  circle: string,
): Promise<{ holds: PublishedCover[]; admins: Set<string> }> {
  const { mesh } = services();
  const [info, roles] = await Promise.all([
    mesh.circleInfo(circle).catch(() => null),
    mesh.roles(circle).catch(() => ({}) as Record<string, string>),
  ]);
  const addresses = info?.members ?? Object.keys(roles);
  const holds = (
    await Promise.all(
      addresses.map(async address =>
        coverHoldsFromDoc(
          await mesh.docJson(circle, memberDocName(address)).catch(() => null),
          address,
        ),
      ),
    )
  ).flat();
  const admins = new Set(
    Object.entries(roles)
      .filter(([, role]) => role === 'admin')
      .map(([address]) => address),
  );
  return { holds, admins };
}

/** The newest cover id this phone shared for a book, and when (0.11.0 shares). */
function myShare(
  shared: ReceivedContribution[],
  book: string,
  me: string,
): { key: string; at: number } | null {
  let newest: { key: string; at: number } | null = null;
  for (const c of shared)
    if (c.kind === 'cover' && c.book === book && c.by === me)
      if (!newest || c.at >= newest.at)
        newest = { key: `cover:${c.coverId}`, at: c.at };
  return newest;
}

/**
 * Says which covers this phone holds: a book's cover nobody holds yet, the one every phone shows
 * when this phone has it too, or a cover this phone shared on purpose after it. Takes back a hold
 * for a cover it no longer shows. Returns whether its doc changed.
 */
async function publish(
  circle: string,
  books: { id: string; book: BookMeta }[],
  holds: PublishedCover[],
  admins: Set<string>,
  shared: ReceivedContribution[],
): Promise<boolean> {
  const { mesh } = services();
  const me = mesh.address();
  if (!me) return false;
  const db = await services().db;
  const stored = await listCircleCovers(db, circle);
  const doc = memberDocName(me);
  let wrote = false;
  const drop = async (book: string) => {
    await mesh.mapDelete(circle, doc, COVER_HOLDS_COLLECTION, book);
    await mesh.mapDelete(circle, doc, COVER_REFS_COLLECTION, book);
    wrote = true;
  };
  for (const { id: book, book: meta } of books) {
    const of = circleBookKey(meta);
    const winner = pickCircleCover(holds, book, admins, of);
    const own = ownCoverOf(circle, book) !== null;
    // Only a cover for the book as it is now: not one kept from before an edit.
    const current = (kept: CircleCover | undefined) =>
      satisfies(kept, coverKeyFor(book, meta, shared, own)) ||
      satisfies(kept, coverKeyFor(book, meta, shared, own, winner));
    const kept = current(stored[book]) ? stored[book] : undefined;
    const mine = holds.find(h => h.book === book && h.by === me) ?? null;
    const split = kept ? splitDataUri(kept.image) : null;
    const size = split ? base64Size(split.base64) : 0;
    if (!kept || !split || size > MAX_ATTACHMENT_BYTES) {
      if (mine) await drop(book);
      continue;
    }
    let hash = kept.hash ?? null;
    if (!hash) {
      hash = await mesh.attachmentHash(split.base64);
      await setCircleCoverHash(db, circle, book, hash);
    }
    const share = myShare(shared, book, me);
    const sharedAt = share && kept.isbn === share.key ? share.at : null;
    let at: number | null = null;
    if (!winner) at = sharedAt ?? Date.now();
    else if (winner.hash === hash) at = winner.at;
    else if (sharedAt !== null && sharedAt > winner.at) at = sharedAt;
    if (at === null) {
      if (mine) await drop(book);
      continue;
    }
    if (mine && mine.hash === hash && mine.at === at && mine.of === of) continue;
    await mesh.mapSet(circle, doc, COVER_HOLDS_COLLECTION, book, {
      kind: 'text',
      value: JSON.stringify({ hash, size, mime: split.mime, at, of }),
    });
    await mesh.mapSet(circle, doc, COVER_REFS_COLLECTION, book, {
      kind: 'attachment',
      hash,
      size,
      mime: split.mime,
    });
    wrote = true;
  }
  if (wrote) mesh.flush(circle, doc);
  return wrote;
}

/** Asks a member for each cover every phone shows that this phone lacks; one request per cover. */
async function request(
  circle: string,
  books: { id: string; book: BookMeta }[],
  holds: PublishedCover[],
  admins: Set<string>,
): Promise<void> {
  const { mesh } = services();
  const me = mesh.address();
  const db = await services().db;
  const stored = await listCircleCovers(db, circle);
  const now = Date.now();
  for (const { id: book, book: meta } of books) {
    const winner = pickCircleCover(holds, book, admins, circleBookKey(meta));
    if (!winner) continue;
    if (stored[book]?.hash === winner.hash) {
      failed.delete(`${circle}/${book}`);
      continue;
    }
    const want = `${circle}/${winner.hash}`;
    const out = waiting.get(want);
    if (out && now - (waitingSince.get(want) ?? now) < UNANSWERED_MS) {
      out.add(book); // a request is out for these bytes already
      continue;
    }
    // Never answered: asked again, of the next holder, or Open Library fills in.
    waiting.delete(want);
    const holder = holdersOf(holds, book, winner.hash, me, nearby).find(
      h => (asked.get(`${want}/${h}`) ?? 0) + ASK_AGAIN_MS <= now,
    );
    if (!holder) {
      failed.add(`${circle}/${book}`);
      continue;
    }
    asked.set(`${want}/${holder}`, now);
    waiting.set(want, new Set([...(out ?? []), book]));
    waitingSince.set(want, now);
    await mesh.fetchAttachmentFrom(circle, holder, winner.hash).catch(error => {
      console.warn('[circle] cover request', error);
      waiting.delete(want);
    });
  }
}

/** Says which covers this phone holds, then asks for the ones it lacks. One run per circle at a time. */
export function syncMeshCovers(circle: string): Promise<void> {
  const current = running.get(circle);
  if (current) {
    dirty.add(circle);
    return current;
  }
  const run = (async () => {
    do {
      dirty.delete(circle);
      const { mesh } = services();
      const db = await services().db;
      const books = circleBooksFromDoc(
        await mesh.docJson(circle, CIRCLE_DOC).catch(() => null),
      );
      if (books.length === 0) break;
      const shared = await listShared(db, circle);
      let { holds, admins } = await readCoverHolds(circle);
      if (await publish(circle, books, holds, admins, shared))
        ({ holds, admins } = await readCoverHolds(circle));
      await request(circle, books, holds, admins);
    } while (dirty.has(circle));
  })().finally(() => running.delete(circle));
  running.set(circle, run);
  return run;
}

/**
 * Answers members' requests from the covers this phone holds, keeps the covers that arrive, and
 * asks again when a member comes into range or a doc changes. `onCovers` shows new covers.
 */
export function attachMeshCovers(onCovers: (circle: string) => void): void {
  const { mesh, db: database } = services();
  // The one source the mesh takes: covers, and photos an admin shares (`stores/circlePhotos.ts`).
  mesh.setAttachmentSource(
    async (circle, hash) =>
      (await circleCoverBytes(await database, circle, hash)) ??
      circlePhotoBytes(await database, circle, hash),
  );
  const again = (circle: string) =>
    syncMeshCovers(circle).catch(error =>
      console.warn('[circle] covers', error),
    );
  mesh.on('attachment_received', e => {
    const want = `${e.circle}/${e.hash}`;
    const books = waiting.get(want);
    waiting.delete(want);
    const mime = imageMime(e.base64);
    if (!books || !mime || base64Size(e.base64) > MAX_ATTACHMENT_BYTES) {
      again(e.circle);
      return;
    }
    (async () => {
      const db = await services().db;
      for (const book of books) {
        await putCircleCover(db, e.circle, book, {
          isbn: `mesh:${e.hash}`,
          image: `data:${mime};base64,${e.base64}`,
          hash: e.hash,
        });
        failed.delete(`${e.circle}/${book}`);
      }
      onCovers(e.circle);
      await again(e.circle);
    })().catch(error => console.warn('[circle] covers', error));
  });
  mesh.on('attachment_unavailable', e => {
    waiting.delete(`${e.circle}/${e.hash}`);
    // The next holder, or none: then Open Library may fill in.
    again(e.circle).then(() => onCovers(e.circle));
  });
  mesh.on('neighbor_seen', e => {
    nearby.add(e.address);
    Promise.all([mesh.listCircles(), services().db.then(removedCircles)])
      .then(([circles, removed]) =>
        circles.filter(c => !removed.includes(c)).forEach(again),
      )
      .catch(() => {});
  });
  mesh.on('neighbor_lost', e => nearby.delete(e.address));
  // A burst of doc changes (a member's logs, say) runs one check, a moment later.
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  mesh.on('doc_changed', e => {
    if (timers.has(e.circle)) return;
    timers.set(
      e.circle,
      setTimeout(() => {
        timers.delete(e.circle);
        again(e.circle);
      }, DOC_SETTLE_MS),
    );
  });
}
