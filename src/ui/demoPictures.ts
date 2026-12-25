// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The demo's own pictures (1.2), painted on the phone so the 3D copy can be tried with no camera and
 * no internet: a plain clothbound Pride and Prejudice from the front, spine and back, and the photo of
 * one of its pages.
 */
import {
  ImageFormat,
  PaintStyle,
  Skia,
  TileMode,
  matchFont,
} from '@shopify/react-native-skia';
import type { SkCanvas } from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import { BOOK, LEAF, bookThickness, seeded } from '../domain/book3d';
import { DEMO_PHOTO, DEMO_SHOWCASE } from '../domain/demo';
import { paintPage } from './bookPages';
import { loadPageTypefaces } from './pageTypefaces';
import { painted } from './painted';
import { bookPaper, demoCloth } from './theme';

export interface DemoPictures {
  front: string;
  spine: string;
  back: string;
  /** A photo of the page in `DEMO_PHOTO`. */
  page: string;
}

const SCALE = 3;
const FAMILY = Platform.OS === 'ios' ? 'Georgia' : 'serif';

const colour = (hex: string, alpha = 1) => {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(hex));
  paint.setAlphaf(alpha);
  return paint;
};

function jpeg(
  wide: number,
  tall: number,
  scale: number,
  paint: (canvas: SkCanvas) => void,
): string {
  const image = painted(wide, tall, scale, paint);
  const data = image.encodeToBase64(ImageFormat.JPEG, 85);
  image.dispose();
  return `data:image/jpeg;base64,${data}`;
}

/** Cloth: a flat colour with fine threads both ways. */
function cloth(canvas: SkCanvas, wide: number, tall: number, seed: string) {
  canvas.drawRect(Skia.XYWHRect(0, 0, wide, tall), colour(demoCloth.cloth));
  const random = seeded(seed);
  for (let x = 0; x < wide; x += 1.2)
    canvas.drawRect(
      Skia.XYWHRect(x, 0, 0.5, tall),
      colour(random() > 0.5 ? demoCloth.light : demoCloth.dark, 0.1),
    );
  for (let y = 0; y < tall; y += 1.2)
    canvas.drawRect(
      Skia.XYWHRect(0, y, wide, 0.5),
      colour(random() > 0.5 ? demoCloth.light : demoCloth.dark, 0.1),
    );
}

function rule(canvas: SkCanvas, inset: number, wide: number, tall: number) {
  const line = colour(demoCloth.gold);
  line.setStyle(PaintStyle.Stroke);
  line.setStrokeWidth(1.1);
  canvas.drawRect(
    Skia.XYWHRect(inset, inset, wide - inset * 2, tall - inset * 2),
    line,
  );
}

function centred(
  canvas: SkCanvas,
  words: string,
  middle: number,
  y: number,
  fontSize: number,
) {
  const font = matchFont({ fontFamily: FAMILY, fontSize });
  canvas.drawText(
    words,
    middle - font.measureText(words).width / 2,
    y,
    colour(demoCloth.gold),
    font,
  );
}

export async function paintDemoPictures(): Promise<DemoPictures> {
  await loadPageTypefaces();
  const { width, height } = BOOK;
  const depth = bookThickness(DEMO_SHOWCASE.totalPages);
  const front = jpeg(width, height, SCALE, canvas => {
    cloth(canvas, width, height, 'front');
    rule(canvas, 10, width, height);
    rule(canvas, 14, width, height);
    centred(canvas, 'Pride', width / 2, 92, 30);
    centred(canvas, 'and', width / 2, 114, 15);
    centred(canvas, 'Prejudice', width / 2, 144, 30);
    canvas.drawCircle(width / 2, 172, 3, colour(demoCloth.gold));
    centred(canvas, 'Jane Austen', width / 2, 214, 14);
  });
  const spine = jpeg(depth, height, SCALE, canvas => {
    cloth(canvas, depth, height, 'spine');
    const gold = colour(demoCloth.gold);
    for (const y of [16, 20, height - 21, height - 17])
      canvas.drawRect(Skia.XYWHRect(0, y, depth, 1.1), gold);
    canvas.save();
    canvas.translate(depth / 2, height / 2);
    canvas.rotate(90, 0, 0);
    centred(canvas, 'Pride and Prejudice', -14, 5, 15);
    centred(canvas, 'Austen', 88, 4, 11);
    canvas.restore();
  });
  const back = jpeg(width, height, SCALE, canvas => {
    cloth(canvas, width, height, 'back');
    rule(canvas, 10, width, height);
  });
  // The page as the scanner keeps it: laid flat, with the light falling off to one side.
  const printed = paintPage(
    {
      key: 'demo photo',
      kind: 'own',
      who: '',
      sub: '',
      heading: null,
      text: DEMO_PHOTO.text,
      word: null,
      page: DEMO_PHOTO.page,
      condition: null,
      spoken: '',
      own: {
        id: 'demo photo',
        bookId: '',
        page: DEMO_PHOTO.page,
        kind: 'printed',
        text: DEMO_PHOTO.text,
        marks: [],
        stuck: [],
        drawing: [],
        photo: null,
        createdAt: 0,
        updatedAt: 0,
      },
    },
    'demo photo',
  );
  const page = jpeg(printed.width(), printed.height(), 1, canvas => {
    // Its edges are torn, and what is clear turns black in a JPEG.
    canvas.drawColor(Skia.Color(bookPaper.page));
    canvas.drawImage(printed, 0, 0);
    const shade = Skia.Paint();
    shade.setShader(
      Skia.Shader.MakeLinearGradient(
        { x: 0, y: 0 },
        { x: printed.width(), y: (printed.width() * LEAF.height) / LEAF.width },
        [Skia.Color(demoCloth.lamp), Skia.Color(demoCloth.shade)],
        null,
        TileMode.Clamp,
      ),
    );
    canvas.drawPaint(shade);
  });
  printed.dispose();
  return { front, spine, back, page };
}
