// SPDX-License-Identifier: AGPL-3.0-or-later
/** Drawing on a page or a sticky note (1.2, F24): each stroke, the eraser, Undo and Redo. */
import { useMemo, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import { PAGE_ROOM, rubbedOut, withStroke } from '../../domain/drawing';
import type { Room, Stroke } from '../../domain/drawing';
import { FIRST_HELD, inkOf } from './DrawTools';

/** How many changes to a drawing can be undone. */
const UNDOS = 50;

export function useStrokes(
  strokes: Stroke[],
  onDraw: (strokes: Stroke[]) => void,
  room: Room = PAGE_ROOM,
) {
  const [held, setHeld] = useState(FIRST_HELD);
  const [full, setFull] = useState(false);
  const ink = useMemo(() => inkOf(held), [held]);
  const live = useSharedValue<number[]>([]);
  /** The drawing as it was before each change, and those undone. */
  const [before, setBefore] = useState<Stroke[][]>([]);
  const [undone, setUndone] = useState<Stroke[][]>([]);
  // The eraser can answer several times before the page is drawn again.
  const now = useRef(strokes);
  now.current = strokes;
  function draw(next: Stroke[]) {
    now.current = next;
    onDraw(next);
  }
  function drawn(points: number[]) {
    const was = now.current;
    const next = ink
      ? withStroke(was, ink, points, room)
      : rubbedOut(was, points);
    setFull(next === null);
    if (!next) {
      live.value = [];
      return;
    }
    if (next.length === was.length) return;
    setBefore(all => [...all, was].slice(-UNDOS));
    setUndone([]);
    draw(next);
  }
  function step(back: boolean) {
    const [from, to] = back ? [setBefore, setUndone] : [setUndone, setBefore];
    const next = (back ? before : undone).at(-1);
    if (!next) return;
    const was = now.current;
    from(all => all.slice(0, -1));
    to(all => [...all, was]);
    setFull(false);
    draw(next);
  }
  return {
    held,
    setHeld,
    ink,
    live,
    full,
    drawn,
    undo: () => step(true),
    redo: () => step(false),
    canUndo: before.length > 0,
    canRedo: undone.length > 0,
  };
}
