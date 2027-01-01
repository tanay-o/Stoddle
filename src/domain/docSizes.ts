// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How big a circle's documents may get (step 12, 2026-12-30). In a circle the SDK sends a whole
 * document only up to 32 KiB; past that, someone who joins later never gets it, while phones already
 * in step still get each small change. Measured in `docs/DEVIATIONS.md`.
 */

/** The most the SDK sends of one document at once in a circle (`MAX_SYNC_BLOB_BYTES`, 0.36.0). */
export const DOC_WHOLE_BYTES = 32 * 1024;
/** Where a document counts as nearly full. */
export const DOC_NEAR_BYTES = 24 * 1024;

export interface DocSize {
  doc: string;
  bytes: number;
}

export function largestFirst(sizes: DocSize[]): DocSize[] {
  return [...sizes].sort(
    (a, b) => b.bytes - a.bytes || (a.doc < b.doc ? -1 : 1),
  );
}

/** "25.0 KiB, over 24", for the Debug screen. */
export function docSizeLine({ bytes }: DocSize): string {
  const size = `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes > DOC_WHOLE_BYTES) return `${size}, over 32: new members never get it`;
  return bytes > DOC_NEAR_BYTES ? `${size}, over 24` : size;
}
