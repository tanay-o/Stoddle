// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The fonts of a copy's pages (1.2, F24), for Skia. It can't use the app's fonts by name on
 * Android, so the files themselves are given to it, once. Until then, or if one can't be read,
 * the phone's own serif stands in.
 */
import { Image } from 'react-native';
import { Skia } from '@shopify/react-native-skia';
import type { SkTypefaceFontProvider } from '@shopify/react-native-skia';

import { pageFonts } from './theme';

const FILES = [
  [
    pageFonts.printed.family,
    require('../../assets/fonts/EBGaramond-Italic.ttf'),
  ],
  [
    pageFonts.printed.hindi,
    require('../../assets/fonts/TiroDevaHindi-Italic.ttf'),
  ],
  [pageFonts.written.family, require('../../assets/fonts/Caveat-Regular.ttf')],
  [pageFonts.written.hindi, require('../../assets/fonts/Kalam-Regular.ttf')],
] as const;

let ready: SkTypefaceFontProvider | null = null;
let loading: Promise<void> | null = null;

/** The fonts, or null until `loadPageTypefaces` is done. */
export const pageTypefaces = (): SkTypefaceFontProvider | null => ready;

/** Reads the font files; never fails. A run that couldn't is tried again next time. */
export function loadPageTypefaces(): Promise<void> {
  if (loading) return loading;
  const run = (async () => {
    const provider = Skia.TypefaceFontProvider.Make();
    await Promise.all(
      FILES.map(async ([name, file]) => {
        const data = await Skia.Data.fromURI(
          Image.resolveAssetSource(file)?.uri ?? '',
        );
        const face = Skia.Typeface.MakeFreeTypeFaceFromData(data);
        if (!face) throw new Error(`${name} is not a font`);
        provider.registerFont(face, name);
      }),
    );
    ready = provider;
  })().catch(error => {
    console.warn('[pageTypefaces]', error);
    loading = null;
  });
  loading = run;
  return run;
}
