// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reader's own book, open at the page being made (1.2; the user's design, 2026-12-27), shown while
 * they say where it goes. It lies still, so it is drawn once.
 */
import React, { useMemo } from 'react';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';

import {
  BOOK,
  LEAF,
  drawOrder,
  leafPoints,
  project,
} from '../../domain/book3d';
import type { BookModel, BookPose } from '../../domain/book3d';
import type { OwnPage } from '../../domain/bookPages';
import { ownPage } from '../../domain/copyPages';
import { drawBook, drawLeaves, leafMesh } from '../../ui/bookMesh';
import type { BookParts } from '../../ui/bookMesh';
import {
  BACK_SCALE,
  PAGE_SCALE,
  paintBack,
  paintPage,
  pastOf,
} from '../../ui/bookPages';
import { openBook } from '../../ui/theme';

/** The room round the book for its cover's corners and what sticks out of the page. */
const ROOM = 1.18;

/** How the open book lies in a place this size. */
export function openPose(width: number, height: number): BookPose {
  return {
    turn: 0,
    tilt: openBook.tilt,
    scale: Math.min(
      (width / 360) * openBook.scale,
      height / (BOOK.height * ROOM),
    ),
    x: width / 2 + (openBook.x * width) / 360,
    y: height / 2,
  };
}

/** Where its page is in that place: the middle, and how wide. */
export function pageInBook(model: BookModel, pose: BookPose) {
  const flat = project(leafPoints(model, 0, 0, BOOK.open, 0), pose);
  const [xs, ys] = [0, 1].map(k => flat.filter((_, i) => i % 2 === k));
  const [left, right] = [Math.min(...xs!), Math.max(...xs!)];
  return {
    x: (left + right) / 2,
    y: (Math.min(...ys!) + Math.max(...ys!)) / 2,
    scale: (right - left) / LEAF.width,
  };
}

export function BookWithPage({
  page,
  seed,
  parts,
  width,
  height,
}: {
  /** Null until it has landed: then its top page is empty. */
  page: OwnPage | null;
  /** The book's id, for its paper. */
  seed: string;
  parts: BookParts;
  width: number;
  height: number;
}) {
  const picture = useMemo(() => {
    const { model } = parts;
    const pose = openPose(width, height);
    const blank = leafMesh(model, paintBack(seed), BACK_SCALE);
    const shown = page && ownPage(page);
    const front = shown
      ? leafMesh(model, paintPage(shown, seed), PAGE_SCALE, pastOf(shown))
      : blank;
    return createPicture(
      canvas => {
        drawBook(canvas, parts, pose, BOOK.open, drawOrder(BOOK.open));
        drawLeaves(
          canvas,
          model,
          [
            { front: blank, back: blank, slot: 1, turn: 0 },
            { front, back: blank, slot: 0, turn: 0 },
          ],
          BOOK.open,
          pose,
        );
      },
      { width, height },
    );
  }, [page, seed, parts, width, height]);
  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  );
}
