// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The peel, really drawn (1.2): Skia's own web version runs here, so a shader that doesn't compile
 * is found before a phone shows nothing.
 */
import { peelAt } from '../../src/domain/peel';
import { PEEL_SHADER } from '../../src/ui/peelShader';

const SIZE = { width: 180, height: 264 };
const [WIDE, TALL, AT] = [360, 480, { x: 90, y: 100 }];

/** Set from outside to look at the drawings: the covers to use, and what to do with each picture. */
const { testPeel } = globalThis as {
  testPeel?: {
    scale: number;
    old: Uint8Array;
    next: Uint8Array;
    save: (name: string, png: Uint8Array) => void;
  };
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let kit: any;

beforeAll(async () => {
  kit = await require('canvaskit-wasm/bin/full/canvaskit')();
}, 30000);

/** Draws the old cover, red, peeled by `moved`; gives back the colour at a point of the cover. */
function drawn(moved: { x: number; y: number }, name: string) {
  const scale = testPeel?.scale ?? 1;
  const effect = kit.RuntimeEffect.Make(PEEL_SHADER);
  expect(effect).toBeTruthy();
  const surface = kit.MakeSurface(WIDE * scale, TALL * scale);
  const canvas = surface.getCanvas();
  canvas.scale(scale, scale);
  if (testPeel) {
    canvas.clear(kit.Color(239, 230, 209));
    const next = kit.MakeImageFromEncoded(testPeel.next);
    canvas.drawImageRect(
      next,
      kit.XYWHRect(0, 0, next.width(), next.height()),
      kit.XYWHRect(AT.x, AT.y, SIZE.width, SIZE.height),
      new kit.Paint(),
    );
  } else canvas.clear(kit.TRANSPARENT);
  let sheet;
  if (testPeel) {
    const old = kit.MakeImageFromEncoded(testPeel.old);
    sheet = old.makeShaderOptions(
      kit.TileMode.Clamp,
      kit.TileMode.Clamp,
      kit.FilterMode.Linear,
      kit.MipmapMode.None,
      kit.Matrix.scaled(SIZE.width / old.width(), SIZE.height / old.height()),
    );
  } else sheet = kit.Shader.MakeColor([1, 0, 0, 1], kit.ColorSpace.SRGB);
  const { x, y, fold, roll } = peelAt({ x: SIZE.width, y: SIZE.height }, moved);
  const paint = new kit.Paint();
  paint.setShader(
    effect.makeShaderWithChildren(
      [
        ...[AT.x, AT.y, SIZE.width, SIZE.height, 3, 7],
        ...[x, y, fold, roll],
        ...[0.94, 0.91, 0.84],
        ...[0, 0, 0, 0.18],
      ],
      [sheet],
    ),
  );
  canvas.drawPaint(paint);
  surface.flush();
  const image = surface.makeImageSnapshot();
  testPeel?.save(name, image.encodeToBytes());
  return (px: number, py: number): number[] =>
    Array.from(
      image.readPixels((AT.x + px) * scale, (AT.y + py) * scale, {
        width: 1,
        height: 1,
        colorType: kit.ColorType.RGBA_8888,
        alphaType: kit.AlphaType.Unpremul,
        colorSpace: kit.ColorSpace.SRGB,
      }),
    );
}

test('before it is touched the old cover lies whole over the new one', () => {
  const at = drawn({ x: 0, y: 0 }, 'whole');
  if (testPeel) return;
  for (const [x, y] of [
    [20, 20],
    [160, 20],
    [160, 240],
  ])
    expect(at(x!, y!)).toEqual([255, 0, 0, 255]);
  expect(at(-20, 100)[3]).toBe(0);
});

test('halfway, the corner shows the new cover, the middle the paper back', () => {
  drawn({ x: -40, y: -46 }, 'lifted');
  const at = drawn({ x: -150, y: -130 }, 'half');
  if (testPeel) return;
  // The old cover is still down at the top left, and gone at the corner.
  expect(at(12, 12)).toEqual([255, 0, 0, 255]);
  expect(at(172, 256)[3]).toBe(0);
  // The paper back is pale, not red.
  const [red, green] = at(60, 165);
  expect(green).toBeGreaterThan(140);
  expect(red! - green!).toBeLessThan(40);
});

test('nearly off, only the new cover is left on the right', () => {
  const at = drawn({ x: -330, y: -260 }, 'late');
  if (testPeel) return;
  expect(at(170, 130)[3]).toBe(0);
});
