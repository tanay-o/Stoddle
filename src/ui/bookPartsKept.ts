// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The painted parts of the last two 3D books (1.2), so a book prepared on Shelf can fly as itself
 * and going back to it paints nothing again. Shape and pictures are always kept together
 * (`bookParts`).
 */
import { bookModel } from '../domain/book3d';
import type { CopyCondition } from '../domain/bookCopy';
import { bookParts } from './bookMesh';
import type { BookParts } from './bookMesh';
import { sizeOf } from './bookPhoto';
import { makeSkin } from './bookSkin';

/** Everything a book's look comes from. */
export interface BookLook {
  title: string;
  author: string;
  /** The copy's sides, `data:` URIs; a side with no photo is drawn. */
  front: string;
  spine: string | null;
  back: string | null;
  /** The book's page count, for how thick it is. */
  pages: number;
  /** Its printed shape (`BookShape`), 0 where it isn't known. */
  wide: number;
  thick: number;
  condition: CopyCondition | null;
  /** The book's own, so its wear is always the same: its id. */
  seed: string;
  /** Whom a Stoddle pick is for, on its back ('' without a name); null for any other book. */
  pickFor: string | null;
  /** What its back says while it isn't photographed (`BackWords`). */
  genre: string;
  about: string;
  publisher: string;
  isbn: string;
}

const KEPT = 2;
let kept: { look: BookLook; parts: BookParts }[] = [];

const same = (a: BookLook, b: BookLook) =>
  (Object.keys(a) as (keyof BookLook)[]).every(key => a[key] === b[key]);

/** The parts of this book as it looks now, if they are painted already. */
export function keptParts(look: BookLook): BookParts | null {
  return kept.find(one => same(one.look, look))?.parts ?? null;
}

/** The parts of this book, painted now unless they are kept. It throws where Skia can't paint. */
export function partsFor(look: BookLook): BookParts {
  const found = keptParts(look);
  if (found) return found;
  const model = bookModel({
    pages: look.pages,
    spine: sizeOf(look.spine),
    shape: { wide: look.wide, thick: look.thick },
    condition: look.condition,
    seed: look.seed,
  });
  const parts = bookParts(model, makeSkin(model, look));
  kept = [{ look: { ...look }, parts }, ...kept].slice(0, KEPT);
  return parts;
}

/** Tests start with none. */
export function forgetParts(): void {
  kept = [];
}
