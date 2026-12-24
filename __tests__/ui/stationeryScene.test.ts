// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The stationery packages, really drawn (1.2, F24): Skia's own web version runs here, so a shader that
 * doesn't compile or a drawing that throws is found before a phone closes the app over it.
 */
import type { SkCanvas } from '@shopify/react-native-skia';

import {
  FINISHES,
  NOTE_SHAPE_IDS,
  STATIONERY_COLOURS,
} from '../../src/domain/stationery';
import type { StationeryKind } from '../../src/domain/stationery';

jest.mock('@shopify/react-native-skia', () => {
  const types = jest.requireActual(
    '@shopify/react-native-skia/lib/commonjs/skia/types',
  );
  const { JsiSkApi } = jest.requireActual(
    '@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia',
  );
  let real: Record<string, unknown> | null = null;
  // Skia loads in `beforeAll`; until then nothing may ask for it.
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

type Scene = typeof import('../../src/ui/stationeryScene');
type Skin = typeof import('../../src/ui/stationerySkin');
let scene: Scene;
let skins: Skin;
let skin: ReturnType<Skin['makeStationerySkin']>;
let picture: typeof import('../../src/ui/painted');
/** Set from outside to look at the drawings: how large, and what to do with each. */
const { testPictures } = globalThis as {
  testPictures?: { scale: number; save: (name: string, png: string) => void };
};
const PAGE = [0.937, 0.902, 0.82];

beforeAll(async () => {
  const load = require('canvaskit-wasm/bin/full/canvaskit');
  (globalThis as { testCanvasKit?: unknown }).testCanvasKit = await load();
  scene = require('../../src/ui/stationeryScene');
  skins = require('../../src/ui/stationerySkin');
  picture = require('../../src/ui/painted');
  skin = skins.makeStationerySkin();
}, 30000);

const looks = (kind: StationeryKind) =>
  STATIONERY_COLOURS.map(({ id }, i) =>
    skins.stationeryLook(
      kind === 'note'
        ? {
            kind,
            colour: id,
            shape: NOTE_SHAPE_IDS[i % NOTE_SHAPE_IDS.length],
          }
        : { kind, colour: id },
    ),
  );

/** How much of the picture isn't the page's colour, from 0 to 1. */
function drawn(name: string, draw: (canvas: SkCanvas) => void): number {
  const [width, height, scale] = [360, 400, testPictures?.scale ?? 0.5];
  const image = picture.painted(width, height, scale, canvas => {
    canvas.clear(Float32Array.of(...PAGE, 1));
    canvas.translate(width / 2, height / 2);
    draw(canvas);
  });
  testPictures?.save(name, image.encodeToBase64());
  const pixels = picture.pixelsOf(image);
  let other = 0;
  for (let k = 0; k < pixels.length; k += 4)
    if (Math.abs(pixels[k] - 239) + Math.abs(pixels[k + 2] - 209) > 12) other++;
  return (other * 4) / pixels.length;
}
const store = (
  chosen: number,
  stage: number,
  kind: StationeryKind,
  colourAt = 7,
) =>
  drawn(`${kind}-${stage}`, canvas =>
    scene.drawStore(canvas, skin, {
      packageAt: chosen,
      chosen,
      stage,
      colourAt,
      looks: looks(kind),
      page: PAGE,
    }),
  );

test('both packages are drawn at every step of opening', () => {
  for (const [chosen, kind] of [
    [0, 'note'],
    [1, 'strip'],
  ] as const)
    for (const stage of [0, 0.5, 1]) {
      const share = store(chosen, stage, kind);
      expect(share).toBeGreaterThan(0.1);
      expect(share).toBeLessThan(0.7);
    }
});

test('tabs are drawn over the open pouch', () => {
  expect(store(0, 1, 'tab')).toBeGreaterThan(0.1);
});

test('every kind and finish can lie flat on a page', () => {
  for (const kind of ['note', 'tab', 'strip'] as const) {
    const all = looks(kind);
    for (const finish of FINISHES) {
      const look = all.find(l => l.finish === finish)!;
      const share = drawn(`flat-${kind}-${finish}`, canvas =>
        scene.drawStationery(canvas, look, { x: 0, y: 0, scale: 1 }),
      );
      expect(share).toBeGreaterThan(0.015);
      expect(share).toBeLessThan(0.08);
    }
  }
});

test('every note shape has its own picture', () => {
  const shares = NOTE_SHAPE_IDS.map(shape =>
    drawn(`shape-${shape}`, canvas =>
      scene.drawStationery(
        canvas,
        skins.stationeryLook({ kind: 'note', colour: 'normal-Pink', shape }),
        { x: 0, y: 0, scale: 1 },
      ),
    ),
  );
  expect(new Set(shares).size).toBe(NOTE_SHAPE_IDS.length);
});
