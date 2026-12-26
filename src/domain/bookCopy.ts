// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy (1.2, F27): the real book you own, apart from whichever cover the app shows for it.
 * It has its own front, and a spine and back once photographed, where it came from, and its
 * condition. Marking a book Not Owned hides its copy and deletes nothing.
 */
export type CopySide = 'front' | 'spine' | 'back';
export const COPY_SIDES: readonly CopySide[] = ['front', 'spine', 'back'];
export const SIDE_NAMES: Record<CopySide, string> = {
  front: 'Front',
  spine: 'Spine',
  back: 'Back',
};
/** "Spine and back": sides named in a line. */
export function sidesLine(sides: readonly CopySide[]): string {
  const names = sides.map((side, i) =>
    i === 0 ? SIDE_NAMES[side] : SIDE_NAMES[side].toLowerCase(),
  );
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Five stages, least worn first (user's design, 2026-12-26). `new`, `good` and `read` were the only
 * three before, so they keep what they mean: `new` has always been Like new.
 */
export type CopyCondition = 'mint' | 'new' | 'good' | 'worn' | 'read';
export const COPY_CONDITIONS: readonly CopyCondition[] = [
  'mint',
  'new',
  'good',
  'worn',
  'read',
];
export const CONDITION_NAMES: Record<CopyCondition, string> = {
  mint: 'New',
  new: 'Like new',
  good: 'Good',
  worn: 'A little worn',
  read: 'Well read',
};
export const isCopyCondition = (value: unknown): value is CopyCondition =>
  COPY_CONDITIONS.some(c => c === value);

/** The longest "Where it came from" kept. */
export const MAX_CAME_FROM = 500;

export interface BookCopy {
  bookId: string;
  /** The copy's own cover, a `data:` URI; null until the book has any cover. */
  front: string | null;
  /** The app's best guess, or a photo the reader took of it. */
  frontSource: 'guess' | 'photo';
  spine: string | null;
  back: string | null;
  /** Never leaves the phone, except in the reader's own export. */
  cameFrom: string | null;
  condition: CopyCondition | null;
  updatedAt: number;
}

/** Whether the reader has photographed this side; a guessed front hasn't been. */
export const photographed = (copy: BookCopy | null, side: CopySide): boolean =>
  side === 'front'
    ? copy?.front != null && copy.frontSource === 'photo'
    : Boolean(copy?.[side]);

/** The sides still to photograph (1.2; the user's rule, 2026-12-26). */
export const missingSides = (copy: BookCopy | null): CopySide[] =>
  COPY_SIDES.filter(side => !photographed(copy, side));

/** The lender's copy of a borrowed book, in the cover the book wears, which is theirs (1.2). */
export const lendersCopy = (
  bookId: string,
  worn: string | undefined,
  lent: Pick<BookCopy, 'spine' | 'back' | 'condition'> | null,
): BookCopy => ({
  bookId,
  front: worn ?? null,
  frontSource: 'photo',
  spine: lent?.spine ?? null,
  back: lent?.back ?? null,
  cameFrom: null,
  condition: lent?.condition ?? null,
  updatedAt: 0,
});

/** Whether the book shows its own copy's cover: `worn` is the cover it wears. */
export function wearsCopy(
  owned: boolean | undefined,
  copy: BookCopy | null,
  worn: string | undefined,
): boolean {
  return Boolean(owned && copy?.front && copy.front === worn);
}

/** Whether the round copy button shows over `shown`, the cover on screen. */
export function showsCopyButton(
  owned: boolean | undefined,
  copy: BookCopy | null,
  shown: string | undefined,
): boolean {
  return Boolean(owned && copy?.front) && !wearsCopy(owned, copy, shown);
}

/** A note as it is kept: trimmed, at most `MAX_CAME_FROM` long, null when empty. */
export function cleanCameFrom(text: string): string | null {
  return text.trim().slice(0, MAX_CAME_FROM).trim() || null;
}

/** Both notes, one under the other; one that already holds the other stands alone. */
function bothNotes(kept: string | null, other: string | null): string | null {
  if (!kept || !other) return kept ?? other;
  if (kept.includes(other)) return kept;
  return other.includes(kept) ? other : `${kept}\n${other}`;
}

/**
 * Two records of one copy made one (merging doubled books, restoring an export): `kept` stays and
 * takes what it lacks from `other`. A photographed front wins over a guess, and two different
 * notes are both kept, so nothing the reader wrote is lost.
 */
export function fillCopy(kept: BookCopy, other: BookCopy): BookCopy {
  const takeFront =
    other.front !== null &&
    (kept.front === null ||
      (kept.frontSource === 'guess' && other.frontSource === 'photo'));
  return {
    ...kept,
    front: takeFront ? other.front : kept.front,
    frontSource: takeFront ? other.frontSource : kept.frontSource,
    spine: kept.spine ?? other.spine,
    back: kept.back ?? other.back,
    cameFrom: bothNotes(kept.cameFrom, other.cameFrom),
    condition: kept.condition ?? other.condition,
  };
}
