// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reads and writes what members share with a circle, over the documents `domain/sharedDocs.ts`
 * spreads it across, so that someone who joins later can always be sent all of it (step 12b).
 */
import {
  SHARED_COLLECTION,
  contributionValue,
  contributionsFromDoc,
} from '../domain/contributions';
import type {
  Contribution,
  ReceivedContribution,
} from '../domain/contributions';
import { DOC_NEAR_BYTES } from '../domain/docSizes';
import { memberDocName, memberOfDoc, ownMemberDoc } from '../domain/docs';
import {
  itemBytes,
  oldestToMove,
  placeShared,
  sharedDocName,
  sharerOfDoc,
} from '../domain/sharedDocs';
import type { FurtherDoc } from '../domain/sharedDocs';
import { services } from './services';

/**
 * Everything shared in a circle, by `members` and by those who have left. Something in two
 * documents, as while it moves, is there once.
 */
export async function sharedInCircle(
  circle: string,
  members: readonly string[],
): Promise<ReceivedContribution[]> {
  const { mesh } = services();
  const docs = new Map(members.map(a => [memberDocName(a), a]));
  for (const doc of await mesh.listDocs(circle).catch(() => [])) {
    const by = memberOfDoc(doc) ?? sharerOfDoc(doc)?.address;
    if (by) docs.set(doc, by);
  }
  const found = await Promise.all(
    [...docs].map(async ([doc, by]) =>
      contributionsFromDoc(await mesh.docJson(circle, doc).catch(() => null), by),
    ),
  );
  const once = new Map<string, ReceivedContribution>();
  for (const item of found.flat()) {
    const id = `${item.by}\u0000${item.key}`;
    if (!once.has(id)) once.set(id, item);
  }
  return [...once.values()];
}

/** Writes run one at a time, so two can't both take the last room in a document. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

/** This phone's own further documents in a circle: each one's number, size and keys. */
async function ownFurther(circle: string, me: string) {
  const { mesh } = services();
  const further: FurtherDoc[] = [];
  /** Which further document each key is in. */
  const homes = new Map<string, number>();
  for (const doc of await mesh.listDocs(circle)) {
    const whose = sharerOfDoc(doc);
    if (whose?.address !== me) continue;
    further.push({ n: whose.n, bytes: await mesh.docSize(circle, doc) });
    for (const { key } of contributionsFromDoc(
      await mesh.docJson(circle, doc),
      me,
    ))
      homes.set(key, whose.n);
  }
  return { further, homes };
}

/** Counts an item as in its document, before the SDK measures it again. */
function fill(further: FurtherDoc[], n: number, bytes: number): void {
  const doc = further.find(one => one.n === n);
  if (doc) doc.bytes += bytes;
  else further.push({ n, bytes });
}

/** Gives a circle some quotes, thoughts or cover ids, in this member's own documents. */
export function writeShared(
  circle: string,
  items: { key: string; item: Contribution }[],
): Promise<void> {
  return inTurn(async () => {
    const { mesh } = services();
    const me = mesh.address();
    if (!me) return;
    const member = ownMemberDoc(me, me);
    const { further, homes } = await ownFurther(circle, me);
    let memberBytes = await mesh.docSize(circle, member).catch(() => 0);
    const wrote = new Set<string>();
    for (const { key, item } of items) {
      const value = contributionValue(item);
      const bytes = itemBytes(key, JSON.stringify(item));
      const there =
        homes.get(key) ??
        ((await mesh
          .mapGet(circle, member, SHARED_COLLECTION, key)
          .catch(() => null)) === null
          ? null
          : 0);
      // A cover id is small, and phones look for covers in the member document.
      const n =
        item.kind === 'cover'
          ? 0
          : there ?? placeShared(bytes, memberBytes, further);
      const doc = n === 0 ? member : sharedDocName(me, me, n);
      await mesh.mapSet(circle, doc, SHARED_COLLECTION, key, value);
      if (n === 0) memberBytes += bytes;
      else fill(further, n, bytes);
      wrote.add(doc);
    }
    for (const doc of wrote) mesh.flush(circle, doc);
  });
}

/** Circles whose own document was looked at since the app opened. */
const looked = new Set<string>();

/** Tidies a circle the first time it opens in a launch: its document may be full from before. */
export async function tidyOnOpen(circle: string): Promise<void> {
  if (looked.has(circle)) return;
  await tidyShared(circle);
  looked.add(circle);
}

/**
 * Moves the oldest quotes and thoughts out of this phone's member document once it nears the limit:
 * reading fills it too, and everything went there until 2026-12-30. Each is saved in its new place
 * before it leaves the old one, so stopping midway loses nothing and the next time goes on.
 */
export function tidyShared(circle: string): Promise<void> {
  return inTurn(async () => {
    const { mesh } = services();
    const me = mesh.address();
    if (!me) return;
    const member = ownMemberDoc(me, me);
    // The sizes are estimates until the SDK has packed what is left, so look again after each move.
    for (;;) {
      const size = await mesh.docSize(circle, member);
      if (size <= DOC_NEAR_BYTES) return;
      const held = contributionsFromDoc(
        await mesh.docJson(circle, member),
        me,
      ).filter(item => item.kind !== 'cover');
      const entries = held.map(({ key, by: _by, ...item }) => {
        const value = contributionValue(item as Contribution);
        return {
          key,
          at: item.at,
          value,
          bytes: itemBytes(key, JSON.stringify(item)),
        };
      });
      const moving = new Set(oldestToMove(entries, size));
      if (moving.size === 0) return;
      const { further, homes } = await ownFurther(circle, me);
      const wrote = new Set<string>();
      for (const { key, value, bytes } of entries) {
        if (!moving.has(key)) continue;
        const n = homes.get(key) ?? placeShared(bytes, size, further);
        const doc = sharedDocName(me, me, n);
        await mesh.mapSet(circle, doc, SHARED_COLLECTION, key, value);
        if (!homes.has(key)) fill(further, n, bytes);
        wrote.add(doc);
      }
      for (const doc of wrote) await mesh.save(circle, doc);
      for (const key of moving)
        await mesh.mapDelete(circle, member, SHARED_COLLECTION, key);
      await mesh.save(circle, member);
    }
  });
}
