// SPDX-License-Identifier: AGPL-3.0-or-later
import { LEAF } from '../../src/domain/book3d';
import type { Stroke } from '../../src/domain/drawing';
import {
  NOTE_LETTERS,
  STUCK_SIZE,
  fitsNote,
  gripOf,
  lies,
  movedTo,
  stickOn,
  unwritten,
  written,
} from '../../src/domain/stuck';
import type { Stuck, StuckNote } from '../../src/domain/stuck';

const note = stickOn(
  [],
  { kind: 'note', colour: 'neon-Pink', shape: 'heart' },
  'n',
);
const tab = stickOn([], { kind: 'tab', colour: 'normal-Blue' }, 't');
const strip = stickOn([], { kind: 'strip', colour: 'glitter-Gold' }, 's');

test('a note stays mostly on the page', () => {
  for (const [x, y] of [
    [-500, -500],
    [900, 900],
  ]) {
    const { x: mx, y: my } = lies(movedTo(note, x, y));
    expect(mx).toBeGreaterThan(0);
    expect(mx).toBeLessThan(LEAF.width);
    expect(my).toBeGreaterThan(0);
    expect(my).toBeLessThan(LEAF.height);
  }
});

test('a tab goes to the nearest edge, and turns to point out of it', () => {
  expect(movedTo(tab, 170, 120)).toMatchObject({ side: 'right' });
  expect(lies(movedTo(tab, 170, 120)).roll).toBe(0);
  expect(movedTo(tab, 80, 10)).toMatchObject({ side: 'top' });
  expect(lies(movedTo(tab, 80, 10)).roll).toBe(-90);
  expect(movedTo(tab, 80, 250)).toMatchObject({ side: 'bottom' });
  expect(lies(movedTo(tab, 80, 250)).roll).toBe(90);
});

test('a tab and a strip stick out of the page by their own amount', () => {
  const { width, out } = STUCK_SIZE.tab;
  expect(lies(tab).x + width / 2 - LEAF.width).toBeCloseTo(out);
  const { height, out: up } = STUCK_SIZE.strip;
  expect(-(lies(strip).y - height / 2)).toBeCloseTo(up);
});

test('picking one up and putting it back moves nothing', () => {
  for (const stuck of [note, tab, strip]) {
    const { x, y } = gripOf(stuck);
    const back = movedTo(stuck, x, y);
    expect(lies(back).x).toBeCloseTo(lies(stuck).x);
    expect(lies(back).y).toBeCloseTo(lies(stuck).y);
    expect(lies(back).roll).toBe(lies(stuck).roll);
  }
});

test('a new one doesn’t land on the last one of its kind', () => {
  for (const { item } of [note, tab, strip]) {
    const here: Stuck[] = [];
    for (let i = 0; i < 4; i++) here.push(stickOn(here, item, `${i}`));
    const places = here.map(s => `${lies(s).x},${lies(s).y}`);
    expect(new Set(places).size).toBe(4);
  }
});

const doodle: Stroke = { tool: 'pen', colour: 'red', points: [10, 10, 40, 40] };

test('a note keeps what is written on it when it is moved', () => {
  const said = written(note as StuckNote, { text: 'Mud!', drawing: [doodle] });
  expect(movedTo(said, 60, 60)).toMatchObject({
    text: 'Mud!',
    drawing: [doodle],
  });
  expect(unwritten(said)).toEqual(note);
  expect(unwritten(tab)).toBe(tab);
});

test('a note with nothing on it is saved as notes always were', () => {
  expect(written(note as StuckNote, { text: '  \n', drawing: [] })).toEqual(
    note,
  );
});

test('a note is cut at its last letter, never through an emoji', () => {
  const long = `${'a'.repeat(NOTE_LETTERS - 1)}🙂`;
  expect(fitsNote(long)).toBe('a'.repeat(NOTE_LETTERS - 1));
  expect(fitsNote('short')).toBe('short');
});
