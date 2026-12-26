// SPDX-License-Identifier: AGPL-3.0-or-later
/** What is written on a sticky note, really painted (1.2, F24), in the pages' own fonts. */
import { NOTE_SHAPE_IDS } from '../../src/domain/stationery';
import type { NoteShape } from '../../src/domain/stationery';
import type { Stroke } from '../../src/domain/drawing';
import { NOTE_LETTERS, NOTE_ROOM } from '../../src/domain/stuck';

jest.mock('@shopify/react-native-skia', () => {
  const types = jest.requireActual(
    '@shopify/react-native-skia/lib/commonjs/skia/types',
  );
  const { JsiSkApi } = jest.requireActual(
    '@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia',
  );
  let real: Record<string, unknown> | null = null;
  const Skia = new Proxy(
    {},
    {
      get: (_, name: string) => {
        const kit = (globalThis as { testCanvasKit?: unknown }).testCanvasKit;
        real ??= JsiSkApi(kit) as Record<string, unknown>;
        return real[name];
      },
    },
  );
  return { ...types, Skia };
});
let mockFonts: unknown = null;
jest.mock('../../src/ui/pageTypefaces', () => ({
  pageTypefaces: () => mockFonts,
}));

/** Set from outside to look at the notes. */
const { testPictures } = globalThis as {
  testPictures?: { save: (name: string, png: string) => void };
};
let pages: typeof import('../../src/ui/bookPages');
let scene: typeof import('../../src/ui/stationeryScene');
let skins: typeof import('../../src/ui/stationerySkin');
let picture: typeof import('../../src/ui/painted');

beforeAll(async () => {
  const { readFileSync } = require('fs');
  const load = require('canvaskit-wasm/bin/full/canvaskit');
  (globalThis as { testCanvasKit?: unknown }).testCanvasKit = await load();
  const { Skia } = require('@shopify/react-native-skia');
  const fonts = Skia.TypefaceFontProvider.Make();
  for (const name of ['Caveat-Regular', 'Kalam-Regular']) {
    const file = readFileSync(`assets/fonts/${name}.ttf`);
    const data = Skia.Data.fromBytes(new Uint8Array(file));
    fonts.registerFont(Skia.Typeface.MakeFreeTypeFaceFromData(data), name);
  }
  mockFonts = fonts;
  pages = require('../../src/ui/bookPages');
  scene = require('../../src/ui/stationeryScene');
  skins = require('../../src/ui/stationerySkin');
  picture = require('../../src/ui/painted');
}, 30000);

const line = (...points: number[]): Stroke => ({
  tool: 'pen',
  colour: 'red',
  points,
});

/** How many pixels are painted outside a note's outline, and inside it. */
function painted(shape: NoteShape, text: string, drawing: Stroke[]) {
  const item = { kind: 'note', colour: 'normal-Yellow', shape } as const;
  const { width, height } = NOTE_ROOM;
  const image = picture.painted(width, height, 2, canvas => {
    if (testPictures)
      scene.drawStationery(canvas, skins.stationeryLook(item), {
        x: width / 2,
        y: height / 2,
        scale: width / 100,
      });
    pages.drawNoteWriting(canvas, { item, text, drawing });
  });
  testPictures?.save(`note-${shape}-${text.length}`, image.encodeToBase64());
  const pixels = picture.pixelsOf(image);
  const wide = Math.ceil(width * 2);
  const at = (x: number, y: number) =>
    pixels[(Math.round(y * 2) * wide + Math.round(x * 2)) * 4 + 3];
  let all = 0;
  for (let k = 3; k < pixels.length; k += 4) if (pixels[k] > 40) all++;
  return { all, at };
}

test('words and drawings show on a note of every shape', () => {
  for (const shape of NOTE_SHAPE_IDS)
    expect(
      painted(shape, 'Mud all the way!', [line(50, 60, 80, 70)]).all,
    ).toBeGreaterThan(300);
});

test('nothing goes past its shape', () => {
  const across = [line(1, 1, 131, 125)];
  // The corner of a square is on it, and that of a circle isn't.
  expect(painted('square', '', across).at(3, 3)).toBeGreaterThan(0);
  expect(painted('circle', '', across).at(3, 3)).toBe(0);
  expect(painted('circle', '', across).at(66, 63)).toBeGreaterThan(0);
});

test('words shrink to fit, and a long word is not broken', () => {
  const short = pages.noteWordSize('Hi', 'square');
  const long = pages.noteWordSize('a word '.repeat(28), 'square');
  expect(short).toBe(30);
  expect(long).toBeLessThan(short / 2);
  expect(pages.noteWordSize('Incomprehensibilities', 'square')).toBeLessThan(
    short,
  );
});

test('a full note of words fits every shape', () => {
  const full = 'Mud all the way to the house, and no one minded. '
    .repeat(5)
    .slice(0, NOTE_LETTERS);
  for (const shape of NOTE_SHAPE_IDS) {
    expect(pages.noteWordSize(full, shape)).toBeGreaterThan(4);
    painted(shape, full, []);
  }
});
