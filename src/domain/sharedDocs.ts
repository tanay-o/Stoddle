// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a member's shared quotes and thoughts are kept (step 12b, 2026-12-30). They start in the
 * member's own document, with their pages and sessions, where every version of Stoddle looks. When
 * that nears what someone who joins later can still be sent (`docSizes.ts`), they go on in further
 * documents, `s.<address>.<n>`, each kept as small. Pure: the sizes are measured by the caller.
 */
import { DOC_NEAR_BYTES } from './docSizes';

/** How far a full member document is emptied, so that it isn't full again a few sessions later. */
export const MOVE_DOWN_TO_BYTES = 20 * 1024;

/** The name for a write. Throws unless the document is the local member's. */
export function sharedDocName(
  localAddress: string,
  address: string,
  n: number,
): string {
  if (localAddress !== address)
    throw new Error("Cannot write another member's data");
  return `s.${address}.${n}`;
}

/** Whose further document this is, and which one, or null for any other. */
export function sharerOfDoc(doc: string): { address: string; n: number } | null {
  const match = /^s\.([^.]+)\.([1-9]\d*)$/.exec(doc);
  return match ? { address: match[1]!, n: Number(match[2]) } : null;
}

/** A key and what every entry costs besides its text. */
const ENTRY_BYTES = 64;

/** An entry's size before the SDK packs it, so never less than it takes. */
export function itemBytes(key: string, value: string): number {
  let bytes = ENTRY_BYTES + key.length;
  for (const letter of value) {
    const code = letter.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export interface FurtherDoc {
  n: number;
  bytes: number;
}

/** Which document a new item goes in: 0 is the member document, else the further one's number. */
export function placeShared(
  bytes: number,
  memberBytes: number,
  further: readonly FurtherDoc[],
): number {
  if (memberBytes + bytes <= DOC_NEAR_BYTES) return 0;
  const room = [...further]
    .sort((a, b) => a.n - b.n)
    .find(doc => doc.bytes + bytes <= DOC_NEAR_BYTES);
  return room?.n ?? Math.max(0, ...further.map(doc => doc.n)) + 1;
}

/** The items to move out of a member document of this size: the oldest, and no more than it takes. */
export function oldestToMove(
  items: readonly { key: string; at: number; bytes: number }[],
  memberBytes: number,
): string[] {
  if (memberBytes <= DOC_NEAR_BYTES) return [];
  const keys: string[] = [];
  let left = memberBytes;
  for (const item of [...items].sort(
    (a, b) => a.at - b.at || (a.key < b.key ? -1 : 1),
  )) {
    if (left <= MOVE_DOWN_TO_BYTES) break;
    keys.push(item.key);
    left -= item.bytes;
  }
  return keys;
}
